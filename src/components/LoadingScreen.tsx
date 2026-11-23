import React, { useEffect } from 'react';
import { sound } from '../utils/sound';

let introPlayed = false;
import { CrestLogo } from './CrestLogo';

/** Full-screen loader: the real Sahensha crest inside a glowing rotating ring, brand name and an indeterminate progress bar. */
export const LoadingScreen: React.FC = () => {
  useEffect(() => {
    if (introPlayed) return;
    introPlayed = true;
    sound.playIntro(); // short royal intro, only on app open
  }, []);
  return (
    <div className="fixed inset-0 bg-[#030605] z-50 flex flex-col items-center justify-center select-none overflow-hidden">
      {/* ambient background glow */}
      <div className="absolute w-[420px] h-[420px] rounded-full bg-emerald-500/10 blur-3xl animate-pulse" />
      <div className="absolute -bottom-32 -right-24 w-80 h-80 rounded-full bg-cyan-500/10 blur-3xl" />

      {/* crest + rotating ring */}
      <div className="relative w-40 h-40 flex items-center justify-center">
        <div
          className="absolute inset-0 rounded-full animate-spin"
          style={{
            animationDuration: '2.4s',
            background: 'conic-gradient(from 0deg, rgba(16,229,165,0) 0deg, rgba(16,229,165,0.0) 200deg, #10e5a5 320deg, #22d3ee 360deg)',
            WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
          }}
        />
        <div className="absolute inset-3 rounded-full border border-emerald-500/20" />
        <div className="animate-loader-float">
          <CrestLogo size="xl" />
        </div>
      </div>

      {/* brand */}
      <h1 className="mt-8 font-heading font-black text-2xl tracking-[0.35em] text-emerald-300 drop-shadow-[0_0_14px_rgba(16,229,165,0.55)] uppercase">
        Sahensha
      </h1>
      <p className="mt-1 text-[11px] font-semibold tracking-[0.5em] text-slate-400 uppercase">e-Sport</p>

      {/* progress bar */}
      <div className="mt-8 w-44 h-1 rounded-full bg-slate-800 overflow-hidden">
        <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 animate-loader-bar" />
      </div>
      <p className="mt-3 text-[10px] font-cyber font-bold tracking-[0.35em] text-slate-500 uppercase">Loading</p>
    </div>
  );
};
