
import React, { useState, useEffect, useRef, useCallback, useMemo, useLayoutEffect } from 'react';
import { motion, AnimatePresence, useDragControls } from 'motion/react';
import type { BotProfile, Persona, ChatMessage, AIModelOption, VoicePreference, User, HumanCoreProfile } from '../types';
import { 
    generateUserSuggestion, 
    generateScenarioText, 
    generateScenarioImage 
} from '../services/geminiService';
import { getChatHistory } from '../services/storageService';
import Toast from './Toast';
import { Virtuoso } from 'react-virtuoso';

// Professional Image Viewer with Zoom and Pan
const PhotoViewer: React.FC<{ src: string; onClose: () => void }> = ({ src, onClose }) => {
    const [scale, setScale] = useState(1);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const lastTouch = useRef({ x: 0, y: 0 });

    const handleWheel = (e: React.WheelEvent) => {
        const delta = e.deltaY * -0.01;
        const newScale = Math.min(Math.max(1, scale + delta), 4);
        setScale(newScale);
        if (newScale === 1) setPosition({ x: 0, y: 0 });
    };

    const handleMouseDown = (e: React.MouseEvent) => {
        if (scale > 1) {
            setIsDragging(true);
            lastTouch.current = { x: e.clientX, y: e.clientY };
        }
    };

    const handleMouseMove = (e: React.MouseEvent) => {
        if (!isDragging) return;
        const dx = e.clientX - lastTouch.current.x;
        const dy = e.clientY - lastTouch.current.y;
        setPosition(prev => ({ x: prev.x + dx, y: prev.y + dy }));
        lastTouch.current = { x: e.clientX, y: e.clientY };
    };

    const handleMouseUp = () => setIsDragging(false);

    return (
        <div
            className="fixed inset-0 bg-black/95 flex items-center justify-center z-[100] animate-fadeIn overflow-hidden select-none"
            onWheel={handleWheel}
            onMouseMove={handleMouseMove}
            onMouseDown={handleMouseDown}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onClick={(e) => { if (scale === 1 && e.target === e.currentTarget) onClose(); }}
        >
            <div 
                className="relative transition-transform duration-200 ease-out"
                style={{ 
                    transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
                    cursor: scale > 1 ? 'grab' : 'default'
                }}
            >
                <img 
                    src={src} 
                    alt="Full view" 
                    className="max-w-[95vw] max-h-[90vh] object-contain pointer-events-none rounded-lg" 
                />
            </div>
            
            <div className="absolute top-6 right-6 flex gap-3 z-50">
                <button 
                    onClick={() => { setScale(s => Math.min(s + 0.5, 4)) }}
                    className="p-3 bg-white/10 backdrop-blur-md rounded-full text-white hover:bg-white/20 transition-all"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                </button>
                <button 
                    onClick={() => { setScale(s => Math.max(1, s - 0.5)); if (scale <= 1.5) setPosition({x:0,y:0}); }}
                    className="p-3 bg-white/10 backdrop-blur-md rounded-full text-white hover:bg-white/20 transition-all"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" /></svg>
                </button>
                <button 
                    onClick={onClose} 
                    className="p-3 bg-white/10 backdrop-blur-md rounded-full text-white hover:bg-red-500 transition-all"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
            </div>
            
            <p className="absolute bottom-6 left-1/2 -translate-x-1/2 text-white/40 text-xs font-medium uppercase tracking-widest pointer-events-none">
                Scroll to Zoom • Drag to Pan
            </p>
        </div>
    );
};

const ChatSettingsModal: React.FC<{
    bot: BotProfile;
    onClose: () => void;
    onSave: (newBrightness: number) => void;
    onBrightnessChange: (newBrightness: number) => void;
    tempBrightness: number;
}> = ({ bot, onClose, onSave, onBrightnessChange, tempBrightness }) => {
    
    const handleSave = () => {
        onSave(tempBrightness);
        onClose();
    };

    return (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[100] animate-fadeIn p-4" onClick={onClose}>
            <div className="bg-dark-bg rounded-2xl shadow-2xl relative max-w-md w-full mx-auto p-6" onClick={(e) => e.stopPropagation()}>
                <h2 className="text-xl font-bold mb-4">Chat Settings</h2>
                {bot.chatBackground && (
                    <div>
                        <label htmlFor="brightness-slider" className="block text-sm font-medium mb-2">Background Brightness</label>
                        <input
                            id="brightness-slider"
                            type="range"
                            min="0"
                            max="200"
                            value={tempBrightness}
                            onChange={(e) => onBrightnessChange(parseInt(e.target.value, 10))}
                            className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-accent"
                        />
                        <div className="text-center text-xs text-gray-400 mt-1">{tempBrightness}%</div>
                    </div>
                )}
                 <div className="flex gap-2 mt-6">
                    <button type="button" onClick={onClose} className="flex-1 bg-gray-500 text-white font-bold py-3 px-4 rounded-2xl transition-colors">Cancel</button>
                    <button type="button" onClick={handleSave} className="flex-1 bg-accent text-white font-bold py-3 px-4 rounded-2xl transition-colors">Save</button>
                </div>
            </div>
        </div>
    )
}

const parseMessage = (text: string) => {
    if (!text || typeof text !== 'string') return '';
    const parts = text.split(/(\*.*?\*)/g);
    return parts.map((part, index) => {
      if (part.startsWith('*') && part.endsWith('*')) {
        return <span key={index} className="text-accent italic">{part.slice(1, -1)}</span>;
      }
      return part;
    });
};

const TypingEffect: React.FC<{ fullText: string; onDone: () => void }> = ({ fullText, onDone }) => {
    const [displayedText, setDisplayedText] = useState('');
    
    useEffect(() => {
        const words = fullText.split(/(\s+)/);
        let currentIndex = 0;
        setDisplayedText('');
        
        const interval = setInterval(() => {
            if (currentIndex < words.length) {
                setDisplayedText(prev => prev + words[currentIndex]);
                currentIndex++;
            } else {
                clearInterval(interval);
                onDone();
            }
        }, 40);

        return () => clearInterval(interval);
    }, [fullText, onDone]);

    return (
        <p className="whitespace-pre-wrap">{parseMessage(displayedText)}</p>
    );
};

