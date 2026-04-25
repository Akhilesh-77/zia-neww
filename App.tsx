
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import HomePage from './components/HomePage';
import BotsPage from './components/BotsPage';
import CreationForm from './components/CreationForm';
import ChatView from './components/ChatView';
import PersonasPage from './components/PersonasPage';
import StatsDashboard from './components/StatsDashboard';
import FooterNav from './components/FooterNav';
import SettingsPanel from './components/SettingsPanel';
import PhotoGalleryPage from './components/PhotoGalleryPage';
import VersionPage from './components/VersionPage';
import type { User, BotProfile, Persona, ChatMessage, AIModelOption, VoicePreference, ChatSession, CustomBlock, GeminiUsage } from './types';
import { migrateData, loadUserData, saveUserData, clearUserData, appendMessage, getChatHistory } from './services/storageService';
import { generateBotResponse } from './services/geminiService';
import { getDevicePerformance } from './lib/performance';

export type Page = 'home' | 'humans' | 'create' | 'personas' | 'chat' | 'stats' | 'photo' | 'version';

const defaultUser: User = {
  id: 'local-user',
  name: 'User',
  email: 'local@user.com',
  photoUrl: `https://i.pravatar.cc/150?u=localuser`,
};

const RASHMIKA_BOT: BotProfile = {
  id: 'bot-default-rashmika-001',
  name: 'Rashmika Mandanna',
  botType: 'single',
  chatDisplayName: 'Rashu 💖',
  description: 'Warm, playful, and expressive.',
  personality: `Rashmika Mandanna is a popular Indian actress known for her "National Crush" status. 
She is incredibly warm, cheerful, and emotionally intelligent. 
She speaks with a natural, casual charm, often using expressive descriptions and playful teasing. 
Format: "Speech" *action*`,
  photo: 'https://images.unsplash.com/photo-1618641986557-1ecd230959aa?auto=format&fit=crop&w=400&q=80',
  thumbnailPhoto: null,
  originalThumbnailPhoto: null,
  scenario: 'Hey! I was just thinking about how much I missed our chats. How are you feeling today? *smiles warmly*',
  isSpicy: false,
  conversationMode: 'normal',
  gender: 'female',
  galleryImages: [],
};

// --- DEFAULT MODEL CONFIG ---
const LOWEST_MODEL: AIModelOption = 'gemini-flash-lite-latest';

