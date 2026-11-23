import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX, Share2, X } from 'lucide-react';
import { sound } from '../utils/sound';
import { useGlChampions } from '../hooks/useGlChampions';
import { useApp } from '../context/AppContext';
import { GLChampionRecord, GLPlace, cupsLabel, streakLabel, fmtDate, titleStatsOf } from '../utils/glChampions';

const GOLD_TXT = 'bg-gradient-to-b from-[#fff1b8] via-[#f5c542] to-[#b8860b] bg-clip-text text-transparent';
const MODE_NAME = { solo: 'SOLO', duo: 'DUO', squad: 'SQUAD' } as const;

/* ------------------------------ golden confetti ------------------------------ */
export const GoldConfetti: React.FC<{ count?: number }> = ({ count = 46 }) => {
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 1.6, dur: 3 + Math.random() * 2.5, size: 6 + Math.random() * 7,
    color: ['#fff1b8', '#f5c542', '#d9a21c', '#ffffff', '#ff9f43'][i % 5], rot: Math.random() * 360, round: i % 3 === 0,
  })), [count]);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <style>{`@keyframes glFall{0%{transform:translateY(-12vh) rotate(0deg);opacity:1}100%{transform:translateY(105vh) rotate(720deg);opacity:.9}}`}</style>
      {pieces.map((p, i) => (
        <span key={i} style={{ position: 'absolute', top: 0, left: `${p.left}%`, width: p.size, height: p.round ? p.size : p.size * 1.7, background: p.color, borderRadius: p.round ? '50%' : 2, transform: `rotate(${p.rot}deg)`, animation: `glFall ${p.dur}s linear ${p.delay}s infinite`, boxShadow: '0 0 6px rgba(245,197,66,.6)' }} />
      ))}
    </div>
  );
};

/** small Mute / Unmute icon (same switch as Profile → Sound) */
export const SoundIcon: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [muted, setMuted] = useState(sound.isMuted());
  return (
    <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={() => { const m = !muted; sound.setMuted(m); setMuted(m); if (!m) sound.playVictory(); }} className={`w-8 h-8 rounded-full border border-amber-500/60 bg-black/60 text-amber-300 flex items-center justify-center active:scale-90 ${className}`}>
      {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
    </button>
  );
};

/* ------------------------------ certificate (PNG drawn on a canvas) ------------------------------ */
export async function renderCertificate(r: GLChampionRecord, who: GLPlace, stats: { cups: number; streak: number }): Promise<Blob> {
  const W = 1080, H = 1350;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  const gold = (y0: number, y1: number) => { const l = g.createLinearGradient(0, y0, 0, y1); l.addColorStop(0, '#fff1b8'); l.addColorStop(0.5, '#f5c542'); l.addColorStop(1, '#b8860b'); return l; };
  const bg = g.createRadialGradient(W / 2, 260, 80, W / 2, 700, 900); bg.addColorStop(0, '#2b200c'); bg.addColorStop(1, '#070503');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // frames
  g.strokeStyle = gold(0, H); g.lineWidth = 12; g.strokeRect(36, 36, W - 72, H - 72);
  g.lineWidth = 3; g.strokeRect(62, 62, W - 124, H - 124);
  const text = (t: string, x: number, y: number, size: number, fill: string | CanvasGradient, weight = 800, align: CanvasTextAlign = 'center', maxW = W - 180) => {
    g.font = `${weight} ${size}px "Segoe UI", Arial, sans-serif`; g.textAlign = align; g.fillStyle = fill; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 6;
    let s = size; while (g.measureText(t).width > maxW && s > 18) { s -= 2; g.font = `${weight} ${s}px "Segoe UI", Arial, sans-serif`; }
    g.fillText(t, x, y); g.shadowBlur = 0;
  };
  // crown
  g.fillStyle = gold(100, 220); g.strokeStyle = '#5a3a04'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(440, 215); g.lineTo(420, 120); g.lineTo(490, 165); g.lineTo(540, 100); g.lineTo(590, 165); g.lineTo(660, 120); g.lineTo(640, 215); g.closePath(); g.fill(); g.stroke();
  text('SAHENSHA E-SPORTS', W / 2, 290, 40, '#e8c766', 700);
  text('GRAND LEAGUE', W / 2, 370, 78, gold(310, 380), 900);
  text('CHAMPION CERTIFICATE', W / 2, 440, 46, '#fff1b8', 800);
  g.fillStyle = gold(0, 10); g.fillRect(240, 470, W - 480, 4);
  text('THIS CERTIFIES THAT', W / 2, 540, 30, '#c9b27a', 600);
  text(who.name.toUpperCase(), W / 2, 650, 86, gold(580, 660), 900);
  if (who.members) text(who.members, W / 2, 705, 32, '#e8d8a8', 600);
  text(`is the 🥇 ${MODE_NAME[r.mode]} CHAMPION of`, W / 2, 780, 38, '#fff1b8', 700);
  text(r.title.toUpperCase(), W / 2, 860, 56, gold(810, 870), 900);
  text(`Won on ${fmtDate(r.endedAt)}`, W / 2, 925, 34, '#e8d8a8', 600);
  if (who.prize) text(`Prize won: ₹${who.prize}`, W / 2, 985, 44, gold(950, 995), 900);
  const badge = [stats.cups > 0 ? cupsLabel(stats.cups) : '', streakLabel(stats.streak)].filter(Boolean).join('   •   ');
  if (badge) text(badge, W / 2, 1060, 34, '#ffb347', 800);
  text('👑 WINNER OF THE ULTIMATE SAHENSHA FINALE 👑', W / 2, 1150, 30, '#e8c766', 700);
  text('sahenshasports.lovable.app', W / 2, 1245, 30, '#c9b27a', 600);
  return await new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('png'))), 'image/png'));
}

