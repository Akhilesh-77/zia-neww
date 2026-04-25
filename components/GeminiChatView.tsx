
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { ChatMessage, AIModelOption, GeminiSession } from '../types';
import { generateGeminiRawResponse } from '../services/geminiService';

interface GeminiChatViewProps {
    sessions: GeminiSession[];
    onUpdateSessions: (sessions: GeminiSession[]) => void;
    activeSessionId: string | null;
    onSetActiveSessionId: (id: string | null) => void;
    selectedAI: AIModelOption;
    updateGeminiUsage: (modelId: string, isQuotaExceeded: boolean) => void;
}

/**
 * Available Gemini models for the local selector.
 */
const geminiModels: { id: AIModelOption; name: string }[] = [
    { id: 'gemini-flash-lite-latest', name: 'Flash Lite' },
    { id: 'gemini-flash-latest', name: 'Flash Latest' },
    { id: 'gemini-3-flash-preview', name: '3 Flash' },
    { id: 'gemini-3-pro-preview', name: '3 Pro' },
    { id: 'gemini-2.5-flash', name: '2.5 Flash' },
    { id: 'gemini-2.5-pro', name: '2.5 Pro' },
];

/**
 * Simple Markdown-like renderer for Gemini responses.
 * Supports: Bold, Italic, Lists, Headings, and Paragraphs.
 */
const RawMarkdownRenderer: React.FC<{ text: string }> = ({ text }) => {
    if (!text) return null;

    const parseLine = (line: string) => {
        let content: any = line;
        
        // Headings
        if (line.startsWith('### ')) return <h3 className="text-lg font-bold mt-3 mb-1 text-accent">{line.slice(4)}</h3>;
        if (line.startsWith('## ')) return <h2 className="text-xl font-bold mt-4 mb-2 text-accent border-b border-white/10 pb-1">{line.slice(3)}</h2>;
        if (line.startsWith('# ')) return <h1 className="text-2xl font-bold mt-5 mb-3 text-accent">{line.slice(2)}</h1>;
        
        // Lists
        if (line.startsWith('* ') || line.startsWith('- ')) return <li className="ml-4 list-disc mb-1">{parseInline(line.slice(2))}</li>;
        if (/^\d+\. /.test(line)) return <li className="ml-4 list-decimal mb-1">{parseInline(line.replace(/^\d+\. /, ''))}</li>;

        return <p className="mb-2 leading-relaxed">{parseInline(line)}</p>;
    };

    const parseInline = (content: string) => {
        // Simple Bold and Italic replacement using regex
        const parts = content.split(/(\*\*.*?\*\*|\*.*?\*)/g);
        return parts.map((part, i) => {
            if (part.startsWith('**') && part.endsWith('**')) return <strong key={i} className="font-extrabold text-white">{part.slice(2, -2)}</strong>;
            if (part.startsWith('*') && part.endsWith('*')) return <em key={i} className="italic text-gray-300">{part.slice(1, -1)}</em>;
            return part;
        });
    };

    const lines = text.split('\n');
    return <div className="space-y-1">{lines.map((line, idx) => <React.Fragment key={idx}>{parseLine(line)}</React.Fragment>)}</div>;
};