const MessageItem = React.memo(({ 
    msg, 
    botAvatar, 
    botDisplayName,
    userAvatar, 
    userAvatarAlt, 
    isDeleting, 
    isCopied, 
    onCopy, 
    onDelete, 
    onPlay, 
    onRegenerate, 
    setPhotoToView,
    onSaveToGallery,
    isLastBotMessage,
    isBgLight,
}: any) => {
    const isSystem = msg.text?.includes("(System:");
    const [isTypingComplete, setIsTypingComplete] = useState(false);
    const hasCompletedTypingRef = useRef(false);

    useEffect(() => {
        hasCompletedTypingRef.current = false;
        setIsTypingComplete(false);
    }, [msg.id]);

    const handleTypingDone = useCallback(() => {
        if (!hasCompletedTypingRef.current) {
            hasCompletedTypingRef.current = true;
            setIsTypingComplete(true);
        }
    }, []);

    const shouldAnimate = msg.sender === 'bot' && isLastBotMessage && !hasCompletedTypingRef.current && !isSystem && (Date.now() - msg.timestamp < 5000);

    const renderStaticMessage = () => {
        const text = msg.text;
        if (msg.sender === 'bot' && !isSystem) {
            const parts = text.split(/(\*.*?\*)/g).filter(Boolean);
            const dialoguePart = parts.filter(p => !p.startsWith('*')).join('').trim();
            const actionPart = parts.filter(p => p.startsWith('*')).join(' ').trim();
            const hasDialogue = dialoguePart.length > 0;
            return (
                <p className="whitespace-pre-wrap">
                    {hasDialogue && `"`}
                    {dialoguePart}
                    {hasDialogue && `"`}
                    {actionPart && ' '}
                    {actionPart && parseMessage(actionPart)}
                </p>
            );
        }
        return <p className="whitespace-pre-wrap">{parseMessage(text)}</p>;
    };

    return (
        <div className={`flex group w-full transition-opacity duration-300 ${isDeleting ? 'opacity-0' : 'opacity-100'} ${
            msg.sender === 'user' ? 'justify-end' : 'justify-start'
        } ${msg.sender === 'user' ? 'items-end' : 'items-start'} gap-3 px-1 py-1`}>

            {msg.sender === 'bot' && (
                <img src={botAvatar} alt={botDisplayName} className="h-12 w-12 md:h-14 md:w-14 rounded-xl object-cover cursor-pointer flex-shrink-0 shadow-md border border-white/5" onClick={() => setPhotoToView(botAvatar)} onError={(e) => (e.target as HTMLImageElement).style.display = 'none'} />
            )}
            
            <div className={`flex ${msg.sender === 'user' ? 'items-end flex-row-reverse' : 'items-end flex-row'} gap-2 flex-1 min-w-0`}>
                
                <div className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'} max-w-full flex-1`}>
                    {msg.sender === 'bot' && botDisplayName && (
                        <p className={`text-xs font-bold mb-1 ml-1 opacity-80 ${isBgLight ? 'text-slate-800' : 'text-gray-300'}`}>{isSystem ? 'System' : botDisplayName}</p>
                    )}
                    
                    <div className={`w-fit max-w-full p-4 md:p-5 rounded-3xl text-[15px] md:text-base leading-relaxed shadow-sm ${
                        msg.sender === 'user' ? 'bg-accent text-white rounded-br-sm' : 
                        (isSystem ? 'bg-red-900/30 text-red-400 border border-red-800/50 rounded-bl-sm' : 'bg-white/5 dark:bg-black/20 rounded-bl-sm border border-white/5')
                    }`}>
                        {msg.imageUrl && (
                            <div className="mb-3 relative group/img">
                                <img src={msg.imageUrl} alt="Scenario" className="w-full h-auto rounded-2xl shadow-lg cursor-pointer hover:brightness-110 transition-all" onClick={() => setPhotoToView(msg.imageUrl)} />
                                <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover/img:opacity-100 transition-opacity">
                                    <button onClick={(e) => { e.stopPropagation(); onSaveToGallery(msg.imageUrl); }} className="p-2 bg-black/60 backdrop-blur-md rounded-full text-white hover:bg-accent transition-all" title="Save to Gallery">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" /></svg>
                                    </button>
                                    <a href={msg.imageUrl} download="scenario_image.png" onClick={(e) => e.stopPropagation()} className="p-2 bg-black/60 backdrop-blur-md rounded-full text-white hover:bg-accent transition-all" title="Download">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                                    </a>
                                </div>
                            </div>
                        )}
                        {shouldAnimate ? (
                            <TypingEffect fullText={msg.text} onDone={handleTypingDone} />
                        ) : (
                            renderStaticMessage()
                        )}
                    </div>
                </div>

                <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity justify-center">
                    {msg.sender === 'user' && (
                        <>
                            <button onClick={() => onCopy(msg.text, msg.id)} className="p-2 rounded-full bg-black/30 hover:bg-accent backdrop-blur-sm" aria-label="Copy message">
                                {isCopied ? (
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                                ) : (
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                                )}
                            </button>
                            <button onClick={() => onDelete(msg.id)} className="p-2 rounded-full bg-black/30 hover:bg-red-500 backdrop-blur-sm" aria-label="Delete message">
                               <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                            </button>
                        </>
                    )}
                    {msg.sender === 'bot' && (
                         <>
                            {!isSystem && (
                                <>
                                    <button onClick={() => onPlay(msg.text)} className="p-2 rounded-full bg-black/30 hover:bg-accent backdrop-blur-sm" aria-label="Play voice"><svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.108 12 5v14c0 .892-1.077 1.337-1.707.707L5.586 15z" /></svg></button>
                                    <button onClick={() => onRegenerate(msg.id)} className="p-2 rounded-full bg-black/30 hover:bg-accent backdrop-blur-sm" aria-label="Regenerate response"><svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" /></svg></button>
                                </>
                            )}
                            <button onClick={() => onDelete(msg.id)} className="p-2 rounded-full bg-black/30 hover:bg-red-500 backdrop-blur-sm" aria-label="Delete message">
                               <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                            </button>
                        </>
                    )}
                </div>
            </div>

            {msg.sender === 'user' && (
                <img src={userAvatar} alt={userAvatarAlt} className="h-12 w-12 md:h-14 md:w-14 rounded-xl object-cover self-end cursor-pointer flex-shrink-0 shadow-md border border-white/5" onClick={() => setPhotoToView(userAvatar)} onError={(e) => (e.target as HTMLImageElement).style.display = 'none'} />
            )}
        </div>
    );
});