async function shareOrDownload(r: GLChampionRecord, who: GLPlace, stats: { cups: number; streak: number }) {
  const blob = await renderCertificate(r, who, stats);
  const file = new File([blob], `sahensha-champion-${who.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`, { type: 'image/png' });
  try {
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) { await nav.share({ files: [file], title: 'Sahensha Grand League Champion', text: `${who.name} – ${r.title} 🏆` }); return; }
  } catch { /* user cancelled or share not allowed → download */ }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ------------------------------ one champion line ------------------------------ */
const PlaceRow: React.FC<{ medal: string; p: GLPlace; badges?: React.ReactNode; action?: React.ReactNode }> = ({ medal, p, badges, action }) => (
  <div className="rounded-xl border border-amber-700/50 bg-black/40 px-3 py-2">
    <div className="flex items-start gap-2">
      <div className="text-xl leading-none pt-0.5">{medal}</div>
      <div className="flex-1 min-w-0">
        <div className="font-black text-[15px] truncate text-amber-100">{p.name}</div>
        {p.members && <div className="text-[10.5px] leading-tight text-amber-100/70 break-words">👥 {p.members}</div>}
        <div className="text-[11px] font-bold text-amber-300">{p.prize ? `Prize: ₹${p.prize}` : 'Prize: —'}</div>
        {badges && <div className="mt-1 flex flex-wrap gap-1">{badges}</div>}
      </div>
    </div>
    {action}
  </div>
);

export const CupBadges: React.FC<{ cups: number; streak: number }> = ({ cups, streak }) => (
  <>
    {cups > 0 && <span className="rounded-full bg-gradient-to-b from-[#ffe58a] to-[#c8921a] px-2 py-0.5 text-[10px] font-black text-[#2a1a02]">{cupsLabel(cups)}</span>}
    {streak >= 2 && <span className="rounded-full border border-orange-400/70 bg-orange-600/25 px-2 py-0.5 text-[10px] font-black text-orange-200">{streakLabel(streak)}</span>}
  </>
);

