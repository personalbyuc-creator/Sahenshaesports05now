import React, { useEffect, useState } from 'react';
import { X, ChevronLeft, ChevronRight, Swords, Download } from 'lucide-react';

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
  /** total prize money won (shown as ₹ on the card) */
  earned?: number;
  /** position in the last-7-days earning board, 0 = not ranked */
  weeklyRank?: number;
  /** only known for the logged-in player (other players' codes are private) */
  inviteCode?: string;
  /** bonus XP from Grand League stages */
  bonusXp?: number;
  /** Sahensha Grand League: total cups won, current back-to-back streak, date of the last win */
  glCups?: number;
  glStreak?: number;
  glLastWin?: string;
}

/** Short UID shown on the card, e.g. SE-7397 (always same for the same player). */
export const cardUid = (uid: string): string => {
  let h = 0;
  for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) >>> 0;
  return `SE-${1000 + (h % 9000)}`;
};

/** Line under the name: #1 WEEKLY EARNER • TOP #3 PLAYER … */
export const cardTitle = (p: CardPlayer, tierName: string): string => {
  const t: string[] = [];
  if (p.weeklyRank && p.weeklyRank <= 3) t.push(`#${p.weeklyRank} WEEKLY EARNER`);
  if (p.overallRank > 0 && p.overallRank <= 10) t.push(`TOP #${p.overallRank} PLAYER`);
  if (p.isVip) t.push('VIP MEMBER');
  if (!t.length) t.push(`${tierName.toUpperCase()} PLAYER`);
  return t.slice(0, 2).join(' • ');
};

export const CARD_SITE = 'sahenshasports.lovable.app';

/* ------------------------------ shared helpers ------------------------------ */
/** Same rule as the Profile screen: 10 XP per match, +20 per win, 50 XP per level (+ Grand League bonus XP). */
export const XP_PER_LEVEL = 50;
export const xpFor = (matches: number, wins: number, bonus = 0) => matches * 10 + wins * 20 + Math.max(0, bonus);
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

/* ------------------------------ the card (gold design) ------------------------------ */
const GOLD_TEXT = 'bg-gradient-to-b from-[#fff1b8] via-[#f5c542] to-[#b8860b] bg-clip-text text-transparent';
const HEX = 'polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)';

const Crown3: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 120 70" className={className} aria-hidden>
    <defs><linearGradient id="crownG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff1b8" /><stop offset=".5" stopColor="#f5c542" /><stop offset="1" stopColor="#9a6a08" /></linearGradient></defs>
    <path d="M8 60 L2 18 L30 38 L45 6 L60 34 L75 6 L90 38 L118 18 L112 60 Z" fill="url(#crownG)" stroke="#6b4505" strokeWidth="2" strokeLinejoin="round" />
    <rect x="8" y="58" width="104" height="9" rx="3" fill="url(#crownG)" stroke="#6b4505" strokeWidth="2" />
    <circle cx="60" cy="40" r="5" fill="#e11d48" stroke="#6b4505" strokeWidth="1.5" />
    <circle cx="30" cy="48" r="3.5" fill="#38bdf8" stroke="#6b4505" strokeWidth="1" />
    <circle cx="90" cy="48" r="3.5" fill="#38bdf8" stroke="#6b4505" strokeWidth="1" />
  </svg>
);

const Stat: React.FC<{ icon: string; v: number; l: string }> = ({ icon, v, l }) => (
  <div className="rounded-xl p-px" style={{ background: 'linear-gradient(180deg,#f5c542,#7a5206)' }}>
    <div className="rounded-[11px] py-2 px-1 text-center bg-[#15100a]">
      <div className="flex items-center justify-center gap-1">
        <span className="text-sm leading-none">{icon}</span>
        <span className={`font-cyber font-bold text-2xl leading-none ${GOLD_TEXT}`}>{v}</span>
      </div>
      <div className="mt-1 text-[8.5px] font-bold tracking-wide text-amber-300/90">{l}</div>
    </div>
  </div>
);

