import React from 'react';
import { ArrowLeft, Megaphone, MessagesSquare } from 'lucide-react';
import { CrestLogo } from './CrestLogo';
import { useApp } from '../context/AppContext';
import { useChat } from '../context/ChatContext';

interface TopBarProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  onOpenAnnouncements?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  showBack,
  onBack,
  onOpenAnnouncements,
}) => {
  const { currentScreen, goBack, navigateTo } = useApp();
  const { badge } = useChat();

  const handleBack = () => {
    if (onBack) onBack();
    else goBack();
  };

  const isHome = currentScreen === 'home';

  return (
    <header className="relative w-full bg-[#07100d] border-b border-emerald-950/60 px-4 py-2.5 flex items-center justify-between select-none z-30">
      {/* Left: Back Arrow or Crest Logo */}
      <div className="flex items-center gap-2 min-w-0">
        {showBack && (
          <button
            onClick={handleBack}
            className="p-1 -ml-1 text-slate-300 hover:text-emerald-400 active:scale-95 transition-all"
            aria-label="Go Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}

        {/* Crest Logo */}
        <CrestLogo
          size="sm"
          onClick={() => (!isHome ? navigateTo('home') : null)}
          className="shrink-0"
        />

        {/* Title or Welcome Ticker */}
        {title ? (
          <div className="flex flex-col ml-1 min-w-0 truncate">
            <span className="font-heading font-bold text-base tracking-wider text-slate-100 uppercase truncate">
              {title}
            </span>
          </div>
        ) : isHome ? (
          <div className="flex flex-col ml-1 overflow-hidden max-w-[190px] sm:max-w-[240px]">
            <span className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold leading-tight">
              WELCOME TO
            </span>
            <div className="relative overflow-hidden w-full whitespace-nowrap">
              <span className="font-heading font-bold text-sm tracking-widest text-emerald-400 uppercase drop-shadow-[0_0_8px_rgba(52,211,153,0.6)]">
                SAHENSHA ESPORTS
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col ml-1">
            <span className="font-heading font-bold text-base tracking-wider text-slate-100 uppercase">
              SAHENSHA
            </span>
          </div>
        )}
      </div>

      {/* Right Action Icons: Megaphone & Live Chat */}
      <div className="flex items-center gap-3 shrink-0">
        {/* Megaphone / Announcements */}
        <button
          onClick={onOpenAnnouncements}
          aria-label="Announcements"
          className="p-1.5 text-slate-200 hover:text-emerald-400 hover:bg-emerald-950/40 rounded-full transition-colors active:scale-90"
        >
          <Megaphone className="w-5 h-5 -rotate-12" />
        </button>

        {/* Live Chat (replaces the old notification bell) */}
        <button
          onClick={() => navigateTo('live_chat')}
          aria-label={badge > 0 ? `Live chat (${badge} new)` : 'Live chat'}
          className="relative p-1.5 text-slate-200 hover:text-emerald-400 hover:bg-emerald-950/40 rounded-full transition-colors active:scale-90"
        >
          <MessagesSquare className="w-5 h-5" />
          {badge > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 bg-red-600 text-white rounded-full text-[10px] font-bold flex items-center justify-center border-2 border-[#07100d] shadow-[0_0_8px_rgba(220,38,38,0.8)]">
              {badge}
            </span>
          ) : (
            <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-emerald-400 border border-[#07100d] animate-pulse" />
          )}
        </button>
      </div>
    </header>
  );
};