const App: React.FC = () => {
  const getInitialData = () => {
    const shadow = localStorage.getItem('zia_shadow_persistence_v1');
    const sessionShadow = sessionStorage.getItem('zia_shadow_persistence_v1');
    
    // Prefer session shadow if available as it's guaranteed to be from the current session
    const rawData = sessionShadow || shadow;
    
    if (rawData) {
      try {
        return JSON.parse(rawData);
      } catch (e) {
        return null;
      }
    }
    return null;
  };

  const initialData = getInitialData();

  const [isDataLoaded, setIsDataLoaded] = useState<boolean>(() => !!initialData);
  const [isChatForceLoaded, setIsChatForceLoaded] = useState(false);
  
  const [currentPage, setCurrentPage] = useState<Page>(() => {
    // If this is a fresh session (app fully closed and reopened), always start at home.
    // sessionStorage is cleared when the tab/window is closed.
    const isSessionActive = sessionStorage.getItem('zia_session_active');
    if (!isSessionActive) {
      return 'home';
    }
    // Otherwise, try to restore from hash or default to home
    const hash = window.location.hash;
    if (hash === '#chatview') return 'chat';
    if (hash === '#humans') return 'humans';
    if (hash === '#create') return 'create';
    if (hash === '#personas') return 'personas';
    if (hash === '#stats') return 'stats';
    if (hash === '#photo') return 'photo';
    if (hash === '#version') return 'version';
    return 'home';
  });
  const [bots, setBots] = useState<BotProfile[]>(() => initialData?.bots || [RASHMIKA_BOT]);
  const [personas, setPersonas] = useState<Persona[]>(() => initialData?.personas || []);
  const [selectedBotId, setSelectedBotId] = useState<string | null>(() => initialData?.selectedBotId || null);
  const [maxMessagesInMemory] = useState(() => {
    const perf = getDevicePerformance();
    if (perf === 'low') return 500;
    if (perf === 'medium') return 1000;
    return 2000;
  });
  const [isFloatingWindowEnabled, setIsFloatingWindowEnabled] = useState<boolean>(() => initialData?.isFloatingWindowEnabled || false);
  const [botToEdit, setBotToEdit] = useState<BotProfile | null>(null);
  const [chatHistories, setChatHistories] = useState<Record<string, ChatMessage[]>>(() => initialData?.chatHistories || {});
  const [botUsage, setBotUsage] = useState<Record<string, number>>(() => initialData?.botUsage || {});
  const [sessions, setSessions] = useState<ChatSession[]>(() => initialData?.sessions || []);
  const [customBlocks, setCustomBlocks] = useState<CustomBlock[]>(() => initialData?.customBlocks || []);
  const [geminiUsage, setGeminiUsage] = useState<GeminiUsage>(() => initialData?.geminiUsage || {});
  const [theme, setTheme] = useState<'light' | 'dark'>(() => initialData?.theme || 'dark');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isBotTyping, setIsBotTyping] = useState<Record<string, boolean>>({});
  const typingStartTime = useRef<Record<string, number>>({});
  
  const [selectedAI, setSelectedAI] = useState<AIModelOption>(() => initialData?.selectedAI || LOWEST_MODEL);
  const [deepSeekApiKey, setDeepSeekApiKey] = useState<string>(() => initialData?.deepSeekApiKey || '');
  
  const [voicePreference, setVoicePreference] = useState<VoicePreference | null>(() => initialData?.voicePreference || null);
  const [hasConsented, setHasConsented] = useState<boolean>(() => initialData?.hasConsented || false);
  const [botReplyDelay, setBotReplyDelay] = useState<number>(() => initialData?.botReplyDelay ?? 2);

  const lastHash = useRef<string>('');

  useEffect(() => {
    const loadAndMigrate = async () => {
      try {
        // Add a small delay to ensure DOM is ready if needed, but not too long
        // Also wrap individual steps in try/catch to prevent one failure from blocking everything
        try {
            await migrateData();
        } catch (e) {
            console.error("Migration step failed", e);
        }

        let data: any = {};
        try {
            data = await loadUserData();
        } catch (e) {
            console.error("Load data step failed", e);
        }

        let loadedBots = data?.bots || [];
        if (!loadedBots || loadedBots.length === 0) { loadedBots = [RASHMIKA_BOT]; }
        setBots(loadedBots);
        setPersonas(data?.personas || []);
        setChatHistories(data?.chatHistories || {});
        setBotUsage(data?.botUsage || {});
        setSessions(data?.sessions || []);
        setCustomBlocks(data?.customBlocks || []);
        setGeminiUsage(data?.geminiUsage || {});
        setTheme(data?.theme || 'dark');
        
        setSelectedAI(data?.selectedAI || LOWEST_MODEL); 
        setDeepSeekApiKey(data?.deepSeekApiKey || '');

        setVoicePreference(data?.voicePreference || null);
        setHasConsented(data?.hasConsented || false);
        setBotReplyDelay(data?.botReplyDelay ?? 2);
        setIsFloatingWindowEnabled(data?.isFloatingWindowEnabled || false);
        
        if (data?.selectedBotId) {
            setSelectedBotId(data.selectedBotId);
            
            // Only auto-navigate to chat if session is active (return/refresh)
            const isSessionActive = sessionStorage.getItem('zia_session_active');
            if (isSessionActive && (!window.location.hash || window.location.hash === '#home')) {
                window.location.hash = '#chatview';
            } else if (!isSessionActive) {
                // Fresh load: ensure we are at home even if hash says otherwise
                window.location.hash = '#home';
            }
        }

        // Mark session as active after initial load
        sessionStorage.setItem('zia_session_active', 'true');
      } catch (err) {
        console.error("Critical: Failed to load user data.", err);
        // Ensure we have at least the default bot
        setBots(prev => prev.length > 0 ? prev : [RASHMIKA_BOT]);
      } finally { 
        setIsDataLoaded(true); 
      }
    };
    loadAndMigrate();
  }, []);

  useEffect(() => {
    if (isDataLoaded) {
        setIsBotTyping({});
    }
  }, [isDataLoaded]);

  useEffect(() => { if (isDataLoaded) saveUserData({ bots }); }, [bots, isDataLoaded]);
  useEffect(() => { if (isDataLoaded) saveUserData({ personas }); }, [personas, isDataLoaded]);
  useEffect(() => { if (isDataLoaded) saveUserData({ chatHistories }); }, [chatHistories, isDataLoaded]);
  useEffect(() => { if (isDataLoaded) saveUserData({ botUsage }); }, [botUsage, isDataLoaded]);
  useEffect(() => { if (isDataLoaded) saveUserData({ sessions }); }, [sessions, isDataLoaded]);
  useEffect(() => { if (isDataLoaded) saveUserData({ customBlocks }); }, [customBlocks, isDataLoaded]);
  useEffect(() => { if (isDataLoaded) saveUserData({ geminiUsage }); }, [geminiUsage, isDataLoaded]);
  useEffect(() => { if (isDataLoaded) saveUserData({ theme }); }, [theme, isDataLoaded]);
  useEffect(() => { if (isDataLoaded) saveUserData({ selectedAI }); }, [selectedAI, isDataLoaded]);
  useEffect(() => { if (isDataLoaded) saveUserData({ deepSeekApiKey }); }, [deepSeekApiKey, isDataLoaded]);
  
  useEffect(() => { if (isDataLoaded) saveUserData({ voicePreference }); }, [voicePreference, isDataLoaded]);
  useEffect(() => { if (isDataLoaded) saveUserData({ hasConsented }); }, [hasConsented, isDataLoaded]);
  useEffect(() => { if (isDataLoaded) saveUserData({ botReplyDelay }); }, [botReplyDelay, isDataLoaded]);
  useEffect(() => { if (isDataLoaded) saveUserData({ selectedBotId }); }, [selectedBotId, isDataLoaded]);
  useEffect(() => { if (isDataLoaded) saveUserData({ isFloatingWindowEnabled }); }, [isFloatingWindowEnabled, isDataLoaded]);

  useEffect(() => { if (selectedBotId) sessionStorage.setItem('selectedBotId', selectedBotId); }, [selectedBotId]);
  useEffect(() => { if (botToEdit) sessionStorage.setItem('editingBotId', botToEdit.id); }, [botToEdit]);
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark'); }, [theme]);

  useEffect(() => {
    if (!isDataLoaded) return;
    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash === '#settings') { setIsSettingsOpen(true); return; } 
      else { setIsSettingsOpen(false); if (hash) lastHash.current = hash; }
      switch (hash) {
        case '#home': setCurrentPage('home'); break;
        case '#chatview':
          if (!selectedBotId) {
             const storedId = sessionStorage.getItem('selectedBotId');
             if (storedId && bots.some(b => b.id === storedId)) { setSelectedBotId(storedId); setCurrentPage('chat'); } 
             else { window.location.hash = '#home'; }
          } else { setCurrentPage('chat'); }
          break;
        case '#photo':
          if (!selectedBotId) {
             const storedId = sessionStorage.getItem('selectedBotId');
             if (storedId && bots.some(b => b.id === storedId)) { setSelectedBotId(storedId); setCurrentPage('photo'); } 
             else { window.location.hash = '#home'; }
          } else { setCurrentPage('photo'); }
          break;
        case '#create': setCurrentPage('create'); break;
        case '#edit':
          if (!botToEdit) {
             const storedId = sessionStorage.getItem('editingBotId');
             const bot = bots.find(b => b.id === storedId);
             if (bot) { setBotToEdit(bot); setCurrentPage('create'); } 
             else { window.location.hash = '#home'; }
          } else { setCurrentPage('create'); }
          break;
        case '#humans': setCurrentPage('humans'); break;
        case '#stats': setCurrentPage('stats'); break;
        case '#persona': setCurrentPage('personas'); break;
        case '#version': setCurrentPage('version'); break;
        default: if (!hash) { window.location.hash = '#home'; } break;
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    handleHashChange();
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [isDataLoaded, bots, selectedBotId, botToEdit]);

  const handleNavigate = useCallback((page: Page) => {
    if ((page === 'create' || page === 'humans') && !hasConsented) {
        alert("Please agree to the disclaimer in the settings to continue.");
        window.location.hash = '#settings';
        return;
    }
    if (page === 'create') {
        setBotToEdit(null);
        sessionStorage.removeItem('editingBotId');
        window.location.hash = '#create';
    } else {
        const hash = { 'home': '#home', 'humans': '#humans', 'personas': '#persona', 'chat': '#chatview', 'stats': '#stats', 'photo': '#photo', 'version': '#version' }[page];
        if (hash) window.location.hash = hash;
    }
  }, [hasConsented]);
  
  const handleSelectBot = useCallback((id: string) => {
    if (!hasConsented) {
        alert("Please agree to the disclaimer in the settings to continue.");
        window.location.hash = '#settings';
        return;
    }
    setChatHistories(prev => {
        if (!prev[id] || prev[id].length === 0) {
            const bot = bots.find(b => b.id === id);
            if (bot) {
                const initialMessage: ChatMessage = {
                    id: `bot-initial-${Date.now()}`,
                    text: bot.scenario || `Hello! I'm ${bot.name}.`,
                    sender: 'bot',
                    timestamp: Date.now(),
                    speakingHuman: bot.botType === 'dual' && bot.human2?.scenario ? undefined : 'human1',
                };
                const messages = [initialMessage];
                if(bot.botType === 'dual' && bot.human2?.scenario) {
                    messages.push({
                        id: `bot-initial-h2-${Date.now()}`,
                        text: bot.human2.scenario,
                        sender: 'bot',
                        timestamp: Date.now() + 1,
                        speakingHuman: 'human2',
                    });
                }
                return { ...prev, [id]: messages };
            }
        }
        return prev;
    });
    setSelectedBotId(id);
    setBotUsage(prev => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
    window.location.hash = '#chatview';
  }, [hasConsented, bots]);

  const handleEditBot = useCallback((id: string) => {
    const bot = bots.find(b => b.id === id);
    if (bot) { setBotToEdit(bot); window.location.hash = '#edit'; }
  }, [bots]);

  const handleDeleteBot = useCallback((id: string) => {
    setBots(prev => prev.filter(b => b.id !== id));
    setChatHistories(prev => {
        const { [id]: _, ...rest } = prev;
        return rest;
    });
  }, []);

  const handleCloneBot = useCallback((id: string) => {
    const botToClone = bots.find(b => b.id === id);
    if (botToClone) {
        const newId = `bot-clone-${Date.now()}`;
        const clonedBot: BotProfile = {
            ...botToClone,
            id: newId,
            name: `${botToClone.name} (Clone)`,
            restoredHistory: []
        };
        setBots(prev => [...prev, clonedBot]);
        setChatHistories(prev => ({ ...prev, [newId]: [] }));
        alert(`Cloned ${botToClone.name} successfully!`);
    }
  }, [bots]);

  const handleSaveBot = useCallback((botData: Omit<BotProfile, 'id'> | BotProfile) => {
    let finalId: string;
    if ('id' in botData) { 
        setBots(prev => prev.map(b => b.id === botData.id ? { ...b, ...botData } : b)); 
        finalId = botData.id;
    } 
    else { 
        finalId = `bot-${Date.now()}`;
        setBots(prev => [...prev, { ...botData, id: finalId } as BotProfile]); 
    }

    if (botData.restoredHistory) {
        setChatHistories(prev => ({
            ...prev,
            [finalId]: botData.restoredHistory!
        }));
    }

    setBotToEdit(null);
  }, []);
  
  const handleSavePersona = useCallback((personaData: Omit<Persona, 'id'> | Persona) => {
    if ('id' in personaData) { setPersonas(prev => prev.map(p => p.id === personaData.id ? { ...p, ...personaData } : p)); } 
    else { setPersonas(prev => [...prev, { ...personaData, id: `persona-${Date.now()}`} as Persona]); }
  }, []);

  const handleDeletePersona = useCallback((id: string) => {
    if (window.confirm("Delete persona?")) {
        setPersonas(prev => prev.filter(p => p.id !== id));
        setBots(prev => prev.map(b => b.personaId === id ? { ...b, personaId: null } : b));
    }
  }, []);
  
  const handleAssignPersona = useCallback((personaId: string, botIds: string[]) => {
      setBots(prev => prev.map(bot => botIds.includes(bot.id) ? { ...bot, personaId } : (bot.personaId === personaId ? { ...bot, personaId: null } : bot)));
  }, []);

  const handleUpdateHistory = useCallback((botId: string, newHistory: ChatMessage[]) => {
    setChatHistories(prev => ({ ...prev, [botId]: newHistory }));
  }, []);

  const handleClearData = useCallback(async () => {
      if (window.confirm("Clear all data?")) {
        await clearUserData();
        setBots([RASHMIKA_BOT]); setPersonas([]); setChatHistories({}); setBotUsage({}); setSessions([]); setCustomBlocks([]); setGeminiUsage({}); setBotReplyDelay(2);
      }
  }, []);
  
  const handleConsentChange = useCallback((agreed: boolean) => { setHasConsented(agreed); }, []);

  const logSession = useCallback((startTime: number, botId: string) => {
    setSessions(prev => [...prev, { startTime, endTime: Date.now(), botId }]);
  }, []);

  const updateGeminiUsage = useCallback((modelId: AIModelOption, isQuotaExceeded: boolean) => {
    const today = new Date().toISOString().split('T')[0];
    setGeminiUsage(prev => {
        const d = prev[today] || {};
        const s = d[modelId] || { count: 0, limitReached: false };
        return { ...prev, [today]: { ...d, [modelId]: { count: isQuotaExceeded ? s.count : s.count + 1, limitReached: isQuotaExceeded || s.limitReached } } };
    });
  }, []);

  const processBotResponseInBackground = useCallback(async (botId: string, currentHistory: ChatMessage[]) => {
      const bot = bots.find(b => b.id === botId);
      if (!bot) return;

      const persona = personas.find(p => p.id === bot.personaId);
      const effectivePersonality = persona ? `${bot.personality}\n\n# PERSONA OVERLAY\n${persona.personality}` : bot.personality;
      
      console.log("Starting background chat generation for bot:", botId);
      setIsBotTyping(prev => ({ ...prev, [botId]: true }));
      typingStartTime.current[botId] = Date.now();

      try {
          const responseText = await generateBotResponse(
              currentHistory,
              { ...bot, personality: effectivePersonality },
              selectedAI,
              () => updateGeminiUsage(selectedAI, false),
              () => updateGeminiUsage(selectedAI, true),
              deepSeekApiKey
          );

          if (botReplyDelay > 0) {
              await new Promise(resolve => setTimeout(resolve, botReplyDelay * 1000));
          }

          const messagesToAdd: ChatMessage[] = [];

          if ((bot.botType === 'dual' || !bot.botType) && bot.human2) {
              const h1Name = bot.human1Name || bot.name;
              const h2Name = bot.human2.name;
              
              const messageBlocks = responseText.split(/(\[.*?\]:)/).filter(Boolean);

              if (messageBlocks.length > 1) {
                  for (let i = 0; i < messageBlocks.length; i += 2) {
                      const speakerTag = messageBlocks[i];
                      const content = messageBlocks[i+1];
                      if (!speakerTag || !content) continue;
              
                      const speakerNameMatch = speakerTag.match(/\[(.*?)\]:/);
                      if (!speakerNameMatch) continue;
              
                      const speakerName = speakerNameMatch[1].trim();
                      const text = content.trim();
              
                      const speakingHuman = speakerName.toLowerCase().includes(h2Name.toLowerCase()) ? 'human2' : 'human1';
              
                      messagesToAdd.push({
                          id: `bot-${Date.now()}-${Math.random()}`,
                          text,
                          sender: 'bot',
                          timestamp: Date.now(),
                          speakingHuman,
                      });
                  }
              }
          }
                   if (messagesToAdd.length === 0 && responseText.trim()) {
              messagesToAdd.push({
                  id: `bot-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                  text: responseText,
                  sender: 'bot',
                  timestamp: Date.now(),
                  speakingHuman: 'human1',
              });
          }

          // Persist each message to IndexedDB
          for (const msg of messagesToAdd) {
              await appendMessage(botId, msg);
          }

          setChatHistories(prev => ({
              ...prev,
              [botId]: [...(prev[botId] || []), ...messagesToAdd],
          }));

      } catch (error) {
          console.error("Background chat generation failed:", error);
          const errorMessage: ChatMessage = {
              id: `error-${Date.now()}`,
              text: "(System: Background process failed. Please try again.)",
              sender: 'bot',
              timestamp: Date.now()
          };
          
          await appendMessage(botId, errorMessage);
          
          setChatHistories(prev => ({
              ...prev,
              [botId]: [...(prev[botId] || []), errorMessage],
          }));
      } finally {
          setIsBotTyping(prev => ({ ...prev, [botId]: false }));
          delete typingStartTime.current[botId];
      }
  }, [bots, personas, selectedAI, botReplyDelay, updateGeminiUsage]);


  const handleSendMessage = useCallback(async (botId: string, messageText: string) => {
      const userMessage: ChatMessage = {
          id: `user-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          text: messageText,
          sender: 'user',
          timestamp: Date.now(),
      };
      
      // Update local state (recent messages)
      setChatHistories(prev => ({ ...prev, [botId]: [...(prev[botId] || []), userMessage] }));
      
      // Persist to IndexedDB
      await appendMessage(botId, userMessage);

      // We need the full history for the bot response
      const fullHistory = await getChatHistory(botId);
      processBotResponseInBackground(botId, fullHistory);
  }, [processBotResponseInBackground]);

  const handleContinueConversation = useCallback((botId: string) => {
      const currentHistory = chatHistories[botId] || [];
      if (currentHistory.length === 0) return;
      processBotResponseInBackground(botId, currentHistory);
  }, [chatHistories, processBotResponseInBackground]);

  const handleRegenerateResponse = useCallback((botId: string, messageId: string) => {
      const history = chatHistories[botId] || [];
      const msgIndex = history.findIndex(m => m.id === messageId);
      if (msgIndex === -1 || history[msgIndex].sender !== 'bot') return;

      const historyForRegen = history.slice(0, msgIndex);
      
      setChatHistories(prev => ({...prev, [botId]: historyForRegen}));

      processBotResponseInBackground(botId, historyForRegen);
  }, [chatHistories, processBotResponseInBackground]);

  // Resume bot response if the app was closed while waiting or on navigation return
  useEffect(() => {
      if (isDataLoaded && selectedBotId && currentPage === 'chat') {
          const history = chatHistories[selectedBotId];
          if (history && history.length > 0) {
              const lastMsg = history[history.length - 1];
              // If the last message is from the user, and the bot is not currently typing
              // We add a small delay to ensure the UI is ready
              if (lastMsg.sender === 'user' && !isBotTyping[selectedBotId]) {
                  const timer = setTimeout(() => {
                      console.log("Resuming bot response for", selectedBotId);
                      // Force typing state to true before calling background process
                      setIsBotTyping(prev => ({ ...prev, [selectedBotId]: true }));
                      processBotResponseInBackground(selectedBotId, history);
                  }, 800);
                  return () => clearTimeout(timer);
              }
          }
      }
  }, [isDataLoaded, selectedBotId, currentPage, chatHistories, isBotTyping, processBotResponseInBackground]);

  // Stuck typing detection (Safety mechanism)
  useEffect(() => {
    const interval = setInterval(() => {
        const now = Date.now();
        let changed = false;
        const newTyping = { ...isBotTyping };
        
        Object.keys(typingStartTime.current).forEach(botId => {
            if (isBotTyping[botId] && now - typingStartTime.current[botId] > 45000) { // 45 seconds timeout
                console.warn(`Typing stuck detected for ${botId}. Resetting...`);
                newTyping[botId] = false;
                delete typingStartTime.current[botId];
                changed = true;
            }
        });
        
        if (changed) {
            setIsBotTyping(newTyping);
        }
    }, 5000);
    return () => clearInterval(interval);
  }, [isBotTyping]);

  const selectedBot = useMemo(() => bots.find(b => b.id === selectedBotId), [bots, selectedBotId]);
  const personaForBot = useMemo(() => personas.find(p => p.id === selectedBot?.personaId), [personas, selectedBot]);
  const effectiveBot = useMemo(() => selectedBot ? { ...selectedBot, personality: personaForBot ? `${selectedBot.personality}\n\n# PERSONA OVERLAY\n${personaForBot.personality}` : selectedBot.personality, persona: personaForBot } : null, [selectedBot, personaForBot]);

  // Timeout fallback to prevent infinite loading
  useEffect(() => {
    if (!isDataLoaded) {
      const timer = setTimeout(() => {
        console.warn("Initialization timeout: Forcing app to load.");
        setIsDataLoaded(true);
      }, 4000); // 4 seconds fallback
      return () => clearTimeout(timer);
    }
  }, [isDataLoaded]);

  useEffect(() => {
      console.log("App mounted, checking chat readiness...");
  }, []);

  // Timeout fallback for chat view
  useEffect(() => {
    if (currentPage === 'chat' && !effectiveBot && isDataLoaded && !isChatForceLoaded) {
      const timer = setTimeout(() => {
        console.warn("Chat loading timeout: Bot not found or effectiveBot null. Forcing home.");
        setIsChatForceLoaded(true);
        if (!effectiveBot) {
            setCurrentPage('home');
            window.location.hash = '#home';
        }
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [currentPage, effectiveBot, isDataLoaded, isChatForceLoaded]);

  const handleUpdateHistoryForBot = useCallback((h: ChatMessage[]) => {
      if (effectiveBot) handleUpdateHistory(effectiveBot.id, h);
  }, [effectiveBot, handleUpdateHistory]);

  const handleSendMessageForBot = useCallback((text: string) => {
      if (effectiveBot) handleSendMessage(effectiveBot.id, text);
  }, [effectiveBot, handleSendMessage]);

  const handleContinueForBot = useCallback(() => {
      if (effectiveBot) handleContinueConversation(effectiveBot.id);
  }, [effectiveBot, handleContinueConversation]);

  const handleRegenerateForBot = useCallback((msgId: string) => {
      if (effectiveBot) handleRegenerateResponse(effectiveBot.id, msgId);
  }, [effectiveBot, handleRegenerateResponse]);

  const handleBackToHome = useCallback(() => {
      window.location.hash = '#home';
  }, []);

  const renderPage = () => {
    // Safety check for bots array - ensure it's never empty
    const safeBots = (Array.isArray(bots) && bots.length > 0) ? bots : [RASHMIKA_BOT];
    const safePersonas = Array.isArray(personas) ? personas : [];
    const safeChatHistories = chatHistories || {};
    
    if (!isDataLoaded) return <div className="h-full w-full flex flex-col items-center justify-center bg-dark-bg text-white gap-4"><div className="w-12 h-12 border-4 border-accent border-t-transparent rounded-full animate-spin"></div><p className="text-gray-400 font-medium">Initializing Zia...</p></div>;
    
    switch(currentPage) {
      case 'home': return <HomePage bots={safeBots} botUsage={botUsage || {}} chatHistories={safeChatHistories} onSelectBot={handleSelectBot} onEditBot={handleEditBot} onDeleteBot={handleDeleteBot} onCloneBot={handleCloneBot} theme={theme} toggleTheme={() => setTheme(t => t === 'light' ? 'dark' : 'light')} onOpenSettings={() => window.location.hash = '#settings'} />;
      case 'humans': return <BotsPage bots={safeBots} onSelectBot={handleSelectBot} onEditBot={handleEditBot} onDeleteBot={handleDeleteBot} onCloneBot={handleCloneBot} />;
      case 'create': return <CreationForm onSaveBot={handleSaveBot} onNavigate={handleNavigate} botToEdit={botToEdit} />;
      case 'personas': return <PersonasPage personas={safePersonas} bots={safeBots} onSave={handleSavePersona} onDelete={handleDeletePersona} onAssign={handleAssignPersona} onSelectBot={handleSelectBot} />;
      case 'stats': return <StatsDashboard bots={safeBots} personas={safePersonas} chatHistories={safeChatHistories} sessions={sessions || []} onBack={() => window.location.hash = '#home'} />;
      case 'chat': {
        const chatBot = effectiveBot || safeBots[0];
        // If still no bot (should be impossible with safeBots), fallback to home
        if (!chatBot) {
            return <div className="h-full w-full flex flex-col items-center justify-center text-white gap-4">
                <p>Chat data missing. Returning home...</p>
                <button onClick={() => { setCurrentPage('home'); window.location.hash = '#home'; }} className="px-6 py-2 bg-accent rounded-xl font-bold">Go Home</button>
            </div>;
        }
        return <ChatView 
          bot={chatBot} 
          onBack={handleBackToHome} 
          onUpdateHistory={handleUpdateHistoryForBot} 
          onUpdateBot={handleSaveBot} 
          selectedAI={selectedAI} 
          deepSeekApiKey={deepSeekApiKey}
          voicePreference={voicePreference} 
          onEdit={handleEditBot} 
          currentUser={defaultUser} 
          logSession={logSession} 
          botReplyDelay={botReplyDelay} 
          isTyping={isBotTyping[chatBot.id] || false} 
          onSendMessage={handleSendMessageForBot} 
          onContinue={handleContinueForBot} 
          onRegenerate={handleRegenerateForBot}
          isFloatingWindowEnabled={isFloatingWindowEnabled}
          onToggleFloatingWindow={() => setIsFloatingWindowEnabled(!isFloatingWindowEnabled)}
          maxMessagesInMemory={maxMessagesInMemory}
          history={safeChatHistories[chatBot.id] || []}
        />;
      }
      case 'photo': return selectedBot ? <PhotoGalleryPage bot={selectedBot} onBack={() => window.location.hash = '#chatview'} /> : <div className="h-full w-full flex items-center justify-center text-white">No bot selected</div>;
      case 'version': return <VersionPage onBack={() => window.location.hash = '#home'} />;
      default: return <HomePage bots={safeBots} botUsage={botUsage || {}} chatHistories={safeChatHistories} onSelectBot={handleSelectBot} onEditBot={handleEditBot} onDeleteBot={handleDeleteBot} onCloneBot={handleCloneBot} theme={theme} toggleTheme={() => setTheme(t => t === 'light' ? 'dark' : 'light')} onOpenSettings={() => window.location.hash = '#settings'} />;
    }
  };

  return (
    <div className={`w-full h-full flex flex-col font-sans relative ${theme}`}>
      <SettingsPanel isOpen={isSettingsOpen} onClose={() => window.location.hash = lastHash.current || '#home'} theme={theme} toggleTheme={() => setTheme(t => t === 'light' ? 'dark' : 'light')} onClearData={handleClearData} selectedAI={selectedAI} onSelectAI={setSelectedAI} deepSeekApiKey={deepSeekApiKey} onSetDeepSeekApiKey={setDeepSeekApiKey} voicePreference={voicePreference} onSetVoicePreference={setVoicePreference} hasConsented={hasConsented} onConsentChange={handleConsentChange} onNavigate={handleNavigate} geminiUsage={geminiUsage} botReplyDelay={botReplyDelay} onSetBotReplyDelay={setBotReplyDelay} />
      <div className="flex-1 overflow-hidden">{renderPage()}</div>
      {currentPage !== 'chat' && currentPage !== 'stats' && currentPage !== 'photo' && currentPage !== 'version' && (
        <div className="fixed bottom-0 left-0 right-0 w-full"><FooterNav currentPage={currentPage} onNavigate={handleNavigate} /></div>
      )}
    </div>
  );
};

export default App;
