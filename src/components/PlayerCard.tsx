import React, { useEffect } from 'react';
import { Crown, BadgeCheck, X, ChevronLeft, ChevronRight, Swords } from 'lucide-react';

export interface CardPlayer {
  uid: string;
  name: string;
  avatarUrl?: string;
  isVip: boolean;
  isCurrentUser?: boolean;
  matches: number;
  wins: number;
  top3: number;
  bestKills: number;
  /** position in the overall (all-time) board, 0 = not ranked */
  overallRank: number;
}

/* ------------------------------ shared helpers ------------------------------ */
export const XP_PER_LEVEL = 10;
export const xpFor = (matches: number, wins: number) => matches + wins * 2;
export const levelInfo = (xp: number) => ({ level: 1 + Math.floor(xp / XP_PER_LEVEL), into: xp % XP_PER_LEVEL, need: XP_PER_LEVEL });

export interface Tier { name: string; from: string; to: string; ring: string }
export const tierForLevel = (lv: number): Tier =>
  lv >= 35 ? { name: 'Diamond', from: '#67e8f9', to: '#0ea5e9', ring: '#22d3ee' }
  : lv >= 20 ? { name: 'Platinum', from: '#e2e8f0', to: '#64748b', ring: '#cbd5e1' }
  : lv >= 10 ? { name: 'Gold', from: '#fde047', to: '#d97706', ring: '#facc15' }
  : lv >= 5 ? { name: 'Silver', from: '#f1f5f9', to: '#94a3b8', ring: '#cbd5e1' }
  : { name: 'Bronze', from: '#b45309', to: '#78350f', ring: '#c2762b' };

/** Short public id like CE-EKRVNN, always the same for the same player. */
export const publicUid = (uid: string): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let h = 2166136261;
  let out = '';
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < uid.length; j++) h = Math.imul(h ^ (uid.charCodeAt(j) + i * 31), 16777619) >>> 0;
    out += chars[h % chars.length];
  }
  return `CE-${out}`;
};

const EMOJIS = ['👦', '🧑‍🦰', '👧', '🧔', '👩', '🧑', '👨‍🦱', '👩‍🦰'];
export const emojiFor = (uid: string) => EMOJIS[Array.from(uid).reduce((h, c) => h + c.charCodeAt(0), 0) % EMOJIS.length];

