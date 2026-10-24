import React from 'react';
import { Bot } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const AiHelpFab: React.FC = () => {
  const { navigateTo, currentScreen } = useApp();

  // Don't show on login/register/loading/ai_help itself
  if (['login', 'register', 'loading', 'ai_help'].includes(currentScreen)) {
    return null;
  }

  return (
    <aside aria-label="Quick Support" className="fixed bottom-20 right-4 z-40 flex flex-col items-center select-none">
      <button
        onClick={() => navigateTo('ai_help')}
        aria-label="Open AI Help Chat"
        className="w-13 h-13 rounded-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 flex items-center justify-center shadow-[0_0_20px_rgba(16,229,165,0.7)] transition-all transform hover:scale-105 active:scale-90"
      >
        <Bot className="w-7 h-7 stroke-[2.2]" />
      </button>
      <span className="text-[11px] font-bold text-slate-200 mt-1 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] tracking-wide">
        AI Help
      </span>
    </aside>
  );
};
