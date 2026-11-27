import React from 'react';
import { Swords } from 'lucide-react';
import { useApp } from '../context/AppContext';

/** Round floating button (bottom right). It used to open AI Help – it now opens Challenge Mode. */
export const AiHelpFab: React.FC = () => {
  const { navigateTo, currentScreen } = useApp();

  // not on login / loading / the challenge screens themselves / admin panels / match page (it has its own Join bar)
  if (['login', 'register', 'loading', 'challenge_mode', 'challenge_detail', 'challenge_admin', 'admin_panel', 'match_detail', 'ai_help', 'vip', 'bonus', 'live_chat', 'notifications'].includes(currentScreen)) {
    return null;
  }

  return (
    <aside aria-label="Challenge Mode" data-kb-hide className="fixed bottom-20 right-4 z-40 flex flex-col items-center select-none">
      <button
        onClick={() => navigateTo('challenge_mode')}
        aria-label="Open Challenge Mode"
        className="relative w-14 h-14 rounded-full bg-gradient-to-br from-orange-400 to-red-500 text-white flex items-center justify-center shadow-[0_0_22px_rgba(249,115,22,0.7)] border-2 border-orange-200/60 transition-all transform hover:scale-105 active:scale-90"
      >
        <span className="absolute inset-0 rounded-full border-2 border-orange-300/50 animate-ping" />
        <Swords className="w-7 h-7 stroke-[2.2] relative" />
      </button>
      <span className="text-[11px] font-bold text-slate-100 mt-1 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] tracking-wide">Challenge</span>
    </aside>
  );
};
