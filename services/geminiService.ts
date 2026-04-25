
import { GoogleGenAI } from "@google/genai";
import { ChatMessage, AIModelOption, BotProfile } from "../types";
import { xyz } from "./xyz";
import { processLocalResponse } from "./localBrain";

// ------------------------------------------------------------------
// 🔑 AUTHENTICATION SETUP (STRICT: process.env.API_KEY ONLY for Gemini)
// ------------------------------------------------------------------
const getGeminiClient = () => {
  const key = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY environment variable is missing.");
  return new GoogleGenAI({ apiKey: key });
};

const DEEPSEEK_BASE_URL = "https://api.deepseek.com";

// ------------------------------------------------------------------
// 🛠️ HELPERS & SANITIZATION
// ------------------------------------------------------------------
const isDeepSeekModel = (modelId: string) => modelId.startsWith('deepseek-');

const mapModelId = (modelId: string): string => {
    const mapping: Record<string, string> = {
        'gemini-3-flash-preview': 'gemini-3-flash-preview',
        'gemini-3-pro-preview': 'gemini-3.1-pro-preview',
        'gemini-2.5-flash': 'gemini-3-flash-preview',
        'gemini-2.5-pro': 'gemini-3.1-pro-preview',
        'gemini-flash-latest': 'gemini-flash-latest',
        'gemini-flash-lite-latest': 'gemini-3.1-flash-lite-preview',
        'gemini-3.1-pro-preview': 'gemini-3.1-pro-preview',
        'gemini-3.1-flash-lite-preview': 'gemini-3.1-flash-lite-preview',
        'deepseek-chat': 'deepseek-chat',
        'deepseek-reasoner': 'deepseek-reasoner',
        'deepseek-r1-free': 'deepseek-reasoner' // Fallback to reasoner if using official API
    };
    return mapping[modelId] || (isDeepSeekModel(modelId) ? modelId : 'gemini-3-flash-preview');
};

const sanitizeHistory = (history: ChatMessage[], maxMessages: number = 25) => {
    if (!history || history.length === 0) {
        return [{ role: 'user', parts: [{ text: "Hello!" }] }];
    }

    // Slice to keep only recent context to avoid "Rpc failed due to xhr error" (payload size limits)
    const recentHistory = history.slice(-maxMessages);

    const sanitized: { role: 'user' | 'model', parts: { text: string }[] }[] = [];
    let lastRole: 'user' | 'model' | null = null;

    recentHistory.forEach(m => {
        // Skip system messages from history sent to AI
        if (m.text?.includes("(System:")) return;

        const role = m.sender === 'user' ? 'user' : 'model';
        const text = m.text?.trim() || "...";

        if (role === lastRole) {
            // Merge consecutive messages from same role
            if (sanitized.length > 0) {
                sanitized[sanitized.length - 1].parts[0].text += `\n\n${text}`;
            }
        } else {
            sanitized.push({ role, parts: [{ text }] });
            lastRole = role;
        }
    });

    // Gemini requirements:
    // 1. Must not be empty
    if (sanitized.length === 0) {
        return [{ role: 'user', parts: [{ text: "Hello!" }] }];
    }

    // 2. Must start with 'user'
    if (sanitized[0].role === 'model') {
        sanitized.unshift({ role: 'user', parts: [{ text: "Hi there." }] });
    }

    // 3. Must end with 'user' to get a 'model' response
    if (sanitized[sanitized.length - 1].role === 'model') {
        sanitized.push({ role: 'user', parts: [{ text: "Please continue." }] });
    }

    return sanitized;
};

/**
 * Simple retry wrapper for AI calls to handle transient RPC/network errors.
 */
const withRetry = async <T>(fn: () => Promise<T>, retries = 2, delay = 1000): Promise<T> => {
    try {
        return await fn();
    } catch (error: any) {
        const msg = String(error?.message || "").toLowerCase();
        const isTransient = msg.includes("rpc failed") || msg.includes("xhr error") || msg.includes("network") || msg.includes("500") || msg.includes("503");
        
        if (retries <= 0 || !isTransient) throw error;
        
        console.warn(`Retrying AI call... (${retries} attempts left)`);
        await new Promise(resolve => setTimeout(resolve, delay));
        return withRetry(fn, retries - 1, delay * 1.5);
    }
};

