import React, { useEffect, useState } from 'react';
import { Trophy, Gift, Home, Wallet, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BottomTab } from '../types';

export const BottomNav: React.FC = () => {
  const { activeTab, setActiveTab } = useApp();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Hide the fixed nav while the on-screen keyboard is open, otherwise it floats
  // in the middle of the screen with a blank box below it (Android 15/16 WebView).
  // Three signals are used so it works with any wrapper: field focus, the
  // visualViewport shrinking, and the Capacitor Keyboard plugin events (if present).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const root = document.documentElement;
    const apply = (open: boolean) => {
      root.classList.toggle('kb-open', open);
      setKeyboardOpen(open);
    };
    const isField = (el: EventTarget | null) =>
      el instanceof HTMLElement &&
      (el.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select') ||
        el.isContentEditable);
    const onIn = (e: FocusEvent) => {
      if (isField(e.target)) {
        clearTimeout(timer);
        apply(true);
      }
    };
    const onOut = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!isField(document.activeElement)) apply(false);
      }, 150);
    };
    const vv = window.visualViewport;
    const baseH = { v: window.innerHeight };
    const onVv = () => {
      if (!vv) return;
      if (vv.height > baseH.v) baseH.v = vv.height;
      const shrunk = baseH.v - vv.height > 140;
      if (shrunk) {
        clearTimeout(timer);
        apply(true);
      } else if (!isField(document.activeElement)) {
        apply(false);
      }
    };
    const onShow = () => { clearTimeout(timer); apply(true); };
    const onHide = () => { clearTimeout(timer); apply(false); };
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    vv?.addEventListener('resize', onVv);
    window.addEventListener('keyboardWillShow', onShow);
    window.addEventListener('keyboardDidShow', onShow);
    window.addEventListener('keyboardWillHide', onHide);
    window.addEventListener('keyboardDidHide', onHide);
    return () => {
      clearTimeout(timer);
      root.classList.remove('kb-open');
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
      vv?.removeEventListener('resize', onVv);
      window.removeEventListener('keyboardWillShow', onShow);
      window.removeEventListener('keyboardDidShow', onShow);
      window.removeEventListener('keyboardWillHide', onHide);
      window.removeEventListener('keyboardDidHide', onHide);
    };
  }, []);

  if (keyboardOpen) return null;

  const tabs: { key: BottomTab; label: string; icon: React.ReactNode }[] = [
    { key: 'rank', label: 'Rank', icon: <Trophy className="w-5 h-5" /> },
    { key: 'earn', label: 'Earn', icon: <Gift className="w-5 h-5" /> },
    { key: 'home', label: 'Home', icon: <Home className="w-6 h-6" /> },
    { key: 'wallet', label: 'Wallet', icon: <Wallet className="w-5 h-5" /> },
    { key: 'profile', label: 'Profile', icon: <User className="w-5 h-5" /> },
  ];

  return (
    <nav
      aria-label="Main Navigation"
      className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-[#07110e]/95 backdrop-blur-md border-t border-emerald-950/60 px-2 py-1.5 z-40 select-none shadow-[0_-8px_20px_rgba(0,0,0,0.7)]"
    >
      <div className="flex items-center justify-around relative">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          const isHomeCenter = tab.key === 'home';

          if (isHomeCenter) {
            return (
              <div key={tab.key} className="relative -top-5 flex flex-col items-center">
                <button
                  onClick={() => setActiveTab('home')}
                  aria-label="Home"
                  className={`w-14 h-14 rounded-full flex items-center justify-center text-slate-900 transition-transform active:scale-90 ${
                    isActive
                      ? 'bg-gradient-to-tr from-[#00d084] via-[#00f2fe] to-[#38ef7d] shadow-[0_0_24px_rgba(0,242,254,0.75)] ring-4 ring-[#07110e]'
                      : 'bg-gradient-to-tr from-emerald-500 to-teal-400 shadow-[0_0_15px_rgba(16,185,129,0.5)] ring-4 ring-[#07110e]'
                  }`}
                >
                  <Home className="w-7 h-7 text-white fill-white" />
                </button>
              </div>
            );
          }

          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              aria-label={tab.label}
              className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all duration-150 active:scale-95 ${
                isActive
                  ? 'text-emerald-400 font-semibold drop-shadow-[0_0_8px_rgba(52,211,153,0.5)]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="relative">
                {tab.icon}
                {isActive && (
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 bg-emerald-400 rounded-full"></div>
                )}
              </div>
              <span className="text-[11px] mt-1 font-medium tracking-wide">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
