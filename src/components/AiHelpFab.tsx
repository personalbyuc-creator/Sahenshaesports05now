import React, { useEffect, useRef, useState } from 'react';
import { Swords } from 'lucide-react';
import { useApp } from '../context/AppContext';

/**
 * Round floating Challenge button.
 *  - drag it anywhere on the screen (smooth, follows the finger)
 *  - on release it glides to the nearest side (left or right) and stays there
 *  - a plain tap (no drag) opens Challenge Mode
 * Position (side + height) is remembered between visits.
 */
const KEY = 'challengeFabPos';
const W = 64;          // button column width (px)
const H = 84;          // button + label height (px)
const EDGE = 12;       // gap kept from the screen edge
const TOP_MIN = 70;    // keep below the top bar
const BOTTOM_MIN = 76; // keep above the bottom nav
const DRAG_THRESHOLD = 6;

type Pos = { side: 'left' | 'right'; y: number }; // y = distance from top

const clampY = (y: number) => Math.min(Math.max(TOP_MIN, y), window.innerHeight - H - BOTTOM_MIN);
const loadPos = (): Pos => {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (p && (p.side === 'left' || p.side === 'right') && Number.isFinite(p.y)) return { side: p.side, y: p.y };
  } catch { /* ignore */ }
  return { side: 'right', y: window.innerHeight - H - 84 };
};

export const AiHelpFab: React.FC = () => {
  const { navigateTo, currentScreen } = useApp();
  const [pos, setPos] = useState<Pos>(loadPos);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null); // live pixel position while dragging
  const start = useRef<{ px: number; py: number; ox: number; oy: number; moved: boolean; id: number } | null>(null);
  const el = useRef<HTMLElement | null>(null);

  // keep it on screen when the window / keyboard / orientation changes
  useEffect(() => {
    const onResize = () => setPos((p) => ({ ...p, y: clampY(p.y) }));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // not on login / loading / the challenge screens themselves / admin panels / match page (it has its own Join bar)
  if (['login', 'register', 'loading', 'challenge_mode', 'challenge_detail', 'challenge_admin', 'admin_panel', 'match_detail', 'ai_help', 'vip', 'bonus', 'live_chat', 'notifications'].includes(currentScreen)) {
    return null;
  }

  const restX = (side: 'left' | 'right') => (side === 'left' ? EDGE : window.innerWidth - W - EDGE);

  const onPointerDown = (e: React.PointerEvent) => {
    const r = el.current!.getBoundingClientRect();
    start.current = { px: e.clientX, py: e.clientY, ox: r.left, oy: r.top, moved: false, id: e.pointerId };
    el.current!.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.px, dy = e.clientY - s.py;
    if (!s.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    s.moved = true;
    const x = Math.min(Math.max(0, s.ox + dx), window.innerWidth - W);
    const y = Math.min(Math.max(TOP_MIN - 20, s.oy + dy), window.innerHeight - H - 8);
    setDrag({ x, y });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    try { el.current?.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    if (!s.moved) { navigateTo('challenge_mode'); return; } // tap
    const x = drag?.x ?? s.ox, y = drag?.y ?? s.oy;
    const side: 'left' | 'right' = x + W / 2 < window.innerWidth / 2 ? 'left' : 'right';
    const next = { side, y: clampY(y) };
    setPos(next);
    setDrag(null); // glides to the edge via the CSS transition below
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const dragging = drag !== null;
  const left = dragging ? drag!.x : restX(pos.side);
  const top = dragging ? drag!.y : pos.y;

  return (
    <aside
      ref={el as React.RefObject<HTMLElement>}
      aria-label="Challenge Mode"
      data-kb-hide
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        position: 'fixed', left: 0, top: 0, width: W, zIndex: 40,
        transform: `translate3d(${left}px, ${top}px, 0)`,
        transition: dragging ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        touchAction: 'none', willChange: 'transform',
      }}
      className="flex flex-col items-center select-none cursor-grab active:cursor-grabbing"
    >
      <button
        aria-label="Open Challenge Mode"
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigateTo('challenge_mode'); } }}
        className={`relative w-14 h-14 rounded-full bg-gradient-to-br from-orange-400 to-red-500 text-white flex items-center justify-center shadow-[0_0_22px_rgba(249,115,22,0.7)] border-2 border-orange-200/60 transition-transform ${dragging ? 'scale-110' : 'active:scale-90'}`}
      >
        {!dragging && <span className="absolute inset-0 rounded-full border-2 border-orange-300/50 animate-ping pointer-events-none" />}
        <Swords className="w-7 h-7 stroke-[2.2] relative pointer-events-none" />
      </button>
      <span className="text-[11px] font-bold text-slate-100 mt-1 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] tracking-wide pointer-events-none">Challenge</span>
    </aside>
  );
};
