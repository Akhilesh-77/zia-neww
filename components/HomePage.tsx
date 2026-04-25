
import React from 'react';
import type { BotProfile, ChatMessage } from '../types';
import FullScreenBotCard from './FullScreenBotCard';

interface HomePageProps {
  bots: BotProfile[];
  botUsage: Record<string, number>;
  chatHistories: Record<string, ChatMessage[]>;
  onSelectBot: (id: string) => void;
  onEditBot: (id: string) => void;
  onDeleteBot: (id: string) => void;
  onCloneBot: (id: string) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  onOpenSettings: () => void;
}

const HomePage: React.FC<HomePageProps> = ({ bots, chatHistories, onSelectBot, onEditBot, onDeleteBot, onCloneBot, theme, toggleTheme, onOpenSettings }) => {

  const sortedBots = [...bots].sort((a, b) => {
    try {
        const historyA = chatHistories[a.id];
        const historyB = chatHistories[b.id];
        const lastTimeA = (historyA && historyA.length > 0) ? historyA[historyA.length - 1].timestamp : 0;
        const lastTimeB = (historyB && historyB.length > 0) ? historyB[historyB.length - 1].timestamp : 0;
        return lastTimeB - lastTimeA;
    } catch (e) {
        console.warn("Error sorting bots", e);
        return 0;
    }
  });

  return (
    <div className="h-full w-full relative bg-dark-bg text-dark-text">
      <header 
        className="absolute top-0 left-0 right-0 z-10 flex items-center p-4 bg-gradient-to-b from-black/50 to-transparent text-white justify-between" 
        style={{ textShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
      >
        <div className="flex items-center gap-2">
          <button onClick={onOpenSettings} className="p-2 rounded-full hover:bg-white/10 transition-colors">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
          <img src="https://i.postimg.cc/qRB2Gnw2/Gemini-Generated-Image-vfkohrvfkohrvfko-1.png" alt="Zia.ai Logo" className="h-8 w-8"/>
          <h1 className="text-3xl font-bold">Zia.ai</h1>
        </div>
        <div className="flex items-center gap-2">
            <button onClick={toggleTheme} className="p-2 rounded-full hover:bg-white/10 transition-colors">
              {theme === 'dark' ? (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg>
              )}
            </button>
        </div>
      </header>
      
      <main className="h-full w-full overflow-y-auto snap-y snap-mandatory no-scrollbar">
        {sortedBots.length > 0 ? (
            sortedBots.map(bot => (
                <FullScreenBotCard
                    key={bot.id}
                    bot={bot}
                    chatHistory={chatHistories[bot.id] || []}
                    onSelectBot={onSelectBot}
                    onEditBot={onEditBot}
                    onDeleteBot={onDeleteBot}
                    onCloneBot={onCloneBot}
                />
            ))
        ) : (
             <div className="w-screen h-screen flex-shrink-0 snap-center relative flex flex-col items-center justify-center text-center text-gray-400 p-8">
                <p className="text-lg">No Humans to discover yet.</p>
                <p>Create a Human and chat with it to see it here!</p>
             </div>
        )}
      </main>
    </div>
  );
};

export default HomePage;
