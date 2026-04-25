
import { BotProfile, Persona, ChatMessage, AIModelOption, VoicePreference, ChatSession, CustomBlock, GeminiUsage, GeminiSession } from '../types';

// This service uses localForage to persist data via IndexedDB.
declare const localforage: any;

const getLocalForage = () => {
    if (typeof localforage !== 'undefined') return localforage;
    // Fallback to a mock if not available to prevent crashes
    return {
        getItem: async () => null,
        setItem: async () => {},
        removeItem: async () => {},
    };
};

interface UserData {
    bots: BotProfile[];
    personas: Persona[];
    chatHistories: Record<string, ChatMessage[]>;
    geminiHistory: ChatMessage[]; // Kept for migration
    geminiSessions: GeminiSession[];
    activeGeminiSessionId: string | null;
    botUsage: Record<string, number>;
    theme: 'light' | 'dark';
    selectedAI: AIModelOption;
    voicePreference: VoicePreference | null;
    hasConsented: boolean;
    savedImages: string[];
    sessions: ChatSession[];
    customBlocks: CustomBlock[];
    geminiUsage: GeminiUsage;
    botReplyDelay: number;
    internalClipboard: string; // FIX 2: Added for persistent copy/paste
    selectedBotId: string | null;
    isFloatingWindowEnabled: boolean;
    deepSeekApiKey: string;
}

const OLD_STORAGE_KEY = 'zia_userData';
const SHADOW_BACKUP_KEY = 'zia_shadow_persistence_v1';

// Define new keys for individual data pieces
const KEYS: { [K in keyof UserData]: string } = {
    bots: 'zia_bots',
    personas: 'zia_personas',
    chatHistories: 'zia_chatHistories',
    geminiHistory: 'zia_geminiHistory',
    geminiSessions: 'zia_geminiSessions',
    activeGeminiSessionId: 'zia_activeGeminiSessionId',
    botUsage: 'zia_botUsage',
    theme: 'zia_theme',
    selectedAI: 'zia_selectedAI',
    voicePreference: 'zia_voicePreference',
    hasConsented: 'zia_hasConsented',
    savedImages: 'zia_savedImages',
    sessions: 'zia_sessions',
    customBlocks: 'zia_customBlocks',
    geminiUsage: 'zia_geminiUsage',
    botReplyDelay: 'zia_botReplyDelay',
    internalClipboard: 'zia_internalClipboard',
    selectedBotId: 'zia_selectedBotId',
    isFloatingWindowEnabled: 'zia_isFloatingWindowEnabled',
    deepSeekApiKey: 'zia_deepSeekApiKey',
};

// Internal helper to sync to a secondary storage layer (Resilience)
const syncShadowBackup = (data: Partial<UserData>) => {
    try {
        // Only backup small metadata to localStorage
        const metadataKeys: (keyof UserData)[] = [
            'theme', 'selectedAI', 'hasConsented', 'botReplyDelay', 'selectedBotId', 'isFloatingWindowEnabled'
        ];
        
        const metadataToBackup: any = {};
        metadataKeys.forEach(key => {
            if (data.hasOwnProperty(key)) {
                metadataToBackup[key] = data[key];
            }
        });

        if (Object.keys(metadataToBackup).length === 0) return;

        const existingShadow = localStorage.getItem(SHADOW_BACKUP_KEY);
        const shadowObj = existingShadow ? JSON.parse(existingShadow) : {};
        
        // Merge data
        const updatedShadow = { ...shadowObj, ...metadataToBackup };
        const serialized = JSON.stringify(updatedShadow);
        
        try {
            localStorage.setItem(SHADOW_BACKUP_KEY, serialized);
        } catch (localErr) {
            console.warn("LocalStorage shadow backup failed.", localErr);
        }

        // sessionStorage usually has more space or is less critical if it fails
        try {
            sessionStorage.setItem(SHADOW_BACKUP_KEY, serialized);
        } catch (sessionErr) {
            // Ignore session storage failures
        }
        
    } catch (e) {
        console.warn("Shadow backup completely failed", e);
    }
};

