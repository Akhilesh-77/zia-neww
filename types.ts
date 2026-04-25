
export type AIModelOption = 
  | 'gemini-3-flash-preview'
  | 'gemini-3-pro-preview'
  | 'gemini-2.5-flash' 
  | 'gemini-2.5-pro' 
  | 'gemini-flash-latest' 
  | 'gemini-flash-lite-latest' 
  | 'venice-dolphin-mistral-24b' 
  | 'mistralai-devstral-2512' 
  | 'deepseek-r1-free'
  | 'deepseek-chat'
  | 'deepseek-reasoner'
  | 'local-offline';

export type VoicePreference = string;

export type ConversationMode = 'normal' | 'spicy' | 'extreme';
export type BotGender = 'female' | 'male' | 'fluid';

export interface User {
  id: string;
  name: string;
  email: string;
  photoUrl: string;
}

export interface SavedPrompt {
  id: string;
  title: string;
  content: string;
}

export interface HumanCoreProfile {
  name: string;
  chatDisplayName?: string | null;
  description: string;
  personality: string;
  photo: string;
  originalPhoto?: string | null;
  scenario: string;
  conversationMode?: ConversationMode;
  gender?: BotGender;
}

export interface BotProfile {
  id:string;
  name: string; // For single bots: Human's Name. For dual bots: Overall Title.
  botType: 'single' | 'dual';

  // --- Human 1 properties (existing fields are used for H1) ---
  human1Name?: string; // Explicit name for H1 in a dual bot context, while `name` is the title.
  description: string;
  personality: string;
  photo: string; // base64 data URL
  originalPhoto?: string | null; // base64 data URL (uncropped original)
  scenario: string;
  chatDisplayName?: string | null;
  conversationMode?: ConversationMode;
  gender?: BotGender;
  
  // --- Human 2 properties ---
  human2?: HumanCoreProfile | null;

  // --- Shared properties ---
  thumbnailPhoto?: string | null; // base64 data URL for home screen card
  originalThumbnailPhoto?: string | null; // base64 data URL (uncropped original)
  chatBackground?: string | null; // base64 data URL
  originalChatBackground?: string | null; // base64 data URL (uncropped original)
  chatBackgroundBrightness?: number; // Brightness percentage (e.g., 100)
  personaId?: string | null;
  galleryImages?: string[]; // List of additional images (base64)
  originalGalleryImages?: string[]; // List of original uncropped additional images (base64)
  restoredHistory?: ChatMessage[]; // Virtual field for session restoration
  femaleRefImage?: string | null;
  maleRefImage?: string | null;
  
  // --- Backward Compatibility ---
  isSpicy?: boolean; 
}

export interface ChatMessage {
  id: string;
  text: string;
  sender: 'user' | 'bot';
  timestamp: number;
  imageUrl?: string; // Support for scenario images
  speakingHuman?: 'human1' | 'human2'; // Identifies speaker in dual bot mode
}

export interface GeminiSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  lastTimestamp: number;
}

export interface Persona {
  id: string;
  name: string;
  description?: string;
  personality: string;
  photo?: string | null; // base64 data URL
}

export interface ChatSession {
  startTime: number;
  endTime: number;
  botId: string;
}

export interface CustomBlock {
    id: string;
    name: string;
    description: string;
}

export interface ModelUsage {
    count: number;
    limitReached: boolean;
    lastError?: string;
}

export interface GeminiUsage {
    [date: string]: {
        [modelId: string]: ModelUsage;
    }
}