const Shield: React.FC<{ label: string; c1: string; c2: string; icon: string }> = ({ label, c1, c2, icon }) => (
  <div className="flex flex-col items-center">
    <svg width="58" height="64" viewBox="0 0 58 64" aria-hidden>
      <defs><linearGradient id={`sh-${label}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c1} /><stop offset="1" stopColor={c2} /></linearGradient></defs>
      <path d="M29 2 L54 11 V31 C54 46 43 57 29 62 C15 57 4 46 4 31 V11 Z" fill={`url(#sh-${label})`} stroke="#3b2a08" strokeWidth="2" />
      <text x="29" y="39" textAnchor="middle" fontSize="22">{icon}</text>
    </svg>
    <span className="-mt-1 px-2 py-px text-[9px] font-black tracking-wider text-amber-100 bg-black/70 border border-amber-500/60 rounded-sm">{label}</span>
  </div>
);

export const PlayerCard: React.FC<{
  player: CardPlayer;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onChallenge: () => void;
}> = ({ player: p, onClose, onPrev, onNext, onChallenge }) => {
  const xp = xpFor(p.matches, p.wins, p.bonusXp);
  const { level, into, need } = levelInfo(xp);
  const tier = tierForLevel(level);
  const pct = Math.min(100, (into / need) * 100);
  const earned = Math.round((p.earned || 0) * 100) / 100;
  const title = cardTitle(p, tier.name);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowLeft') onPrev?.(); if (e.key === 'ArrowRight') onNext?.(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, onPrev, onNext]);

  const download = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const blob = await renderCardImage(p, { level, into, need, tierName: tier.name, title, earned });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `sahensha-card-${p.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'player'}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch {
      alert('Card image could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex flex-col items-center px-3 py-4 gap-3 overflow-y-auto" onClick={onClose}>
      <div className="relative w-full max-w-sm shrink-0 mt-9 my-auto" onClick={(e) => e.stopPropagation()}>
        {onPrev && <button onClick={onPrev} aria-label="Previous player" className="absolute -left-2 top-[30%] z-20 w-9 h-9 rounded-full border-2 border-amber-500 bg-black/80 text-amber-300 flex items-center justify-center active:scale-90"><ChevronLeft className="w-5 h-5" /></button>}
        {onNext && <button onClick={onNext} aria-label="Next player" className="absolute -right-2 top-[30%] z-20 w-9 h-9 rounded-full border-2 border-amber-500 bg-black/80 text-amber-300 flex items-center justify-center active:scale-90"><ChevronRight className="w-5 h-5" /></button>}

        <Crown3 className="absolute -top-9 left-1/2 -translate-x-1/2 w-24 z-10 drop-shadow-[0_0_14px_rgba(245,197,66,.7)]" />

        {/* outer gold frame */}
        <div className="rounded-2xl p-[3px] shadow-[0_0_45px_rgba(245,197,66,.35)]" style={{ background: 'linear-gradient(160deg,#fff1b8,#c8921a 35%,#6b4505 60%,#f5c542)' }}>
          <div className="relative rounded-[13px] px-3.5 pt-5 pb-4 overflow-hidden" style={{ background: 'radial-gradient(circle at 50% 0%,#2b200c,#0b0804 70%)' }}>
            <button onClick={onClose} aria-label="Close" className="absolute top-2 right-2 w-8 h-8 text-amber-400 flex items-center justify-center active:scale-90"><X className="w-5 h-5" /></button>
            <div className={`text-center font-cyber font-bold text-[15px] tracking-[0.12em] ${GOLD_TEXT} pr-4`}>SAHENSHA E-SPORTS • PLAYER CARD</div>

            <div className="mt-3 flex justify-center">
              <div className="w-[104px] h-[116px] p-[4px] drop-shadow-[0_0_14px_rgba(245,197,66,.6)]" style={{ clipPath: HEX, background: 'linear-gradient(180deg,#fff1b8,#b8860b)' }}>
                <div className="w-full h-full flex items-center justify-center overflow-hidden bg-[#15100a]" style={{ clipPath: HEX }}>
                  <AvatarFace p={p} text="text-5xl" />
                </div>
              </div>
            </div>

            <h2 className={`mt-2.5 text-center font-cyber font-bold text-[26px] tracking-wide uppercase truncate ${GOLD_TEXT}`}>{p.name}</h2>
            <div className="mt-1 mx-auto max-w-[300px] text-center text-[11px] font-bold tracking-wide text-amber-300 border-y border-amber-500/50 py-1 bg-amber-500/5">🏆 {title}</div>
            <div className="mt-2 mx-auto w-fit px-3 py-0.5 rounded-full border border-amber-500/50 text-[10.5px] font-bold tracking-wider text-amber-200/90">
              UID: {cardUid(p.uid)}{p.inviteCode ? ` • CODE: ${p.inviteCode}` : ''}
            </div>

            <div className="mt-3 grid grid-cols-4 gap-1.5">
              <Stat icon="⚔️" v={p.matches} l="TOTAL MATCHES" />
              <Stat icon="🏆" v={p.wins} l="WINS" />
              <Stat icon="⭐" v={p.top3} l="TOP 3" />
              <Stat icon="🎯" v={p.bestKills} l="BEST KILLS" />
            </div>

            <div className="mt-2.5 rounded-xl p-px" style={{ background: 'linear-gradient(180deg,#f5c542,#7a5206)' }}>
              <div className="rounded-[11px] py-2 text-center bg-[#1a1308]">
                <span className={`font-cyber font-bold text-3xl ${GOLD_TEXT}`}>₹{earned} <span className="text-2xl">TOTAL EARNED</span></span>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between">
              <span className={`font-cyber font-bold text-base ${GOLD_TEXT}`}>⭐ Lv.{level}</span>
              <span className="text-[11px] text-slate-400">{into} / {need} XP to Lv.{level + 1}</span>
            </div>
            <div className="mt-1 h-2.5 rounded-full border border-amber-600/70 bg-black/70 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-orange-600 to-yellow-300 transition-all duration-500" style={{ width: `${pct}%` }} />
            </div>

            <div className="mt-3 rounded-xl border border-amber-600/50 bg-black/40 pt-1 pb-2">
              <div className="text-center text-[10px] font-bold tracking-[0.4em] text-amber-400">BADGES</div>
              <div className="mt-1 flex items-end justify-around px-2">
                {p.isVip && <Shield label="VIP" c1="#f5c542" c2="#8a5a06" icon="🦁" />}
                <Shield label={tier.name.toUpperCase()} c1={tier.from} c2={tier.to} icon="🛡️" />
                {p.overallRank > 0 && p.overallRank <= 10 && <Shield label={`TOP #${p.overallRank}`} c1="#fb923c" c2="#7c2d12" icon="🏆" />}
                {(p.glCups || 0) > 0 && <Shield label={`${p.glCups}x GRAND CUP`} c1="#fff1b8" c2="#b8860b" icon="🏆" />}
              </div>
              {(p.glCups || 0) > 0 && (
                <div className="mt-1.5 px-2 text-center text-[10.5px] font-black text-amber-300">
                  🏆 GRAND LEAGUE CHAMPION{p.glLastWin ? ` • ${p.glLastWin}` : ''}
                  {(p.glStreak || 0) >= 2 && <div className="text-orange-300">{(p.glStreak || 0) >= 4 ? '👑 UNDEFEATED EMPEROR' : (p.glStreak || 0) === 3 ? '🔥 HAT-TRICK CHAMPION' : '🔥 2x STREAK'}</div>}
                </div>
              )}
            </div>

            {!p.isCurrentUser && (
              <button onClick={(e) => { e.stopPropagation(); onChallenge(); }} className="mt-3 w-full py-2.5 rounded-md border border-orange-400/70 font-cyber font-bold tracking-widest text-amber-100 text-lg bg-gradient-to-r from-red-800 via-orange-600 to-red-800 active:scale-[.98] transition-transform flex items-center justify-center gap-2">
                <Swords className="w-5 h-5" /> BATTLE CHALLENGE <Swords className="w-5 h-5 scale-x-[-1]" />
              </button>
            )}
            <button onClick={(e) => { e.stopPropagation(); download(); }} disabled={saving} className="mt-2 w-full py-2.5 rounded-md font-cyber font-bold tracking-widest text-[#2a1a02] text-lg bg-gradient-to-b from-[#ffe58a] to-[#d8a31c] active:scale-[.98] transition-transform flex items-center justify-center gap-2 disabled:opacity-60">
              <Download className="w-5 h-5" /> {saving ? 'SAVING…' : 'DOWNLOAD CARD IMAGE'}
            </button>

            <div className="mt-3 text-center">
              <div className={`font-cyber font-bold text-sm tracking-wider ${GOLD_TEXT}`}>⚡ SAHENSHA E-SPORTS •</div>
              <div className="text-xs font-semibold text-amber-200/80">{CARD_SITE}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------ PNG export (drawn on a canvas, no extra library) ------------------------------ */
/** Loads the player's real photo for the PNG. Uses an <img> (works for SVG avatars too) and never swaps in another picture. */
const loadAvatar = async (url?: string): Promise<CanvasImageSource | null> => {
  if (!url) return null;
  const load = (src: string, cors: boolean) => new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    if (cors) im.crossOrigin = 'anonymous';
    im.referrerPolicy = 'no-referrer';
    im.onload = () => (im.naturalWidth ? res(im) : rej(new Error('empty')));
    im.onerror = () => rej(new Error('load'));
    im.src = src;
  });
  const same = url.startsWith('data:') || url.startsWith('/') || url.startsWith(window.location.origin);
  try { return await load(url, !same); } catch { /* try via fetch */ }
  try {
    const r = await fetch(url, { mode: 'cors', referrerPolicy: 'no-referrer' });
    const obj = URL.createObjectURL(await r.blob());
    try { return await load(obj, false); } finally { setTimeout(() => URL.revokeObjectURL(obj), 2000); }
  } catch {
    return null; // blocked by the image host → card still downloads, with the emoji avatar
  }
};

async function renderCardImage(
  p: CardPlayer,
  d: { level: number; into: number; need: number; tierName: string; title: string; earned: number }
): Promise<Blob> {
  try { await (document as any).fonts?.load("700 40px Rajdhani"); } catch { /* ignore */ }
  const W = 900, H = 1240;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  const F = (w: number, px: number) => `${w} ${px}px Rajdhani, 'Arial Narrow', Arial, sans-serif`;
  const goldLin = (y0: number, y1: number) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#fff1b8'); g.addColorStop(0.5, '#f5c542'); g.addColorStop(1, '#a8740a'); return g; };
  const rr = (x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  const text = (t: string, x: number, y: number, px: number, fill: string | CanvasGradient, align: CanvasTextAlign = 'center', weight = 700) => { c.font = F(weight, px); c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = fill; c.fillText(t, x, y); };

  // background + frame
  c.fillStyle = '#050403'; c.fillRect(0, 0, W, H);
  const bg = c.createRadialGradient(W / 2, 100, 40, W / 2, 400, 900); bg.addColorStop(0, '#2b200c'); bg.addColorStop(1, '#0b0804');
  const fg = c.createLinearGradient(0, 0, W, H); fg.addColorStop(0, '#fff1b8'); fg.addColorStop(0.35, '#c8921a'); fg.addColorStop(0.6, '#6b4505'); fg.addColorStop(1, '#f5c542');
  rr(70, 90, 760, 1040, 34); c.fillStyle = fg; c.shadowColor = 'rgba(245,197,66,.55)'; c.shadowBlur = 40; c.fill(); c.shadowBlur = 0;
  rr(78, 98, 744, 1024, 28); c.fillStyle = bg; c.fill();

  // crown
  c.save(); c.translate(W / 2 - 100, 8); c.scale(1.67, 1.2);
  c.beginPath(); c.moveTo(8, 60); c.lineTo(2, 18); c.lineTo(30, 38); c.lineTo(45, 6); c.lineTo(60, 34); c.lineTo(75, 6); c.lineTo(90, 38); c.lineTo(118, 18); c.lineTo(112, 60); c.closePath();
  const cg = c.createLinearGradient(0, 6, 0, 66); cg.addColorStop(0, '#fff1b8'); cg.addColorStop(0.5, '#f5c542'); cg.addColorStop(1, '#9a6a08');
  c.fillStyle = cg; c.fill(); c.lineWidth = 2; c.strokeStyle = '#6b4505'; c.stroke();
  c.fillStyle = cg; c.fillRect(8, 58, 104, 9); c.strokeRect(8, 58, 104, 9);
  c.fillStyle = '#e11d48'; c.beginPath(); c.arc(60, 40, 5, 0, 7); c.fill(); c.restore();

  text('SAHENSHA E-SPORTS • PLAYER CARD', W / 2, 165, 40, goldLin(145, 185));

  // hexagon avatar
  const hexPath = (cx: number, cy: number, w: number, h: number) => { c.beginPath(); c.moveTo(cx, cy - h / 2); c.lineTo(cx + w / 2, cy - h / 4); c.lineTo(cx + w / 2, cy + h / 4); c.lineTo(cx, cy + h / 2); c.lineTo(cx - w / 2, cy + h / 4); c.lineTo(cx - w / 2, cy - h / 4); c.closePath(); };
  hexPath(W / 2, 330, 250, 280); c.fillStyle = goldLin(190, 470); c.shadowColor = 'rgba(245,197,66,.6)'; c.shadowBlur = 30; c.fill(); c.shadowBlur = 0;
  hexPath(W / 2, 330, 232, 262); c.fillStyle = '#15100a'; c.fill();
  c.save(); hexPath(W / 2, 330, 232, 262); c.clip();
  const img = await loadAvatar(p.avatarUrl);
  if (img) {
    const iw = (img as HTMLImageElement).naturalWidth || 512, ih = (img as HTMLImageElement).naturalHeight || 512;
    const s = Math.max(232 / iw, 262 / ih);
    c.drawImage(img, W / 2 - (iw * s) / 2, 330 - (ih * s) / 2, iw * s, ih * s);
  } else {
    c.font = '120px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(emojiFor(p.uid), W / 2, 335);
  }
  c.restore();

  // name + title + uid
  let nameSize = 64; c.font = F(700, nameSize);
  while (c.measureText(p.name.toUpperCase()).width > 640 && nameSize > 30) { nameSize -= 2; c.font = F(700, nameSize); }
  text(p.name.toUpperCase(), W / 2, 510, nameSize, goldLin(480, 540));
  rr(150, 555, 600, 56, 10); c.fillStyle = 'rgba(245,197,66,.08)'; c.fill(); c.strokeStyle = 'rgba(245,197,66,.6)'; c.lineWidth = 2; c.stroke();
  text(`🏆 ${d.title}`, W / 2, 584, 30, '#f8d36a');
  const uidLine = `UID: ${cardUid(p.uid)}${p.inviteCode ? ` • CODE: ${p.inviteCode}` : ''}`;
  c.font = F(700, 24); const uw = c.measureText(uidLine).width + 50;
  rr(W / 2 - uw / 2, 630, uw, 42, 21); c.strokeStyle = 'rgba(245,197,66,.55)'; c.stroke();
  text(uidLine, W / 2, 652, 24, '#f3d78a');

  // stats
  const stats: [string, number, string][] = [['⚔️', p.matches, 'TOTAL MATCHES'], ['🏆', p.wins, 'WINS'], ['⭐', p.top3, 'TOP 3'], ['🎯', p.bestKills, 'BEST KILLS']];
  stats.forEach(([ic, v, l], i) => {
    const x = 105 + i * 175, y = 700, w = 165, h = 100;
    rr(x, y, w, h, 18); c.fillStyle = goldLin(y, y + h); c.fill();
    rr(x + 2, y + 2, w - 4, h - 4, 16); c.fillStyle = '#15100a'; c.fill();
    c.font = '30px sans-serif'; c.textAlign = 'center'; c.fillText(ic, x + 42, y + 38);
    text(String(v), x + 105, y + 38, 48, goldLin(y + 10, y + 60));
    text(l, x + w / 2, y + 80, 20, '#f0cf7a');
  });

  // earned
  rr(105, 825, 690, 90, 18); c.fillStyle = goldLin(825, 915); c.fill();
  rr(107, 827, 686, 86, 16); c.fillStyle = '#1a1308'; c.fill();
  text(`₹${d.earned} TOTAL EARNED`, W / 2, 872, 56, goldLin(840, 905));

  // level bar
  text(`⭐ Lv.${d.level}`, 105, 950, 34, goldLin(930, 970), 'left');
  text(`${d.into} / ${d.need} XP to Lv.${d.level + 1}`, 795, 950, 26, '#9aa3b2', 'right', 600);
  rr(105, 972, 690, 22, 11); c.fillStyle = '#000'; c.fill(); c.strokeStyle = '#a8740a'; c.lineWidth = 2; c.stroke();
  const bw = Math.max(0, Math.min(1, d.into / d.need)) * 686;
  if (bw > 0) { rr(107, 974, bw, 18, 9); const pg = c.createLinearGradient(107, 0, 793, 0); pg.addColorStop(0, '#ea580c'); pg.addColorStop(1, '#fde047'); c.fillStyle = pg; c.fill(); }

  // badges + footer
  const bt = tierForLevel(d.level);
  const badges: [string, string, string, string][] = [];
  if (p.isVip) badges.push(['VIP', '#f5c542', '#8a5a06', '🦁']);
  badges.push([d.tierName.toUpperCase(), bt.from, bt.to, '🛡️']);
  if (p.overallRank > 0 && p.overallRank <= 10) badges.push([`TOP #${p.overallRank}`, '#fb923c', '#7c2d12', '🏆']);
  if ((p.glCups || 0) > 0) badges.push([`${p.glCups}x GRAND CUP`, '#fff1b8', '#b8860b', '🏆']);
  const slot = 690 / badges.length;
  badges.forEach(([lab, c1, c2, ic], i) => {
    const cx = 105 + slot * i + slot / 2, top = 1010;
    c.beginPath(); c.moveTo(cx, top); c.lineTo(cx + 42, top + 12); c.lineTo(cx + 42, top + 40); c.quadraticCurveTo(cx + 40, top + 62, cx, top + 74); c.quadraticCurveTo(cx - 40, top + 62, cx - 42, top + 40); c.lineTo(cx - 42, top + 12); c.closePath();
    const sg = c.createLinearGradient(0, top, 0, top + 74); sg.addColorStop(0, c1); sg.addColorStop(1, c2); c.fillStyle = sg; c.fill(); c.strokeStyle = '#3b2a08'; c.lineWidth = 3; c.stroke();
    c.font = '34px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ic, cx, top + 38);
    text(lab, cx, top + 84, 20, '#fde9a8');
  });
  if ((p.glCups || 0) > 0) text(`🏆 GRAND LEAGUE CHAMPION${p.glLastWin ? ` • ${p.glLastWin}` : ''}${(p.glStreak || 0) >= 2 ? ((p.glStreak || 0) >= 4 ? ' • 👑 UNDEFEATED EMPEROR' : (p.glStreak || 0) === 3 ? ' • 🔥 HAT-TRICK' : ' • 🔥 2x STREAK') : ''}`, W / 2, 1128, 22, '#ffb347', 'center', 700);
  text('⚡ SAHENSHA E-SPORTS •', W / 2, 1170, 34, goldLin(1150, 1190));
  text(CARD_SITE, W / 2, 1208, 28, '#e7c778', 'center', 600);

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/png'));
}