const GeminiChatView: React.FC<GeminiChatViewProps> = ({ sessions, onUpdateSessions, activeSessionId, onSetActiveSessionId, selectedAI, updateGeminiUsage }) => {
    const [input, setInput] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const [isHistoryOpen, setIsHistoryOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [copyId, setCopyId] = useState<string | null>(null);
    const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
    const [editValue, setEditValue] = useState('');
    
    // Local model override for Gemini Page only
    // UX FIX: Force default to lowest available model on load
    const [localModel, setLocalModel] = useState<AIModelOption>('gemini-flash-lite-latest');

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const isMounted = useRef(true);

    const activeSession = sessions.find(s => s.id === activeSessionId) || null;
    const chatHistory = activeSession?.messages || [];

    // Filtered sessions based on search query
    const filteredSessions = useMemo(() => {
        if (!searchQuery.trim()) return sessions;
        const query = searchQuery.toLowerCase();
        return sessions.filter(s => 
            s.title.toLowerCase().includes(query) || 
            s.messages.some(m => m.text.toLowerCase().includes(query))
        );
    }, [sessions, searchQuery]);

    useEffect(() => {
        isMounted.current = true;
        // If no sessions at all, create one
        if (sessions.length === 0) {
            handleNewChat();
        }
        return () => { isMounted.current = false; };
    }, []);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [chatHistory, isTyping]);

    const handleNewChat = useCallback(() => {
        const newSession: GeminiSession = {
            id: `gem-session-${Date.now()}`,
            title: 'New Conversation',
            messages: [],
            lastTimestamp: Date.now()
        };
        onUpdateSessions([newSession, ...sessions]);
        onSetActiveSessionId(newSession.id);
        setIsHistoryOpen(false);
        setSearchQuery('');
    }, [sessions, onUpdateSessions, onSetActiveSessionId]);

    const handleSend = async (e?: React.FormEvent, customMessages?: ChatMessage[]) => {
        if (e) e.preventDefault();
        const textToSend = customMessages ? "" : input.trim();
        if ((!textToSend && !customMessages) || isTyping || !activeSessionId) return;

        const currentSessions = [...sessions];
        const sessionIdx = currentSessions.findIndex(s => s.id === activeSessionId);
        if (sessionIdx === -1) return;

        let updatedMessages: ChatMessage[];
        if (customMessages) {
            updatedMessages = customMessages;
        } else {
            const userMsg: ChatMessage = {
                id: `gem-user-${Date.now()}`,
                text: textToSend,
                sender: 'user',
                timestamp: Date.now()
            };
            updatedMessages = [...currentSessions[sessionIdx].messages, userMsg];
        }

        currentSessions[sessionIdx] = {
            ...currentSessions[sessionIdx],
            messages: updatedMessages,
            lastTimestamp: Date.now(),
            title: currentSessions[sessionIdx].title === 'New Conversation' ? updatedMessages[0].text.slice(0, 30) + (updatedMessages[0].text.length > 30 ? '...' : '') : currentSessions[sessionIdx].title
        };
        
        onUpdateSessions(currentSessions);
        if (!customMessages) setInput('');
        setIsTyping(true);

        try {
            const responseText = await generateGeminiRawResponse(
                updatedMessages,
                localModel,
                () => updateGeminiUsage(localModel, false),
                () => updateGeminiUsage(localModel, true)
            );

            if (isMounted.current) {
                const botMsg: ChatMessage = {
                    id: `gem-bot-${Date.now()}`,
                    text: responseText,
                    sender: 'bot',
                    timestamp: Date.now()
                };
                
                const finalSessions = [...currentSessions];
                const finalIdx = finalSessions.findIndex(s => s.id === activeSessionId);
                if (finalIdx !== -1) {
                    finalSessions[finalIdx] = {
                        ...finalSessions[finalIdx],
                        messages: [...finalSessions[finalIdx].messages, botMsg],
                        lastTimestamp: Date.now()
                    };
                    onUpdateSessions(finalSessions);
                }
            }
        } finally {
            if (isMounted.current) setIsTyping(false);
        }
    };

    const handleCopy = (text: string, id: string) => {
        navigator.clipboard.writeText(text).then(() => {
            setCopyId(id);
            setTimeout(() => setCopyId(null), 2000);
        });
    };

    const handleRegenerate = useCallback(async (msgId: string) => {
        const msgIdx = chatHistory.findIndex(m => m.id === msgId);
        if (msgIdx === -1 || isTyping) return;

        // Take everything before this bot message
        const messagesBefore = chatHistory.slice(0, msgIdx);
        handleSend(undefined, messagesBefore);
    }, [chatHistory, isTyping, handleSend]);

    const handleEditUserMsg = (msg: ChatMessage) => {
        setEditingMsgId(msg.id);
        setEditValue(msg.text);
    };

    const handleSaveEdit = async () => {
        if (!editingMsgId || !activeSessionId) return;
        const msgIdx = chatHistory.findIndex(m => m.id === editingMsgId);
        if (msgIdx === -1) return;

        const updatedMsg = { ...chatHistory[msgIdx], text: editValue, timestamp: Date.now() };
        const newHistory = [...chatHistory.slice(0, msgIdx), updatedMsg];
        
        setEditingMsgId(null);
        setEditValue('');
        handleSend(undefined, newHistory);
    };

    const handleDeleteMessage = useCallback((msgId: string) => {
        if (!activeSessionId) return;
        const currentSessions = [...sessions];
        const sessionIdx = currentSessions.findIndex(s => s.id === activeSessionId);
        if (sessionIdx === -1) return;

        const updatedMessages = currentSessions[sessionIdx].messages.filter(m => m.id !== msgId);
        currentSessions[sessionIdx] = {
            ...currentSessions[sessionIdx],
            messages: updatedMessages,
            lastTimestamp: Date.now()
        };
        onUpdateSessions(currentSessions);
    }, [activeSessionId, sessions, onUpdateSessions]);

    const handleDeleteSession = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if (window.confirm("Delete this session?")) {
            const remaining = sessions.filter(s => s.id !== id);
            onUpdateSessions(remaining);
            if (activeSessionId === id) {
                onSetActiveSessionId(remaining.length > 0 ? remaining[0].id : null);
                if (remaining.length === 0) handleNewChat();
            }
        }
    };

    const handleClearAllHistory = () => {
        if (window.confirm("ARE YOU SURE? This will permanently delete ALL Gemini sessions. This cannot be undone.")) {
            onUpdateSessions([]);
            handleNewChat();
            setIsHistoryOpen(false);
        }
    };

    return (
        <div className="h-full w-full flex flex-col bg-light-bg text-light-text dark:bg-dark-bg dark:text-dark-text relative">
            <header className="sticky top-0 flex items-center justify-between p-4 border-b border-white/10 dark:border-black/20 z-20 bg-light-bg/80 dark:bg-dark-bg/80 backdrop-blur-sm">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-accent flex items-center justify-center shadow-lg">
                        <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                        </svg>
                    </div>
                    <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                            <select 
                                value={localModel} 
                                onChange={(e) => setLocalModel(e.target.value as AIModelOption)}
                                className="bg-white/5 dark:bg-black/30 border border-white/10 rounded-md text-[10px] font-bold py-0.5 px-1 outline-none text-accent focus:border-accent transition-colors"
                            >
                                {geminiModels.map(m => (
                                    <option key={m.id} value={m.id} className="bg-dark-bg text-white">{m.name}</option>
                                ))}
                            </select>
                            <h2 className="font-bold text-sm leading-tight">Gemini Assistant</h2>
                        </div>
                        <p className="text-[10px] text-gray-500 truncate max-w-[120px]">{activeSession?.title || 'No active session'}</p>
                    </div>
                </div>
                <div className="flex items-center gap-1">
                    <button onClick={handleNewChat} className="p-2 text-gray-400 hover:text-accent transition-colors" title="New Chat">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                    </button>
                    <button onClick={() => setIsHistoryOpen(true)} className="p-2 text-gray-400 hover:text-accent transition-colors" title="History">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    </button>
                </div>
            </header>

            <main className="flex-1 overflow-y-auto p-6 space-y-8 no-scrollbar pb-52">
                {chatHistory.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-full text-center text-gray-500 py-20 animate-fadeIn">
                        <svg className="w-16 h-16 mb-4 opacity-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                        </svg>
                        <p className="text-xl font-medium">Hello! How can I help you today?</p>
                        <p className="text-sm mt-2 opacity-70">Unrestricted raw Gemini chat session.</p>
                    </div>
                )}

                {chatHistory.map((msg) => (
                    <div key={msg.id} className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'} group animate-fadeIn`}>
                        <div className={`max-w-[90%] relative ${msg.sender === 'user' ? 'bg-accent/10 border border-accent/20 p-4 rounded-2xl rounded-tr-none' : 'w-full'}`}>
                            <div className="flex justify-between items-center mb-1 font-bold uppercase tracking-wider text-[10px]">
                                <span className="opacity-50">{msg.sender === 'user' ? 'You' : 'Gemini'}</span>
                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    {msg.sender === 'bot' ? (
                                        <>
                                            <button 
                                                onClick={() => handleRegenerate(msg.id)}
                                                className="p-1.5 rounded-lg text-gray-500 hover:text-accent transition-all"
                                                title="Regenerate"
                                            >
                                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                                            </button>
                                            <button 
                                                onClick={() => handleCopy(msg.text, msg.id)}
                                                className={`p-1.5 rounded-lg transition-all ${copyId === msg.id ? 'text-green-500' : 'text-gray-500 hover:text-white'}`}
                                                title="Copy response"
                                            >
                                                {copyId === msg.id ? (
                                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                                                ) : (
                                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                                                )}
                                            </button>
                                            <button 
                                                onClick={() => handleDeleteMessage(msg.id)}
                                                className="p-1.5 rounded-lg text-gray-500 hover:text-red-500 transition-all"
                                                title="Delete Message"
                                            >
                                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <button 
                                                onClick={() => handleEditUserMsg(msg)}
                                                className="p-1.5 rounded-lg text-gray-500 hover:text-accent transition-all"
                                                title="Edit Message"
                                            >
                                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.5L15.232 5.232z" /></svg>
                                            </button>
                                            <button 
                                                onClick={() => handleDeleteMessage(msg.id)}
                                                className="p-1.5 rounded-lg text-gray-500 hover:text-red-500 transition-all"
                                                title="Delete Message"
                                            >
                                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                            {editingMsgId === msg.id ? (
                                <div className="space-y-2">
                                    <textarea 
                                        value={editValue} 
                                        onChange={e => setEditValue(e.target.value)}
                                        className="w-full bg-black/40 p-2 rounded-lg border border-accent/30 text-white text-sm outline-none resize-none"
                                        rows={3}
                                        autoFocus
                                    />
                                    <div className="flex justify-end gap-2">
                                        <button onClick={() => setEditingMsgId(null)} className="text-[10px] uppercase font-bold text-gray-400 hover:text-white">Cancel</button>
                                        <button onClick={handleSaveEdit} className="text-[10px] uppercase font-bold text-accent hover:text-white">Save & Regenerate</button>
                                    </div>
                                </div>
                            ) : (
                                <div className={`${msg.sender === 'bot' ? 'text-gray-200' : 'text-white'}`}>
                                    <RawMarkdownRenderer text={msg.text} />
                                </div>
                            )}
                        </div>
                    </div>
                ))}

                {isTyping && (
                    <div className="flex flex-col items-start w-full animate-pulse">
                        <div className="text-[10px] opacity-50 mb-2 font-bold uppercase tracking-wider">Gemini is thinking...</div>
                        <div className="space-y-2 w-full">
                            <div className="h-4 bg-white/5 rounded-full w-3/4"></div>
                            <div className="h-4 bg-white/5 rounded-full w-full"></div>
                            <div className="h-4 bg-white/5 rounded-full w-1/2"></div>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </main>

            <footer className="absolute bottom-20 left-0 right-0 p-4 bg-gradient-to-t from-dark-bg via-dark-bg/95 to-transparent pb-6">
                <form onSubmit={handleSend} className="relative max-w-2xl mx-auto flex items-center gap-3">
                    <textarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSend();
                            }
                        }}
                        placeholder="Message Gemini..."
                        className="w-full bg-white/10 dark:bg-black/40 p-4 pr-14 rounded-2xl border border-white/10 focus:outline-none focus:ring-2 focus:ring-accent transition-all duration-300 shadow-2xl resize-none min-h-[56px] max-h-40"
                        rows={1}
                        disabled={isTyping}
                    />
                    <button 
                        type="submit" 
                        disabled={!input.trim() || isTyping}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-3 bg-accent text-white rounded-xl shadow-lg hover:scale-105 active:scale-95 transition-all disabled:opacity-30 disabled:grayscale"
                    >
                        <svg className="w-5 h-5 transform rotate-90" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
                    </button>
                </form>
            </footer>

            {/* HISTORY MODAL */}
            {isHistoryOpen && (
                <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4 animate-fadeIn" onClick={() => setIsHistoryOpen(false)}>
                    <div className="bg-dark-bg w-full max-w-sm rounded-3xl p-6 border border-white/10 shadow-2xl flex flex-col max-h-[80vh]" onClick={e => e.stopPropagation()}>
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-xl font-bold">Chat History</h3>
                            <button onClick={() => setIsHistoryOpen(false)} className="p-2 rounded-full hover:bg-white/5 transition-colors">
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                        </div>

                        {/* Search Bar */}
                        <div className="relative mb-4">
                            <input 
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search sessions..."
                                className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:ring-1 focus:ring-accent transition-all"
                            />
                            <svg className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                        </div>

                        <div className="flex gap-2 mb-4">
                            <button onClick={handleNewChat} className="flex-1 bg-accent/20 border border-accent/30 text-accent font-bold py-2.5 rounded-xl hover:bg-accent/30 transition-colors flex items-center justify-center gap-2 text-sm">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                                New Chat
                            </button>
                            <button onClick={handleClearAllHistory} className="bg-red-500/10 border border-red-500/20 text-red-400 font-bold px-3 py-2.5 rounded-xl hover:bg-red-500/20 transition-colors" title="Clear All History">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto space-y-2 pr-1 no-scrollbar">
                            {filteredSessions.length > 0 ? (
                                filteredSessions.map(s => (
                                    <div 
                                        key={s.id} 
                                        onClick={() => { onSetActiveSessionId(s.id); setIsHistoryOpen(false); }}
                                        className={`p-4 rounded-2xl border transition-all cursor-pointer flex justify-between items-center group ${s.id === activeSessionId ? 'bg-accent/10 border-accent/50' : 'bg-white/5 border-white/5 hover:bg-white/10'}`}
                                    >
                                        <div className="flex-1 min-w-0 mr-3">
                                            <p className={`font-medium text-sm truncate ${s.id === activeSessionId ? 'text-accent' : 'text-white'}`}>{s.title}</p>
                                            <p className="text-[10px] text-gray-500 mt-0.5">{new Date(s.lastTimestamp).toLocaleDateString()} at {new Date(s.lastTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                        </div>
                                        <button onClick={(e) => handleDeleteSession(e, s.id)} className="p-2 text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                        </button>
                                    </div>
                                ))
                            ) : (
                                <div className="flex flex-col items-center justify-center py-10 text-center text-gray-500">
                                    <svg className="w-10 h-10 mb-2 opacity-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                                    </svg>
                                    <p className="text-sm italic">{searchQuery ? "No matching sessions found." : "No history found."}</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default GeminiChatView;