export const TierBadge: React.FC<{ tier: Tier; size?: number }> = ({ tier, size = 22 }) => (
  <svg width={size} height={size * 1.1} viewBox="0 0 24 26" aria-hidden className="shrink-0">
    <defs><linearGradient id={`tb-${tier.name}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={tier.from} /><stop offset="1" stopColor={tier.to} /></linearGradient></defs>
    <path d="M12 1l9.5 4v8c0 5.5-4.2 9.6-9.5 12-5.3-2.4-9.5-6.5-9.5-12V5z" fill={`url(#tb-${tier.name})`} stroke="rgba(0,0,0,.45)" strokeWidth="1" />
    <path d="M12 6.5l1.9 3.9 4.3.6-3.1 3 .8 4.2L12 16l-3.9 2.2.8-4.2-3.1-3 4.3-.6z" fill="rgba(255,255,255,.85)" />
  </svg>
);

export const AvatarFace: React.FC<{ p: { uid: string; avatarUrl?: string }; className?: string; text?: string }> = ({ p, className = '', text = 'text-3xl' }) =>
  p.avatarUrl ? <img src={p.avatarUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className={`w-full h-full object-cover ${className}`} /> : <span className={`${text} leading-none`}>{emojiFor(p.uid)}</span>;

/* ------------------------------ the card ------------------------------ */
const cut = (n = 12) => ({ clipPath: `polygon(${n}px 0, calc(100% - ${n}px) 0, 100% ${n}px, 100% calc(100% - ${n}px), calc(100% - ${n}px) 100%, ${n}px 100%, 0 calc(100% - ${n}px), 0 ${n}px)` });
const slant = { clipPath: 'polygon(0 0, 100% 0, 96% 100%, 4% 100%)' } as const;

const Stat: React.FC<{ v: number; l: string }> = ({ v, l }) => (
  <div className="relative p-px" style={{ ...cut(12), background: 'linear-gradient(180deg,#b45309,#7c3a05)' }}>
    <div className="py-3 text-center bg-[#1a0f05]" style={cut(11)}>
      <div className="font-cyber font-bold text-3xl text-amber-400 leading-none drop-shadow-[0_0_10px_rgba(251,146,60,.5)]">{v}</div>
      <div className="mt-1.5 text-[10px] font-bold tracking-[0.2em] text-amber-300/90">{l}</div>
    </div>
  </div>
);

export const PlayerCard: React.FC<{
  player: CardPlayer;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onChallenge: () => void;
}> = ({ player: p, onClose, onPrev, onNext, onChallenge }) => {
  const xp = xpFor(p.matches, p.wins);
  const { level, into, need } = levelInfo(xp);
  const tier = tierForLevel(level);
  const pct = Math.min(100, (into / need) * 100);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowLeft') onPrev?.(); if (e.key === 'ArrowRight') onNext?.(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, onPrev, onNext]);

  const badge = 'inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-bold text-amber-100 bg-black/55 border-b border-amber-500/60';

  return (
    <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center px-3 py-4 gap-3 overflow-y-auto" onClick={onClose}>
      <div className="relative w-full max-w-sm shrink-0" onClick={(e) => e.stopPropagation()}>
        {onPrev && <button onClick={onPrev} aria-label="Previous player" className="absolute -left-2 top-[43%] z-10 w-10 h-10 rounded-full border-2 border-orange-500 bg-[#1a0f05]/90 text-orange-400 flex items-center justify-center active:scale-90"><ChevronLeft className="w-5 h-5" /></button>}
        {onNext && <button onClick={onNext} aria-label="Next player" className="absolute -right-2 top-[43%] z-10 w-10 h-10 rounded-full border-2 border-orange-500 bg-[#1a0f05]/90 text-orange-400 flex items-center justify-center active:scale-90"><ChevronRight className="w-5 h-5" /></button>}

        {/* outer frame */}
        <div className="p-[2px] shadow-[0_0_40px_rgba(249,115,22,.35)]" style={{ ...cut(26), background: 'linear-gradient(180deg,#fb923c,#c2410c)' }}>
          <div className="relative px-4 pt-4 pb-5 overflow-hidden" style={{ ...cut(25), background: 'repeating-linear-gradient(135deg,rgba(251,146,60,.05) 0 2px,transparent 2px 10px), linear-gradient(180deg,#2a1707,#150b03)' }}>
            <div className="text-center text-[11px] font-bold tracking-[0.45em] text-amber-400 pr-8">▸ PLAYER PROFILE CARD ◂</div>
            <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 w-9 h-9 border border-orange-500/80 bg-black/30 text-amber-300 flex items-center justify-center active:scale-90"><X className="w-5 h-5" /></button>

            {/* hexagon avatar */}
            <div className="mt-4 flex justify-center">
              <div className="w-[96px] h-[108px] p-[3px] drop-shadow-[0_0_14px_rgba(251,146,60,.6)]" style={{ clipPath: 'polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)', background: '#fb923c' }}>
                <div className="w-full h-full flex items-center justify-center overflow-hidden bg-[#1a0f05]" style={{ clipPath: 'polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)' }}>
                  <AvatarFace p={p} text="text-5xl" />
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-center gap-2 px-2">
              <h2 className="font-cyber font-bold text-2xl tracking-wide uppercase text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,.55)] truncate max-w-[210px]">{p.name}</h2>
              {p.isVip && <Crown className="w-6 h-6 text-yellow-300 fill-yellow-400 shrink-0" />}
              {p.isVip && <BadgeCheck className="w-6 h-6 text-white fill-sky-500 shrink-0" />}
            </div>
            <div className="mt-1 text-center text-[13px] font-bold tracking-[0.18em] text-amber-500">UID: {publicUid(p.uid)}</div>
            <div className="mt-3 h-px bg-gradient-to-r from-transparent via-amber-500 to-transparent" />

            <div className="mt-4 grid grid-cols-2 gap-3">
              <Stat v={p.matches} l="TOTAL MATCHES" />
              <Stat v={p.wins} l="WINS" />
              <Stat v={p.top3} l="TOP 3" />
              <Stat v={p.bestKills} l="BEST KILLS" />
            </div>

            <div className="mt-3 p-px" style={{ ...cut(12), background: 'linear-gradient(180deg,#b45309,#7c3a05)' }}>
              <div className="px-3.5 py-3 bg-[#1a0f05]" style={cut(11)}>
                <div className="flex items-center justify-between">
                  <span className="font-cyber font-bold text-lg text-amber-300">⭐ Lv.{level}</span>
                  <span className="text-xs text-amber-200/80">{into}/{need} XP to Lv.{level + 1}</span>
                </div>
                <div className="mt-2 h-3 bg-black/70 overflow-hidden" style={{ clipPath: 'polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%)' }}>
                  <div className="h-full bg-gradient-to-r from-orange-500 to-yellow-300 transition-all duration-500" style={{ width: `${pct}%` }} />
                </div>
              </div>
            </div>

            <div className="mt-4 text-center text-[11px] font-bold tracking-[0.5em] text-amber-400">▸ BADGES ◂</div>
            <div className="mt-2.5 flex flex-wrap justify-center gap-2.5">
              <span className={badge} style={slant}><TierBadge tier={tier} size={18} />{tier.name}</span>
              {p.isVip && <span className={badge} style={slant}>👑 VIP</span>}
              {p.overallRank > 0 && p.overallRank <= 10 && <span className={badge} style={slant}>🎖️ TOP 10 #{p.overallRank}</span>}
            </div>

            <div className="mt-4 h-px bg-gradient-to-r from-transparent via-amber-500 to-transparent" />
            <div className="mt-3 text-center text-[11px] font-bold tracking-[0.4em] text-amber-400">⚡ SAHENSHA E-SPORT ⚡</div>
          </div>
        </div>
      </div>

      {!p.isCurrentUser && (
        <button onClick={(e) => { e.stopPropagation(); onChallenge(); }} style={slant} className="w-full max-w-sm shrink-0 py-4 font-black tracking-widest text-white text-base bg-gradient-to-r from-pink-600 via-red-500 to-orange-500 active:scale-[.98] transition-transform flex items-center justify-center gap-2">
          <Swords className="w-5 h-5" /> EGO BATTLE CHALLENGE
        </button>
      )}
    </div>
  );
};