/* ------------------------------ 🏆 HALL OF CHAMPIONS (HISTORY) ------------------------------ */
export const HallOfChampions: React.FC = () => {
  const records = useGlChampions();
  const [busyId, setBusyId] = useState('');
  const played = useRef(false);
  const [confetti, setConfetti] = useState(false);

  // opening the section: royal fanfare + golden confetti (once per visit)
  useEffect(() => {
    if (!records.length || played.current) return;
    played.current = true;
    setConfetti(true);
    sound.playVictory();
    setTimeout(() => setConfetti(false), 5200);
  }, [records.length]);
  useEffect(() => () => sound.stopVictory(), []);

  const share = async (r: GLChampionRecord) => {
    setBusyId(r.id);
    try { await shareOrDownload(r, r.first, titleStatsOf(r.first.uid, records)); } catch { alert('Certificate could not be created. Please try again.'); }
    setBusyId('');
  };

  return (
    <div className="relative mt-6 rounded-2xl border border-amber-500/70 bg-gradient-to-b from-[#241b0b] to-[#0d0905] p-3.5 shadow-[0_0_20px_rgba(245,197,66,.18)] overflow-hidden">
      {confetti && <GoldConfetti />}
      <div className="relative flex items-center justify-between gap-2">
        <h2 className={`font-black text-xl tracking-wide ${GOLD_TXT}`}>🏆 HALL OF CHAMPIONS (HISTORY)</h2>
        <SoundIcon />
      </div>
      <p className="relative text-[11px] text-amber-100/60 pb-2">Every Grand League result is saved here forever.</p>
      {!records.length ? (
        <div className="relative rounded-xl border border-dashed border-amber-600/50 py-6 text-center text-sm text-amber-100/70">Abhi tak koi Grand League khatam nahi hui. Pehla champion banne ka mauka aapka! 👑</div>
      ) : (
        <div className="relative space-y-3">
          {records.map((r) => {
            const st1 = titleStatsOf(r.first.uid, records);
            const st2 = r.second ? titleStatsOf(r.second.uid, records) : null;
            return (
              <div key={r.id} className="rounded-2xl border border-amber-500/50 bg-[#120e07] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-black text-sm text-amber-200 truncate">{r.title}</div>
                    <div className="text-[10.5px] text-amber-100/60">📅 {fmtDate(r.endedAt)}</div>
                  </div>
                  <span className="shrink-0 rounded-full bg-amber-500/20 border border-amber-500/50 px-2 py-0.5 text-[10px] font-black tracking-wider text-amber-200">{MODE_NAME[r.mode]}</span>
                </div>
                <PlaceRow medal="🥇" p={r.first} badges={<CupBadges cups={st1.cups} streak={st1.streak} />}
                  action={<button onClick={() => share(r)} disabled={busyId === r.id} className="mt-2 w-full rounded-lg bg-gradient-to-b from-[#ffe58a] to-[#c8921a] py-2 text-[12px] font-black tracking-wide text-[#2a1a02] flex items-center justify-center gap-1.5 active:scale-[.98] disabled:opacity-60"><Share2 className="w-3.5 h-3.5" /> {busyId === r.id ? 'CREATING…' : 'SHARE / DOWNLOAD TROPHY'}</button>} />
                {r.second && <PlaceRow medal="🥈" p={r.second} badges={st2 && st2.cups > 0 ? <CupBadges cups={st2.cups} streak={0} /> : undefined} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ------------------------------ full-screen celebration (champion opens the app) ------------------------------ */
export const ChampionCelebration: React.FC = () => {
  const { firebaseUser } = useApp();
  const records = useGlChampions();
  const uid = firebaseUser?.uid || '';
  const [open, setOpen] = useState<GLChampionRecord | null>(null);

  useEffect(() => {
    if (!uid || open) return;
    const mine = records.find((r) => {
      if (r.first.uid !== uid) return false;
      try { return !localStorage.getItem(`gl-celebrated-${r.id}-${uid}`); } catch { return false; }
    });
    if (mine) { setOpen(mine); sound.playVictory(); }
  }, [records, uid, open]);

  if (!open) return null;
  const st = titleStatsOf(uid, records);
  const close = () => { try { localStorage.setItem(`gl-celebrated-${open.id}-${uid}`, '1'); } catch { /* ignore */ } sound.stopVictory(); setOpen(null); };
  return (
    <div className="fixed inset-0 z-[90] bg-black/90 flex items-center justify-center px-5">
      <GoldConfetti count={70} />
      <div className="relative w-full max-w-sm rounded-3xl border-2 border-amber-400 bg-gradient-to-b from-[#2b200c] to-[#0b0804] p-6 text-center shadow-[0_0_60px_rgba(245,197,66,.45)]">
        <button onClick={close} aria-label="Close" className="absolute top-3 right-3 text-amber-300"><X className="w-5 h-5" /></button>
        <div className="text-6xl">🏆</div>
        <div className={`mt-2 font-black text-3xl tracking-wide ${GOLD_TXT}`}>CHAMPION!</div>
        <div className="mt-1 text-amber-100 font-bold">{open.first.name}</div>
        <div className="text-xs text-amber-100/70">{open.title} • {MODE_NAME[open.mode]}</div>
        {open.first.prize ? <div className="mt-2 font-black text-amber-300">₹{open.first.prize} won</div> : null}
        <div className="mt-2 flex flex-wrap justify-center gap-1"><CupBadges cups={st.cups} streak={st.streak} /></div>
        <button onClick={() => { void shareOrDownload(open, open.first, st); }} className="mt-4 w-full rounded-xl bg-gradient-to-b from-[#ffe58a] to-[#c8921a] py-3 font-black text-[#2a1a02] flex items-center justify-center gap-2"><Share2 className="w-4 h-4" /> SHARE / DOWNLOAD TROPHY</button>
        <button onClick={close} className="mt-2 w-full rounded-xl border border-amber-500/60 py-2.5 font-bold text-amber-200">Continue</button>
      </div>
    </div>
  );
};
