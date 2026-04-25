import React, { useState, useRef, useMemo } from 'react';
import type { BotProfile, ChatMessage } from '../types';

interface FullScreenBotCardProps {
    bot: BotProfile;
    chatHistory: ChatMessage[];
    onSelectBot: (id: string) => void;
    onEditBot: (id: string) => void;
    onDeleteBot: (id: string) => void;
    onCloneBot: (id: string) => void;
}

const ContextMenu: React.FC<{ onEdit: () => void; onClone: () => void; onDelete: () => void; onClose: () => void; }> = ({ onEdit, onClone, onDelete, onClose }) => {
    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center animate-fadeIn" onClick={onClose}>
            <div className="bg-gray-800 rounded-lg shadow-xl w-48 overflow-hidden" onClick={e => e.stopPropagation()}>
                <button onClick={onEdit} className="w-full text-left px-4 py-3 text-sm text-white hover:bg-accent transition-colors">Edit</button>
                <button onClick={onClone} className="w-full text-left px-4 py-3 text-sm text-white hover:bg-accent transition-colors border-t border-white/5">Clone</button>
                <button onClick={onDelete} className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-red-500 hover:text-white transition-colors border-t border-white/5">Delete</button>
            </div>
        </div>
    );
};


const FullScreenBotCard: React.FC<FullScreenBotCardProps> = ({ bot, chatHistory, onSelectBot, onEditBot, onDeleteBot, onCloneBot }) => {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    // FIX: Explicitly initialize useRef with `undefined` to prevent issues where the hook is called with no arguments.
    const longPressTimer = useRef<number | undefined>(undefined);

    const handlePointerDown = () => {
        longPressTimer.current = window.setTimeout(() => {
            setIsMenuOpen(true);
        }, 500); // 500ms for long press
    };

    const handlePointerUp = () => {
        if (longPressTimer.current) {
            clearTimeout(longPressTimer.current);
        }
    };
    
    const handleClick = () => {
        if (!isMenuOpen) {
            onSelectBot(bot.id);
        }
    };
    
    const lastUserMessage = useMemo(() => 
        [...(chatHistory || [])].reverse().find(m => m.sender === 'user'), 
    [chatHistory]);
    
    const lastBotMessage = useMemo(() => 
        [...(chatHistory || [])].reverse().find(m => m.sender === 'bot'), 
    [chatHistory]);

    return (
        <div 
            className="w-screen h-screen flex-shrink-0 snap-center relative select-none"
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp} // Cancel long press if pointer leaves
            onClick={handleClick}
        >
            {isMenuOpen && (
                <ContextMenu 
                    onEdit={() => { onEditBot(bot.id); setIsMenuOpen(false); }}
                    onClone={() => { onCloneBot(bot.id); setIsMenuOpen(false); }}
                    onDelete={() => { onDeleteBot(bot.id); setIsMenuOpen(false); }}
                    onClose={() => setIsMenuOpen(false)}
                />
            )}
            
            <img 
                src={bot.thumbnailPhoto || bot.chatBackground || bot.photo} 
                alt={bot.name} 
                className="absolute inset-0 w-full h-full object-cover" 
                loading="lazy"
                draggable="false"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent"></div>
            
            <div className="absolute bottom-24 left-4 right-4 text-white p-4" style={{ textShadow: '0 2px 4px rgba(0,0,0,0.5)' }}>
                <h2 className="text-3xl font-bold">{bot.name}</h2>
                <p className="text-sm italic opacity-80 mt-1 line-clamp-2">{bot.description}</p>
                
                {(lastUserMessage || lastBotMessage) && (
                    <div className="mt-4 space-y-2 bg-white/10 p-3 rounded-lg backdrop-blur-sm text-xs max-h-24 overflow-hidden">
                        {lastUserMessage && <p className="truncate"><span className="font-bold opacity-70">You:</span> "{lastUserMessage.text}"</p>}
                        {lastBotMessage && <p className="truncate"><span className="font-bold opacity-70">{bot.name}:</span> "{lastBotMessage.text}"</p>}
                    </div>
                )}
            </div>
            
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce opacity-50 pointer-events-none">
                <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 15l7-7 7 7" />
                </svg>
            </div>
        </div>
    );
};

export default FullScreenBotCard;