interface ChatViewProps {
  bot: BotProfile & { persona?: Persona | null };
  onBack: () => void;
  onUpdateHistory: (newHistory: ChatMessage[]) => void;
  onUpdateBot: (bot: BotProfile) => void;
  selectedAI: AIModelOption;
  deepSeekApiKey?: string;
  voicePreference: VoicePreference | null;
  onEdit: (id: string) => void;
  currentUser: User;
  logSession: (startTime: number, botId: string) => void;
  botReplyDelay: number;
  isTyping: boolean;
  onSendMessage: (messageText: string) => void;
  onContinue: () => void;
  onRegenerate: (messageId: string) => void;
  isFloatingWindowEnabled: boolean;
  onToggleFloatingWindow: () => void;
  maxMessagesInMemory: number;
  history: ChatMessage[];
}

const VirtuosoHeader = React.memo(() => {
    return <div className="h-24"></div>;
});

const VirtuosoFooter = React.memo(({ context }: any) => {
    const { isTyping, human1Photo, botName, thinkingText, footerHeight } = context;
    return (
        <div style={{ paddingBottom: footerHeight + 20 }}>
            {isTyping ? (
                <div className="flex items-end gap-3 justify-start animate-fadeIn py-2 px-1">
                    <img src={human1Photo} alt={botName} className="h-12 w-12 md:h-14 md:w-14 rounded-xl object-cover shadow-md border border-white/5" />
                    <div className="max-w-[85%] p-4 rounded-3xl bg-white/10 dark:bg-black/20 rounded-bl-sm flex flex-col gap-1.5 shadow-sm border border-white/5">
                        <div className="flex items-center gap-2">
                            <div className="flex gap-1">
                                <div className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                                <div className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                                <div className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce"></div>
                            </div>
                            <p className="text-[11px] font-bold text-accent italic">
                                {thinkingText}
                            </p>
                        </div>
                    </div>
                </div>
            ) : <div className="h-4" />}
        </div>
    );
});

const virtuosoComponents = {
    Header: VirtuosoHeader,
    Footer: VirtuosoFooter
};