export const migrateData = async (): Promise<void> => {
    try {
        const lf = getLocalForage();
        const oldData = await lf.getItem(OLD_STORAGE_KEY);
        if (oldData) {
            const data = oldData as UserData;
            const promises = Object.entries(data).map(([key, value]) => {
                const newKey = KEYS[key as keyof UserData];
                if (newKey) return lf.setItem(newKey, value);
                return Promise.resolve();
            });
            await Promise.all(promises);
            await lf.removeItem(OLD_STORAGE_KEY);
            syncShadowBackup(data);
        }
    } catch (error) {
        console.error("Migration failed:", error);
    }
};

let saveTimeout: ReturnType<typeof setTimeout> | null = null;
let pendingData: Partial<UserData> = {};

export const saveUserData = async (data: Partial<UserData>): Promise<void> => {
    // Update shadow backup IMMEDIATELY for critical resilience
    // This ensures that if the app is closed before the debounce, 
    // the most recent state is still available for synchronous initialization.
    syncShadowBackup(data);

    pendingData = { ...pendingData, ...data };
    if (saveTimeout) clearTimeout(saveTimeout);

    saveTimeout = setTimeout(async () => {
        const dataToSave = { ...pendingData };
        pendingData = {};
        saveTimeout = null;

        try {
            const lf = getLocalForage();
            const promises = Object.entries(dataToSave).map(([key, value]) => {
                const typedKey = key as keyof UserData;
                if (KEYS[typedKey]) return lf.setItem(KEYS[typedKey], value);
                return Promise.resolve();
            });
            await Promise.all(promises);
            syncShadowBackup(dataToSave);
        } catch (error) {
            console.error(`Failed to save data`, error);
        }
    }, 500);
};

export const loadUserData = async (): Promise<Partial<UserData>> => {
    try {
        const lf = getLocalForage();
        const keyNames = Object.keys(KEYS) as (keyof UserData)[];
        const promises = keyNames.map(keyName => lf.getItem(KEYS[keyName]));
        const values = await Promise.all(promises);

        const data: Partial<UserData> = {};
        let hasData = false;
        keyNames.forEach((key, index) => {
            if (values[index] !== null && values[index] !== undefined) {
                (data as any)[key] = values[index];
                hasData = true;
            }
        });

        if (!hasData || !data.bots || data.bots.length === 0) {
            const shadow = localStorage.getItem(SHADOW_BACKUP_KEY);
            if (shadow) {
                try {
                    const shadowData = JSON.parse(shadow);
                    console.log("Database empty. Recovering from Shadow Persistence...");
                    return shadowData;
                } catch (e) {
                    console.error("Failed to parse shadow backup", e);
                    return {};
                }
            }
        }

        return data;
    } catch (error) {
        console.error(`Failed to load data`, error);
        return {};
    }
};

export const clearUserData = async (): Promise<void> => {
    try {
        const lf = getLocalForage();
        await Promise.all(Object.values(KEYS).map(key => lf.removeItem(key)));
        localStorage.removeItem(SHADOW_BACKUP_KEY);
    } catch (error) {
        console.error(`Failed to clear data`, error);
    }
};

export const loadChatHistoryForBot = async (botId: string): Promise<ChatMessage[]> => {
    try {
        const lf = getLocalForage();
        const history = await lf.getItem(KEYS.chatHistories);
        return (history as Record<string, ChatMessage[]>)?.[botId] || [];
    } catch (error) {
        console.error(`Failed to load chat history for bot ${botId}`, error);
        return [];
    }
};

export const getChatHistory = async (botId: string): Promise<ChatMessage[]> => {
    return loadChatHistoryForBot(botId);
};

export const appendMessage = async (botId: string, message: ChatMessage): Promise<void> => {
    try {
        const lf = getLocalForage();
        const history = await lf.getItem(KEYS.chatHistories) as Record<string, ChatMessage[]> || {};
        const botHistory = history[botId] || [];
        history[botId] = [...botHistory, message];
        await lf.setItem(KEYS.chatHistories, history);
        syncShadowBackup({ chatHistories: history });
    } catch (error) {
        console.error(`Failed to append message for bot ${botId}`, error);
    }
};