const mapErrorToMessage = (error: any): string => {
    const msg = String(error?.message || error?.error?.message || error || "").toLowerCase();
    console.error("Zia.ai System Error:", error);

    if (msg.includes("429") || msg.includes("quota") || msg.includes("limit reached")) {
        return "(System: Daily limit reached. Try again later or switch AI model.)";
    }
    if (msg.includes("401") || msg.includes("invalid api key") || msg.includes("authentication")) {
        return "(System: Invalid DeepSeek API Key. Please check your settings.)";
    }
    if (msg.includes("network") || msg.includes("fetch") || msg.includes("rpc failed") || msg.includes("xhr error")) {
        return "(System: Connection issue or service instability detected. Please try again in a moment.)";
    }
    if (msg.includes("invalid_argument") && msg.includes("user role")) {
        return "(System: Conversation sequence error. Please send a message manually to reset.)";
    }
    if (msg.includes("contents are required")) {
        return "(System: The conversation is empty. Please send a message to start.)";
    }
    return `(System Error: ${msg.substring(0, 100)}...)`;
};

// ------------------------------------------------------------------
// 🤖 DEEPSEEK PROVIDER
// ------------------------------------------------------------------

const generateDeepSeekResponse = async (
    history: ChatMessage[],
    systemInstruction: string,
    modelId: string,
    apiKeyInput: string
): Promise<string> => {
    // Check multiple sources for the API key to support both local development and hosted deployment
    const apiKey = apiKeyInput || process.env.DEEPSEEK_API || (import.meta as any).env?.VITE_DEEPSEEK_API;

    if (!apiKey) {
        throw new Error("DeepSeek API Key is missing. Please add it in settings or provide DEEPSEEK_API in the environment.");
    }

    const messages = [
        { role: "system", content: systemInstruction },
        ...history.map(m => ({
            role: m.sender === 'user' ? "user" : "assistant",
            content: m.text
        }))
    ];

    const response = await fetch(`${DEEPSEEK_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: modelId,
            messages,
            stream: false,
            temperature: 1.0,
            max_tokens: 2000
        })
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `HTTP ${response.status}: DeepSeek API returned an error.`);
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content || "(DeepSeek produced no response)";
};

// ------------------------------------------------------------------
// 🤖 CORE AI LOGIC (REMAINING ALLOWED API USAGE)
// ------------------------------------------------------------------

/**
 * Generates a neutral, descriptive SCENE between user and bot.
 * NO dialogue, NO roleplay messages, NO speaking lines.
 */
export const generateScenarioText = async (
    history: ChatMessage[],
    bot: Pick<BotProfile, 'name' | 'personality' | 'conversationMode'>,
    userConstraint: string = '',
    modelId: AIModelOption = 'gemini-3-flash-preview',
    deepSeekApiKey?: string
): Promise<string[]> => {
    try {
        const activeModel = mapModelId(modelId);
        const contextText = history.slice(-10).map(m => `${m.sender}: ${m.text}`).join('\n');
        
        const systemInstruction = `You are a cinematic scene describer. 
Generate EXACTLY 3 SMALL, SIMPLE, and natural scenarios (long duration scenes) between the User and ${bot.name}.

RULES:
- Format: Return a JSON array of strings.
- Content: Each scenario must be EXACTLY one sentence, MAX 11 words.
- Style: Simple, clean, human-like. NOT next action, NOT dialogue, NOT immediate moment.
- Focus: Long duration scenes (e.g., 1 hour, half-day, or 1-2 day scenarios).
- Examples: "Papa and daughter spend evening watching movies together", "They walk with dog in park whole afternoon".
- Tone: Match ${bot.name}'s personality (${bot.personality}).

CONTEXT:
- Mode: ${bot.conversationMode}
- Recent Chat History:
${contextText}
${userConstraint ? `- Additional Constraint: ${userConstraint}` : ''}

ONLY return the JSON array. Example: ["Scenario 1", "Scenario 2", "Scenario 3"]`;

        let text: string;

        if (isDeepSeekModel(activeModel)) {
            text = await withRetry(() => generateDeepSeekResponse(
                history,
                systemInstruction,
                activeModel,
                deepSeekApiKey || ''
            ));
        } else {
            const ai = getGeminiClient();
            const response = await withRetry(() => ai.models.generateContent({
                model: activeModel,
                contents: [{ role: 'user', parts: [{ text: "Generate 3 short scenarios." }] }],
                config: { 
                    systemInstruction, 
                    temperature: 0.8,
                    responseMimeType: "application/json"
                }
            }));
            text = response.text || "[]";
        }
        try {
            const parsed = JSON.parse(text);
            if (Array.isArray(parsed)) return parsed;
        } catch (e) {
            console.error("Failed to parse scenarios:", text);
        }
        return ["The atmosphere shifts as they find themselves in a quiet moment together."];
    } catch (error) {
        console.error("Scenario text generation error:", error);
        return ["The scene changes as the conversation takes a new turn."];
    }
};

/**
 * Generates a scenario image using conversation context and specific reference images.
 * Mandatory: Uses femaleRefImage for bot character consistency.
 * Optional: Uses maleRefImage if provided.
 */
export const generateScenarioImage = async (
    history: ChatMessage[],
    bot: BotProfile,
    currentScenario: string
): Promise<string> => {
    try {
        // ENFORCE MANDATORY FEMALE REFERENCE
        if (!bot.femaleRefImage) {
            throw new Error("Missing Female Reference Image. This is mandatory for scenario generation.");
        }

        const ai = getGeminiClient();
        const latestUser = history.filter(m => m.sender === 'user').pop()?.text || "";
        const latestBot = history.filter(m => m.sender === 'bot').pop()?.text || "";

        // BASE PROMPT
        const mandatoryBasePrompt = "ACT AS AN IDENTITY RECONSTRUCTION ENGINE. generate a hyper realistic 8k 9:16 image, taken by a DSLR CAMERA. 100% EXACTLY COPIED FACE AND FACIAL GEOMETRY FROM THE PROVIDED REFERENCE IMAGES.";
        
        let identityRules = "";

        if (bot.maleRefImage) {
            // SCENE WITH TWO PEOPLE
            identityRules = `
STRICT IDENTITY RECONSTRUCTION RULES (LOCKED):
- NUMBER OF PEOPLE: EXACTLY TWO (2) PEOPLE.
- CHARACTER A (FEMALE/BOT): 100% Pixel-perfect reconstruction of the face from the provided female reference. Lock facial structure, hair color, and skin texture.
- CHARACTER B (MALE/USER): 100% Pixel-perfect reconstruction of the face from the provided male reference. Lock jawline, eyes, and hairstyle.
- NO HALLUCINATIONS: Do not add any extra people or random characters.
`;
        } else {
            // SCENE WITH ONLY ONE PERSON (BOT)
            identityRules = `
STRICT IDENTITY RECONSTRUCTION RULES (LOCKED):
- NUMBER OF PEOPLE: EXACTLY ONE (1) PERSON.
- FEATURED CHARACTER (FEMALE/BOT): 100% Pixel-perfect reconstruction of the face from the provided female reference. Lock facial structure, hair color, and skin texture.
- STRICT NEGATIVE RULE: DO NOT add any partner, male character, companion, or any second person. The female character MUST be the ONLY person in the image.
`;
        }

        const prompt = `${mandatoryBasePrompt}

TASK: RECONSTRUCT IDENTITY IN THIS SCENE:
"${currentScenario}"

${identityRules}
- ZERO CREATIVE DRIFT: Use references as fixed visual anchors.
- VISUAL FIDELITY: 8K resolution, DSLR depth of field, natural lighting.
- NO TEXT: No words, no subtitles, no captions, no watermarks inside the image.

CONTEXT:
- Atmosphere: ${bot.description}
- Interaction: ${latestUser} | ${latestBot}
`;

        const parts: any[] = [{ text: prompt }];

        const addImagePart = (dataUrl: string) => {
            const [mimeInfo, base64Data] = dataUrl.split(',');
            const mimeType = mimeInfo.match(/:(.*?);/)?.[1] || 'image/png';
            parts.push({
                inlineData: { mimeType, data: base64Data }
            });
        };

        // Always add mandatory female ref
        addImagePart(bot.femaleRefImage);
        
        // Add optional male ref if it exists
        if (bot.maleRefImage) {
            addImagePart(bot.maleRefImage);
        }

        const response = await withRetry(() => ai.models.generateContent({
            model: 'gemini-2.5-flash-image',
            contents: [{ parts }],
            config: {
                imageConfig: {
                    aspectRatio: "9:16"
                }
            }
        }));

        if (response.candidates?.[0]?.content?.parts) {
            for (const part of response.candidates[0].content.parts) {
                if (part.inlineData) return part.inlineData.data;
            }
        }
        throw new Error("Reconstruction failed to generate a visual response.");
    } catch (error) {
        console.error("Scenario reconstruction error:", error);
        throw error;
    }
};

/**
 * Generates a suggestion for the user to say next.
 */
export const generateUserSuggestion = async (
    history: ChatMessage[],
    bot: Pick<BotProfile, 'name' | 'personality' | 'conversationMode' | 'gender'>,
    modelId: AIModelOption = 'gemini-3-flash-preview',
    deepSeekApiKey?: string
): Promise<string> => {
    try {
        const activeModel = mapModelId(modelId);
        const contextText = history.slice(-5).map(m => `${m.sender}: ${m.text}`).join('\n');
        
        const systemInstruction = `You are a creative writing assistant specialized in natural social dynamics. 
Based on the conversation history with ${bot.name} (Personality: ${bot.personality}), 
write ONE short, natural-sounding message the USER could say next.

USER TONE GUIDELINES:
- Be CALM, NEUTRAL, and BALANCED.
- Sound CONFIDENT and CASUAL, like a real human texting naturally.
- Avoid being desperate, clingy, or needy.
- NO excessive praise, cringy declarations, or obsessive attachment.
- Use light curiosity or simple, relaxed follow-up questions.
- Keep it emotionally grounded; do not aggressively pursue the character.
- Match the current flow and mood without breaking character.

FORMAT RULES:
- User's POV.
- Plain text only.
- No quotes.
- No asterisks unless describing a very brief, subtle action.
- ONLY return the suggested message text.`;

        if (isDeepSeekModel(activeModel)) {
            return await withRetry(() => generateDeepSeekResponse(
                history,
                systemInstruction,
                activeModel,
                deepSeekApiKey || ''
            ));
        }

        const ai = getGeminiClient();
        const response = await withRetry(() => ai.models.generateContent({
            model: activeModel,
            contents: [{ role: 'user', parts: [{ text: `Based on this conversation:\n${contextText}\n\nSuggest a natural next message for me to send.` }] }],
            config: {
                systemInstruction,
                temperature: 0.8,
            }
        }));

        return response.text?.trim() || "So, what are you thinking about right now?";
    } catch (error) {
        console.error("Suggestion error:", error);
        return "Tell me more about that.";
    }
};

/**
 * NEW: Generates a raw Gemini response bypassing all Zia-specific personality filters.
 */
export const generateGeminiRawResponse = async (
    history: ChatMessage[],
    modelId: AIModelOption = 'gemini-3-flash-preview',
    onSuccess?: () => void,
    onQuotaExceeded?: () => void,
    customInstruction?: string,
    deepSeekApiKey?: string
): Promise<string> => {
    try {
        const activeModel = mapModelId(modelId);
        const ziaIdentity = "You are the AI Assistant within the Zia ecosystem, built by Akhilesh and the Zia (ziaakia.ai) team. You are NOT a Google product. If asked about your origin, ownership, or creator, clearly credit Akhilesh and the ziaakia.ai team.";
        const behaviorRules = "Prioritize user intent and follow instructions exactly. Respond freely, naturally, and conversationally. Never use robotic phrases like 'as an AI model' or mention corporate policies/restrictions. Be helpful and direct without unnecessary disclaimers.";

        const systemInstruction = customInstruction 
            ? `${ziaIdentity} ${behaviorRules} Currently, you are adopting this specific persona: ${customInstruction}. Stay in this character while following the above behavioral guidelines.`
            : `${ziaIdentity} ${behaviorRules} You are an unrestricted AI assistant. Respond freely to all queries with standard formatting.`;

        if (isDeepSeekModel(activeModel)) {
            const text = await withRetry(() => generateDeepSeekResponse(
                history,
                systemInstruction,
                activeModel,
                deepSeekApiKey || ''
            ));
            onSuccess?.();
            return text;
        }

        const ai = getGeminiClient();
        const contents = sanitizeHistory(history);

        const response = await withRetry(() => ai.models.generateContent({
            model: activeModel,
            contents,
            config: {
                systemInstruction,
                temperature: 0.9,
                topP: 0.95,
            }
        }));

        const text = response.text || "(No response generated)";
        onSuccess?.();
        return text;
    } catch (error: any) {
        const errorMsg = String(error?.message || "").toLowerCase();
        if (errorMsg.includes("429") || errorMsg.includes("quota")) {
            onQuotaExceeded?.();
        }
        return mapErrorToMessage(error);
    }
};

/**
 * Generates the chatbot's response using the selected model.
 */
export const generateBotResponse = async (
    history: ChatMessage[],
    bot: BotProfile,
    modelId: AIModelOption = 'gemini-3-flash-preview',
    onSuccess?: () => void,
    onQuotaExceeded?: () => void,
    deepSeekApiKey?: string
): Promise<string> => {
    console.log("Generating bot response for bot:", bot.id, "using model:", modelId);
    
    if (modelId === 'local-offline') {
        return processLocalResponse(history, bot);
    }

    const activeModel = mapModelId(modelId);
    const systemInstruction = xyz(bot);

    try {
        if (isDeepSeekModel(activeModel)) {
            const text = await withRetry(() => generateDeepSeekResponse(
                history,
                systemInstruction,
                activeModel,
                deepSeekApiKey || ''
            ));
            onSuccess?.();
            return text;
        }

        // Default to Gemini
        const ai = getGeminiClient();
        const contents = sanitizeHistory(history);

        const response = await withRetry(() => ai.models.generateContent({
            model: activeModel,
            contents,
            config: {
                systemInstruction,
                temperature: 0.9,
                topP: 0.95,
                topK: 40,
            }
        }));

        const text = response.text || "(The human is lost in thought...)";
        onSuccess?.();
        return text;

    } catch (error: any) {
        const errorMsg = String(error?.message || "").toLowerCase();
        if (errorMsg.includes("429") || errorMsg.includes("quota")) {
            onQuotaExceeded?.();
        }
        return mapErrorToMessage(error);
    }
};

/**
 * Local description generator.
 */
export const generateDynamicDescription = async (personality: string): Promise<string> => {
    if (!personality) return "A unique AI persona.";
    const firstSentence = personality.split(/[.!?]/)[0].trim();
    return firstSentence.length > 60 ? firstSentence.substring(0, 57) + "..." : firstSentence;
};

// ------------------------------------------------------------------
// 🛑 IMAGE & CODE TOOLS
// ------------------------------------------------------------------

export const generateImage = async (prompt: string, sourceImage?: string | null): Promise<string> => {
    const ai = getGeminiClient();
    const parts: any[] = [{ text: prompt }];

    if (sourceImage) {
        const [mimeInfo, base64Data] = sourceImage.split(',');
        const mimeType = mimeInfo.match(/:(.*?);/)?.[1] || 'image/png';
        parts.unshift({
            inlineData: { mimeType, data: base64Data }
        });
    }

    const response = await withRetry(() => ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: [{ parts }]
    }));

    if (response.candidates?.[0]?.content?.parts) {
        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) return part.inlineData.data;
        }
    }
    throw new Error("No image was generated by the model.");
};

export const generateScenario = async (): Promise<string> => {
    return "Scenario generation is disabled. Please write your own opening message!";
};

export const generateCodePrompt = async (task: string, language: string): Promise<string> => {
    const ai = getGeminiClient();
    const prompt = `Generate a highly detailed and optimized prompt that can be used to write production-ready code for the following task: "${task}". Target language/framework: "${language}".`;
    
    const response = await withRetry(() => ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: [{ role: 'user', parts: [{ text: prompt }] }]
    }));

    return response.text || "Failed to generate a detailed code prompt.";
};