const ChatView: React.FC<ChatViewProps> = ({ 
    bot, onBack, onUpdateHistory, onUpdateBot, selectedAI, deepSeekApiKey,
    voicePreference, onEdit, currentUser, logSession, 
    botReplyDelay, isTyping, onSendMessage, onContinue, 
    onRegenerate, isFloatingWindowEnabled, onToggleFloatingWindow,
    maxMessagesInMemory, history
}) => {
  const chatHistory = history;

  const [input, setInput] = useState(() => sessionStorage.getItem(`chat_input_${bot.id}`) || '');
  
  useEffect(() => {
    setInput(sessionStorage.getItem(`chat_input_${bot.id}`) || '');
  }, [bot.id]);

  useEffect(() => {
    sessionStorage.setItem(`chat_input_${bot.id}`, input);
  }, [input, bot.id]);

  const [thinkingText, setThinkingText] = useState('');
  const [progress, setProgress] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [photoToView, setPhotoToView] = useState<string | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMediaMenuOpen, setIsMediaMenuOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [tempBrightness, setTempBrightness] = useState(bot.chatBackgroundBrightness ?? 100);
  const [copySuccess, setCopySuccess] = useState(false);
  const [copyConvoSuccess, setCopyConvoSuccess] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);
  const [isGeneratingSuggestion, setIsGeneratingSuggestion] = useState(false);
  const [isBgLight, setIsBgLight] = useState(false);
  
  const [isScenarioPanelOpen, setIsScenarioPanelOpen] = useState(false);
  const [scenarioConstraint, setScenarioConstraint] = useState('');
  const [generatedScenarios, setGeneratedScenarios] = useState<string[]>([]);
  const [isGeneratingScenario, setIsGeneratingScenario] = useState(false);
  const [isGeneratingScenarioImage, setIsGeneratingScenarioImage] = useState(false);
  const [toast, setToast] = useState<{message: string, type: 'success' | 'error' | 'info'} | null>(null);
  
  // Floating Window States
  const [isFloatingPopupOpen, setIsFloatingPopupOpen] = useState(false);
  const dragControls = useDragControls();
  
  const [floatingPosition, setFloatingPosition] = useState(() => {
    const saved = localStorage.getItem(`zia_float_pos_${bot.id}`);
    return saved ? JSON.parse(saved) : { x: window.innerWidth - 80, y: window.innerHeight - 160 };
  });

  const [popupPosition, setPopupPosition] = useState(() => {
    const saved = localStorage.getItem(`zia_popup_pos_${bot.id}`);
    if (saved) return JSON.parse(saved);
    return { 
        x: Math.min(Math.max(20, floatingPosition.x - 130), window.innerWidth - 340), 
        y: Math.min(Math.max(20, floatingPosition.y - 320), window.innerHeight - 350) 
    };
  });

  useEffect(() => {
    localStorage.setItem(`zia_float_pos_${bot.id}`, JSON.stringify(floatingPosition));
  }, [floatingPosition, bot.id]);

  useEffect(() => {
    localStorage.setItem(`zia_popup_pos_${bot.id}`, JSON.stringify(popupPosition));
  }, [popupPosition, bot.id]);

  const [currentGalleryIndex, setCurrentGalleryIndex] = useState(0);
  
  const menuRef = useRef<HTMLDivElement>(null);
  const mediaMenuRef = useRef<HTMLDivElement>(null);
  
  const virtuosoRef = useRef<any>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const [footerHeight, setFooterHeight] = useState(140);

  useLayoutEffect(() => {
    if (footerRef.current) {
      const observer = new ResizeObserver((entries) => {
        for (let entry of entries) {
          setFooterHeight(entry.target.clientHeight);
        }
      });
      observer.observe(footerRef.current);
      return () => observer.disconnect();
    }
  }, []);
  
  // Track if this is the initial mount/load of the chat component
  const isInitialMount = useRef(true);
  const lastBotId = useRef(bot.id);

  // Scroll to bottom on history change if we are already near bottom
  useEffect(() => {
    if (chatHistory.length > 0) {
        const timer = setTimeout(() => {
            virtuosoRef.current?.scrollToIndex({
                index: chatHistory.length - 1,
                behavior: isInitialMount.current ? 'auto' : 'smooth',
                align: 'end'
            });
            isInitialMount.current = false;
        }, 100);
        return () => clearTimeout(timer);
    }
  }, [chatHistory.length, bot.id]);

  const human1 = useMemo(() => ({
    name: bot.human1Name || bot.name,
    displayName: bot.chatDisplayName || bot.human1Name || bot.name,
    photo: bot.photo,
  }), [bot]);

  const human2 = useMemo(() => {
    if (bot.botType !== 'dual' || !bot.human2) return null;
    return {
        name: bot.human2.name,
        displayName: bot.human2.chatDisplayName || bot.human2.name,
        photo: bot.human2.photo,
    };
  }, [bot]);

  useEffect(() => {
    if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [input]);

  useEffect(() => {
      let interval: any;
      if (isTyping) {
          const thinkingStatuses = [
            "Thinking… 🤔", "Reading messages… 👀", "Searching for words… 💭", "Analyzing conversation… 🧠", "Listening patiently… 👂"
          ];
          let currentIdx = 0;
          setThinkingText(thinkingStatuses[0]);
          interval = setInterval(() => {
              currentIdx = (currentIdx + 1) % thinkingStatuses.length;
              setThinkingText(thinkingStatuses[currentIdx]);
          }, 2500);
      } else {
          setThinkingText('');
      }
      return () => { if (interval) clearInterval(interval); };
  }, [isTyping]);

  useEffect(() => {
    let progressInterval: any;
    if (isTyping) {
        setProgress(0);
        const startTime = Date.now();
        const estimatedTotal = (Math.max(botReplyDelay, 1) + 2.5) * 1000;
        
        progressInterval = setInterval(() => {
            const elapsed = Date.now() - startTime;
            const newProgress = Math.min((elapsed / estimatedTotal) * 100, 98);
            setProgress(newProgress);
        }, 100);
    } else {
        if (progress > 0) {
            setProgress(100);
            const timeout = setTimeout(() => setProgress(0), 800);
            return () => clearTimeout(timeout);
        }
    }
    return () => clearInterval(progressInterval);
  }, [isTyping, botReplyDelay]);

    useEffect(() => {
        if (!bot.chatBackground) {
            setIsBgLight(false); // Default for dark theme
            return;
        }
        const img = new Image();
        img.src = bot.chatBackground;
        img.crossOrigin = "Anonymous";
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            canvas.width = img.width;
            canvas.height = img.height;
            ctx.drawImage(img, 0, 0);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imageData.data;
            let colorSum = 0;
            for (let i = 0; i < data.length; i += 4 * 10) { // Sample pixels
                colorSum += (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
            }
            const brightness = colorSum / (data.length / (4 * 10));
            setIsBgLight(brightness > 140);
        };
        img.onerror = () => setIsBgLight(false);
    }, [bot.chatBackground]);
  
  const userAvatar = bot.persona?.photo || currentUser.photoUrl; 
  const userAvatarAlt = bot.persona?.name || currentUser.name || 'User';

  useEffect(() => {
    const startTime = Date.now();
    return () => { logSession(startTime, bot.id); };
  }, [bot.id, logSession]);

  useEffect(() => {
    const loadVoices = () => {
        const availableVoices = window.speechSynthesis.getVoices();
        if(availableVoices.length > 0) setVoices(availableVoices);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => { window.speechSynthesis.onvoiceschanged = null; };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
        if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
            setIsMenuOpen(false);
        }
        if (mediaMenuRef.current && !mediaMenuRef.current.contains(event.target as Node)) {
            setIsMediaMenuOpen(false);
        }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);


  const handlePlayVoice = useCallback((text: string) => {
    if (!text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    if (voicePreference && voices.length > 0) {
        const desiredVoice = voices.find(v => v.name === voicePreference) || 
                             voices.find(v => voicePreference && v.name.toLowerCase().includes(voicePreference)) || 
                             voices[0];
        utterance.voice = desiredVoice || voices[0];
    }
    window.speechSynthesis.speak(utterance);
  }, [voicePreference, voices]);


  const handleSend = (messageText: string) => {
    if (!messageText.trim() || isTyping) return;
    onSendMessage(messageText);
    setInput('');
  };

  const handleSuggest = async () => {
    if (isGeneratingSuggestion || isTypingRef.current) return;
    setIsGeneratingSuggestion(true);
    setIsMediaMenuOpen(false);

    try {
        const suggestion = await generateUserSuggestion(
            chatHistory,
            { name: bot.name, personality: bot.personality, conversationMode: bot.conversationMode, gender: bot.gender },
            selectedAI,
            deepSeekApiKey
        );
        setInput(suggestion);
    } catch (err) {
        console.error("Suggestion generation failed", err);
        // Fallback UI or silent fail
    } finally {
        setIsGeneratingSuggestion(false);
    }
  };

  const handleGenerateScenario = async () => {
      if (isGeneratingScenario || isTypingRef.current) return;
      setIsGeneratingScenario(true);
      try {
          const scenarios = await generateScenarioText(
              chatHistory,
              bot,
              scenarioConstraint,
              selectedAI,
              deepSeekApiKey
          );
          setGeneratedScenarios(scenarios);
      } catch (err) {
          console.error("Scenario text generation failed", err);
          setToast({ message: "Failed to generate scenarios. Please try again.", type: 'error' });
      } finally {
          setIsGeneratingScenario(false);
      }
  };

  const handleGenerateScenarioImage = async () => {
      if (isGeneratingScenarioImage || isTypingRef.current) return;
      
      if (!bot.femaleRefImage) {
          setToast({ message: "A Female Reference Image is mandatory to use the Scenario Image Generator. Please upload one in the 'Edit Human' form.", type: 'error' });
          setIsMediaMenuOpen(false);
          return;
      }

      setIsGeneratingScenarioImage(true);
      setIsMediaMenuOpen(false);

      try {
          const defaultContext = bot.maleRefImage 
              ? `A cinematic interaction between ${bot.name} and the male partner.` 
              : `A cinematic scene featuring ${bot.name} alone.`;
          
          const contextDesc = input.trim() || chatHistory.slice(-2).map(m => m.text).join(' ') || defaultContext;
          const base64 = await generateScenarioImage(chatHistory, bot, contextDesc);
          
          const botMsg: ChatMessage = {
              id: `bot-scenario-img-${Date.now()}`,
              text: "*shares a visual of this moment*",
              sender: 'bot',
              timestamp: Date.now(),
              imageUrl: `data:image/png;base64,${base64}`
          };
          onUpdateHistory([...chatHistory, botMsg]);
      } catch (err) {
          console.error("Scenario image failed", err);
          setToast({ message: "Failed to generate consistent image. Ensure the Human has a high-quality female reference photo.", type: 'error' });
      } finally {
          setIsGeneratingScenarioImage(false);
      }
  };

  const handleCopyMessage = useCallback((text: string, messageId: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
        setCopiedMessageId(messageId);
        setTimeout(() => setCopiedMessageId(null), 2000);
    }).catch(err => console.error("Copy failed:", err));
  }, []);

  const chatHistoryRef = useRef(chatHistory);
  useEffect(() => {
    chatHistoryRef.current = chatHistory;
  }, [chatHistory]);

  const handleDeleteMessage = useCallback((messageId: string) => {
      setDeletingMessageId(messageId);
      setTimeout(() => {
        const newHistory = chatHistoryRef.current.filter(m => m.id !== messageId);
        onUpdateHistory(newHistory);
        setDeletingMessageId(null);
      }, 300);
  }, [onUpdateHistory]);
  
  const isTypingRef = useRef(isTyping);
  useEffect(() => {
    isTypingRef.current = isTyping;
  }, [isTyping]);

  const handleRegenerateMessage = useCallback((messageId: string) => {
      if (isTypingRef.current) return;
      onRegenerate(messageId);
  }, [onRegenerate]);

  const handleSaveToGallery = useCallback((imageUrl: string) => {
      const updatedBot = {
          ...bot,
          galleryImages: [...(bot.galleryImages || []), imageUrl],
          originalGalleryImages: [...(bot.originalGalleryImages || bot.galleryImages || []), imageUrl]
      };
      onUpdateBot(updatedBot);
      setToast({ message: "Scenario image saved to this human's gallery!", type: 'success' });
  }, [bot, onUpdateBot]);

  const handleEditClick = useCallback((e: React.MouseEvent | React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    onEdit(bot.id);
    setIsMenuOpen(false);
  }, [onEdit, bot.id]);

  const handlePersonaClick = useCallback((e: React.MouseEvent | React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    window.location.hash = '#persona';
    setIsMenuOpen(false);
  }, []);

  const handleNewChatClick = useCallback((e: React.MouseEvent | React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    setIsMenuOpen(false);
    
    // Clear session storage for input
    sessionStorage.removeItem(`chat_input_${bot.id}`);
    setInput('');

    // Create initial message based on bot scenario
    const initialMessage: ChatMessage = {
        id: `bot-initial-${Date.now()}`,
        text: bot.scenario || `Hello! I'm ${bot.name}.`,
        sender: 'bot',
        timestamp: Date.now(),
        speakingHuman: bot.botType === 'dual' && bot.human2?.scenario ? undefined : 'human1',
    };
    
    const messages = [initialMessage];
    if (bot.botType === 'dual' && bot.human2?.scenario) {
        messages.push({
            id: `bot-initial-h2-${Date.now()}`,
            text: bot.human2.scenario,
            sender: 'bot',
            timestamp: Date.now() + 1,
            speakingHuman: 'human2',
        });
    }

    onUpdateHistory(messages);
    
    // Force scroll to top/reset
    if (virtuosoRef.current) {
        virtuosoRef.current.scrollToIndex({ index: 0, align: 'start' });
    }
  }, [onUpdateHistory, bot]);

  const handleCopyPrompt = useCallback((e: React.MouseEvent | React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    const promptToCopy = " . Reply in short, simple messages, just like a human would in a chat.";
    navigator.clipboard.writeText(promptToCopy).then(() => {
        setCopySuccess(true);
        setTimeout(() => setCopySuccess(false), 2000);
    });
    setIsMenuOpen(false);
  }, []);

  const handleCopyConversation = useCallback((e: React.MouseEvent | React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    const convoText = chatHistory.map(m => m.text).join('\n\n');
    navigator.clipboard.writeText(convoText).then(() => {
        setCopyConvoSuccess(true);
        setTimeout(() => setCopyConvoSuccess(false), 2000);
    });
    setIsMenuOpen(false);
  }, [chatHistory]);

  const handleOpenSettings = useCallback((e: React.MouseEvent | React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    setTempBrightness(bot.chatBackgroundBrightness ?? 100);
    setIsSettingsOpen(true);
    setIsMenuOpen(false);
  }, [bot.chatBackgroundBrightness]);
  
  const handleSaveSettings = (newBrightness: number) => {
    onUpdateBot({ ...bot, chatBackgroundBrightness: newBrightness });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isTypingRef.current) return;
    if (input.trim()) {
        handleSend(input);
    } else {
        onContinue();
    }
  };

  const lastBotMessageId = useMemo(() => {
    for (let i = chatHistory.length - 1; i >= 0; i--) {
        if (chatHistory[i].sender === 'bot') return chatHistory[i].id;
    }
    return undefined;
  }, [chatHistory]);

  const virtuosoContext = useMemo(() => ({
      isTyping,
      human1Photo: human1.photo,
      botName: bot.name,
      thinkingText,
      footerHeight
  }), [isTyping, human1.photo, bot.name, thinkingText, footerHeight]);

  return (
    <div className="h-full w-full flex flex-col bg-light-bg text-light-text dark:bg-dark-bg dark:text-dark-text relative">
        {photoToView && <PhotoViewer src={photoToView} onClose={() => setPhotoToView(null)} />}
        {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
        {isSettingsOpen && (
            <ChatSettingsModal 
                bot={bot}
                onClose={() => setIsSettingsOpen(false)}
                onSave={handleSaveSettings}
                onBrightnessChange={setTempBrightness}
                tempBrightness={tempBrightness}
            />
        )}
        {bot.chatBackground && (
            <div 
              style={{
                  backgroundImage: `url(${bot.chatBackground})`,
                  filter: `brightness(${isSettingsOpen ? tempBrightness : (bot.chatBackgroundBrightness ?? 100)}%)`
              }} 
              className="fixed inset-0 w-full h-full bg-cover bg-center z-0 opacity-85 transition-all duration-300" >
                <div className="absolute inset-0 w-full h-full bg-black/50"></div>
            </div>
        )}
      <header className="fixed top-4 left-1/2 -translate-x-1/2 w-[94%] max-w-5xl flex items-center py-2.5 px-3.5 z-[60] bg-black/40 dark:bg-black/60 backdrop-blur-2xl border border-white/10 rounded-[2.5rem] shadow-[0_20px_50px_rgba(0,0,0,0.5)] transition-all duration-300 ring-1 ring-white/5">
        <button onClick={onBack} className="p-2.5 rounded-2xl bg-white/5 hover:bg-white/15 transition-all duration-200 text-white active:scale-95">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" /></svg>
        </button>
        <div className="relative ml-2.5 group">
            <img src={human1.photo} alt={bot.name} className="h-11 w-11 md:h-12 md:w-12 rounded-2xl object-cover cursor-pointer shadow-lg border border-white/20 transition-transform duration-300 group-hover:scale-105" onClick={() => setPhotoToView(human1.photo)} onError={(e) => (e.target as HTMLImageElement).src = 'https://via.placeholder.com/40'} />
            <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-green-500 border-2 border-black rounded-full shadow-sm"></div>
        </div>
        <div className="ml-3 flex-1 min-w-0">
          <h2 className="font-bold truncate text-white text-sm md:text-base tracking-tight">{bot.name}</h2>
          {isTyping ? (
             <p className="text-[10px] font-bold text-accent animate-pulse truncate flex items-center gap-1">
               <span className="w-1 h-1 bg-accent rounded-full animate-bounce"></span>
               {thinkingText}
             </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
            <div className="px-2 py-1 rounded-lg bg-white/5 border border-white/5 hidden sm:flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 bg-accent rounded-full animate-pulse shadow-[0_0_8px_rgba(0,123,255,0.8)]"></div>
                <span className="text-[9px] font-black tracking-widest text-white/60 uppercase">zia.ai</span>
            </div>
            <div className="relative" ref={menuRef}>
                <button onClick={(e) => { e.stopPropagation(); setIsMenuOpen(!isMenuOpen); }} className="p-2.5 rounded-2xl bg-white/5 hover:bg-white/15 transition-all duration-200 text-white active:scale-95">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" /></svg>
                </button>
            {isMenuOpen && (
                <>
                    <div 
                        className="fixed inset-0 z-40 bg-transparent" 
                        onClick={() => setIsMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-4 w-52 bg-black/80 backdrop-blur-2xl rounded-2xl shadow-2xl animate-fadeIn z-50 overflow-hidden border border-white/10 ring-1 ring-white/5">
                        <button onPointerDown={handleNewChatClick} className="w-full text-left px-4 py-3.5 text-sm text-white hover:bg-accent transition-colors flex items-center gap-3">
                            <div className="p-1.5 bg-white/10 rounded-lg"><svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg></div>
                            New Chat
                        </button>
                        <button onPointerDown={() => { onUpdateHistory([]); setIsMenuOpen(false); }} className="w-full text-left px-4 py-3.5 text-sm text-white hover:bg-red-500 transition-colors border-t border-white/5 flex items-center gap-3">
                            <div className="p-1.5 bg-white/10 rounded-lg"><svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></div>
                            Clear Conversation
                        </button>
                        <button onPointerDown={handleEditClick} className="w-full text-left px-4 py-3.5 text-sm text-white hover:bg-accent transition-colors border-t border-white/5 flex items-center gap-3">
                            <div className="p-1.5 bg-white/10 rounded-lg"><svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.5L15.232 5.232z"/></svg></div>
                            Edit Human
                        </button>
                        <button onPointerDown={handlePersonaClick} className="w-full text-left px-4 py-3.5 text-sm text-white hover:bg-accent transition-colors border-t border-white/5 flex items-center gap-3">
                            <div className="p-1.5 bg-white/10 rounded-lg"><svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg></div>
                            Persona
                        </button>
                        <button onPointerDown={handleOpenSettings} className="w-full text-left px-4 py-3.5 text-sm text-white hover:bg-accent transition-colors border-t border-white/5 flex items-center gap-3">
                            <div className="p-1.5 bg-white/10 rounded-lg"><svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37a1.724 1.724 0 002.572-1.065z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg></div>
                            Settings
                        </button>
                        <button onPointerDown={() => { onToggleFloatingWindow(); setIsMenuOpen(false); }} className="w-full text-left px-4 py-3.5 text-sm text-white hover:bg-accent transition-colors border-t border-white/5 flex items-center gap-3">
                            <div className="p-1.5 bg-white/10 rounded-lg"><svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg></div>
                            {isFloatingWindowEnabled ? 'Disable Floating Window' : 'Floating Window'}
                        </button>
                    </div>
                </>
            )}
        </div>
      </div>
        {progress > 0 && (
            <div 
                className="absolute bottom-0 left-8 right-8 h-[2px] bg-accent transition-all duration-300 ease-linear shadow-[0_0_12px_rgba(0,123,255,0.8)] z-[70] rounded-full" 
                style={{ width: `calc(${progress}% - 4rem)` }}
            />
        )}
      </header>

      <main className="fixed inset-0 z-10 overflow-hidden">
        {chatHistory.length === 0 ? (
            <div className="h-full w-full flex flex-col items-center justify-center p-8 text-center opacity-40">
                <div className="w-16 h-16 mb-4 rounded-full bg-white/10 flex items-center justify-center">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
                </div>
                <p className="text-sm font-medium">No messages yet.<br/>Start the conversation below.</p>
            </div>
        ) : (
            <Virtuoso
                ref={virtuosoRef}
                key={bot.id}
                data={chatHistory}
                computeItemKey={(index, item) => item.id}
                initialTopMostItemIndex={chatHistory.length > 0 ? chatHistory.length - 1 : 0}
                followOutput={(isAtBottom) => isAtBottom ? 'smooth' : false}
                alignToBottom
                className="h-full w-full no-scrollbar px-2 md:px-4 pt-[112px]"
                style={{ paddingBottom: footerHeight + 20 }}
                itemContent={(index, msg) => {
                    const isBotMsg = msg.sender === 'bot';
                    const speaker = isBotMsg 
                        ? (msg.speakingHuman === 'human2' && human2 ? human2 : human1) 
                        : null;
                    return (
                        <div className="py-0.5">
                            <MessageItem 
                                msg={msg}
                                botAvatar={speaker?.photo}
                                botDisplayName={speaker?.displayName}
                                userAvatar={userAvatar}
                                userAvatarAlt={userAvatarAlt}
                                isDeleting={deletingMessageId === msg.id}
                                isCopied={copiedMessageId === msg.id}
                                onCopy={handleCopyMessage}
                                onDelete={handleDeleteMessage}
                                onPlay={handlePlayVoice}
                                onRegenerate={handleRegenerateMessage}
                                setPhotoToView={setPhotoToView}
                                onSaveToGallery={handleSaveToGallery}
                                isLastBotMessage={msg.id === lastBotMessageId}
                                isBgLight={isBgLight}
                            />
                        </div>
                    );
                }}
                components={virtuosoComponents}
                context={virtuosoContext}
            />
        )}
      </main>

      <footer className="fixed bottom-0 left-0 right-0 z-[60] pointer-events-none">
        <div className="max-w-4xl mx-auto pointer-events-auto px-4" ref={footerRef}>
          <div className="bg-black/60 backdrop-blur-3xl border-t border-x border-white/10 rounded-t-[32px] p-4 shadow-2xl ring-1 ring-white/5">
            <form 
              onSubmit={(e) => {
                  e.preventDefault();
                  if (input.trim()) {
                      handleSend(input);
                  } else {
                      onContinue();
                  }
              }} 
              className="relative flex items-center gap-3"
            >
            <div className="relative flex-1 flex items-center bg-white/5 dark:bg-black/40 rounded-2xl border border-white/10 focus-within:border-accent/50 transition-all shadow-inner">
                <div className="flex items-center pl-2" ref={mediaMenuRef}>
                    <button 
                        type="button" 
                        onClick={() => setIsMediaMenuOpen(!isMediaMenuOpen)} 
                        className={`p-2 rounded-xl transition-all duration-300 ${isMediaMenuOpen ? 'bg-accent text-white rotate-90 scale-110' : 'text-white/40 hover:text-white hover:bg-white/10'}`}
                    >
                       <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                         <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                       </svg>
                    </button>

                    {isMediaMenuOpen && (
                        <div className="absolute bottom-full left-0 mb-4 w-60 bg-black/90 backdrop-blur-3xl border border-white/10 rounded-2xl shadow-2xl animate-fadeIn overflow-hidden z-50 ring-1 ring-white/5">
                            <button 
                                type="button" 
                                onClick={() => { window.location.hash = '#photo'; setIsMediaMenuOpen(false); }}
                                className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-accent transition-colors text-left text-white"
                            >
                                <div className="p-1.5 bg-white/10 rounded-lg"><svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg></div>
                                <span className="text-sm font-bold">Gallery</span>
                            </button>
                            <button 
                                type="button" 
                                onClick={handleGenerateScenarioImage}
                                disabled={isGeneratingScenarioImage}
                                className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-accent transition-colors text-left border-t border-white/5 disabled:opacity-50 text-white"
                            >
                                <div className="p-1.5 bg-white/10 rounded-lg"><svg xmlns="http://www.w3.org/2000/svg" className={`h-4 w-4 ${isGeneratingScenarioImage ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg></div>
                                <span className="text-sm font-bold">AI Visualizer</span>
                            </button>
                            <button 
                                type="button" 
                                onClick={handleSuggest}
                                disabled={isGeneratingSuggestion}
                                className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-accent transition-colors text-left border-t border-white/5 disabled:opacity-50 text-white"
                            >
                                <div className="p-1.5 bg-white/10 rounded-lg"><svg xmlns="http://www.w3.org/2000/svg" className={`h-4 w-4 ${isGeneratingSuggestion ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg></div>
                                <span className="text-sm font-bold">Auto Message</span>
                            </button>
                            <button 
                                type="button" 
                                onClick={() => { setIsScenarioPanelOpen(true); setIsMediaMenuOpen(false); }}
                                className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-accent transition-colors text-left border-t border-white/5 text-white"
                            >
                                <div className="p-1.5 bg-white/10 rounded-lg"><svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg></div>
                                <span className="text-sm font-bold">Update Scenario Gen</span>
                            </button>
                        </div>
                    )}
                </div>

                <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            if (input.trim()) {
                                handleSend(input);
                            } else {
                                onContinue();
                            }
                        }
                    }}
                    placeholder={isGeneratingSuggestion || isGeneratingScenarioImage ? "AI is working..." : "Type your message..."}
                    disabled={isGeneratingSuggestion || isGeneratingScenarioImage}
                    className="flex-1 bg-transparent p-3 text-white text-sm outline-none resize-none placeholder:text-white/20 max-h-32 overflow-y-auto"
                    rows={1}
                />
            </div>
            
            <div className="flex items-center">
                {!input.trim() ? (
                    <button 
                        type="button" 
                        onClick={onContinue}
                        className="p-3 bg-accent/20 hover:bg-accent/30 text-accent rounded-2xl transition-all transform active:scale-95 disabled:opacity-50 border border-accent/30"
                        disabled={isTyping}
                        title="Continue Conversation"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                        </svg>
                    </button>
                ) : (
                    <button 
                        type="submit" 
                        className="p-3 bg-accent text-white rounded-2xl transition-all transform active:scale-95 disabled:opacity-50 shadow-lg shadow-accent/20"
                        disabled={isTyping}
                        title="Send Message"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M12 5l7 7-7 7" />
                        </svg>
                    </button>
                )}
            </div>
          </form>

          {isScenarioPanelOpen && (
            <div className="absolute bottom-full left-0 right-0 mb-4 p-4 bg-black/90 backdrop-blur-3xl border border-white/10 rounded-2xl shadow-2xl animate-fadeIn z-50 ring-1 ring-white/5 max-h-[80vh] overflow-y-auto no-scrollbar">
                <div className="flex justify-between items-center mb-3">
                    <h3 className="text-[10px] font-black text-white/60 uppercase tracking-[0.2em]">Scenario Generator</h3>
                    <button type="button" onClick={() => { setIsScenarioPanelOpen(false); setGeneratedScenarios([]); }} className="text-white/40 hover:text-white transition-colors">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>
                
                {generatedScenarios.length > 0 ? (
                    <div className="flex flex-col gap-2 mb-4">
                        <p className="text-[9px] text-accent font-bold uppercase tracking-widest mb-1">Select a scenario:</p>
                        {generatedScenarios.map((s, i) => (
                            <button
                                key={i}
                                type="button"
                                onClick={() => {
                                    setInput(prev => prev + (prev ? "\n" : "") + s);
                                    setIsScenarioPanelOpen(false);
                                    setGeneratedScenarios([]);
                                    setScenarioConstraint('');
                                }}
                                className="w-full text-left p-3 bg-white/5 hover:bg-accent/20 border border-white/5 rounded-xl text-xs text-white/80 transition-all active:scale-[0.98]"
                            >
                                {s}
                            </button>
                        ))}
                        <button 
                            type="button"
                            onClick={() => setGeneratedScenarios([])}
                            className="text-[9px] text-white/40 hover:text-white uppercase tracking-widest mt-1 text-center"
                        >
                            ← Back to prompt
                        </button>
                    </div>
                ) : (
                    <>
                        <textarea 
                            value={scenarioConstraint}
                            onChange={(e) => setScenarioConstraint(e.target.value)}
                            placeholder="Add descriptive conditions (e.g. dancing in the rain)..."
                            className="w-full bg-white/5 p-3 rounded-xl border border-white/5 text-white text-sm outline-none resize-none mb-3 min-h-[80px] placeholder:text-white/20 focus:border-accent/30 transition-colors"
                        />
                        <button 
                            type="button"
                            onClick={handleGenerateScenario}
                            disabled={isGeneratingScenario}
                            className="w-full bg-accent/20 text-accent font-bold py-2.5 rounded-xl hover:bg-accent/30 transition-all disabled:opacity-50 flex items-center justify-center gap-2 border border-accent/30"
                        >
                            {isGeneratingScenario ? <div className="h-4 w-4 border-2 border-accent/30 border-t-accent rounded-full animate-spin"></div> : <span className="text-xs uppercase tracking-widest">Generate Scenarios</span>}
                        </button>
                    </>
                )}
            </div>
          )}
          </div>
        </div>
      </footer>

      {/* Floating Window Feature */}
      <AnimatePresence>
        {isFloatingWindowEnabled && (
            <>
                <motion.div
                    drag
                    dragMomentum={false}
                    dragConstraints={{ left: 0, right: window.innerWidth - 60, top: 0, bottom: window.innerHeight - 60 }}
                    initial={{ x: floatingPosition.x, y: floatingPosition.y, scale: 0 }}
                    animate={{ x: floatingPosition.x, y: floatingPosition.y, scale: 1 }}
                    exit={{ scale: 0 }}
                    onDragEnd={(_, info) => setFloatingPosition(prev => ({ x: prev.x + info.offset.x, y: prev.y + info.offset.y }))}
                    onClick={() => setIsFloatingPopupOpen(!isFloatingPopupOpen)}
                    className="fixed z-[100] cursor-grab active:cursor-grabbing"
                    style={{ left: 0, top: 0 }}
                >
                    <div className="relative group">
                        <div className="absolute -inset-1 bg-gradient-to-r from-accent to-purple-600 rounded-2xl blur opacity-25 group-hover:opacity-50 transition duration-1000 group-hover:duration-200"></div>
                        <div className="relative h-16 w-16 rounded-2xl overflow-hidden border border-white/20 shadow-2xl bg-black/40 backdrop-blur-xl ring-2 ring-accent/20">
                            <img src={bot.photo} alt={bot.name} className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                            <div className="absolute bottom-1 right-1 w-3.5 h-3.5 bg-green-500 border-2 border-black rounded-full shadow-sm"></div>
                        </div>
                    </div>
                </motion.div>

                {isFloatingPopupOpen && (
                    <motion.div
                        drag
                        dragControls={dragControls}
                        dragListener={false}
                        dragMomentum={false}
                        dragConstraints={{ left: 0, right: window.innerWidth - 320, top: 0, bottom: window.innerHeight - 400 }}
                        initial={{ opacity: 0, scale: 0.9, y: 20, x: popupPosition.x }}
                        animate={{ opacity: 1, scale: 1, y: 0, x: popupPosition.x, top: popupPosition.y }}
                        exit={{ opacity: 0, scale: 0.9, y: 20 }}
                        onDragEnd={(_, info) => setPopupPosition(prev => ({ x: prev.x + info.offset.x, y: prev.y + info.offset.y }))}
                        className="fixed z-[110] w-80 bg-black/95 backdrop-blur-3xl border border-white/10 rounded-[32px] shadow-2xl overflow-hidden ring-1 ring-white/10"
                        style={{ left: 0, top: 0 }}
                    >
                        <div className="relative aspect-[4/5] group/gallery">
                            {bot.galleryImages && bot.galleryImages.length > 0 ? (
                                <>
                                    <AnimatePresence mode="wait">
                                        <motion.img
                                            key={currentGalleryIndex}
                                            src={bot.galleryImages[currentGalleryIndex]}
                                            initial={{ opacity: 0, x: 20 }}
                                            animate={{ opacity: 1, x: 0 }}
                                            exit={{ opacity: 0, x: -20 }}
                                            className="w-full h-full object-cover"
                                            referrerPolicy="no-referrer"
                                        />
                                    </AnimatePresence>
                                    
                                    {bot.galleryImages.length > 1 && (
                                        <>
                                            <button 
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setCurrentGalleryIndex(prev => (prev - 1 + bot.galleryImages!.length) % bot.galleryImages!.length);
                                                }}
                                                className="absolute left-3 top-1/2 -translate-y-1/2 p-2 bg-black/40 backdrop-blur-md rounded-full text-white opacity-0 group-hover/gallery:opacity-100 transition-opacity"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" /></svg>
                                            </button>
                                            <button 
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setCurrentGalleryIndex(prev => (prev + 1) % bot.galleryImages!.length);
                                                }}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 p-2 bg-black/40 backdrop-blur-md rounded-full text-white opacity-0 group-hover/gallery:opacity-100 transition-opacity"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" /></svg>
                                            </button>
                                            
                                            <div className="absolute bottom-10 left-1/2 -translate-x-1/2 flex gap-1.5">
                                                {bot.galleryImages.map((_, i) => (
                                                    <div key={i} className={`h-1 rounded-full transition-all ${i === currentGalleryIndex ? 'w-4 bg-accent' : 'w-1 bg-white/30'}`} />
                                                ))}
                                            </div>
                                        </>
                                    )}
                                </>
                            ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-white/5">
                                    <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-white/20" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                                    </div>
                                    <p className="text-xs text-white/40 font-medium">No gallery images available for this chatbot.</p>
                                </div>
                            )}
                            
                            <button 
                                onClick={() => setIsFloatingPopupOpen(false)}
                                className="absolute top-4 right-4 p-2 bg-black/40 backdrop-blur-md rounded-full text-white/80 hover:text-white transition-colors"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>

                            {/* Drag Handle at bottom center */}
                            <div 
                                onPointerDown={(e) => dragControls.start(e)}
                                className="absolute bottom-0 left-0 right-0 h-10 flex items-center justify-center cursor-ns-resize active:cursor-grabbing group/handle"
                            >
                                <div className="w-12 h-1.5 bg-white/30 rounded-full group-hover/handle:bg-white/50 transition-colors shadow-sm"></div>
                            </div>
                        </div>
                    </motion.div>
                )}
            </>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ChatView;
