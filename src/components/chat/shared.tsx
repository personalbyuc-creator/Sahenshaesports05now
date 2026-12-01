import React, { useEffect, useRef, useState } from 'react';
import { Send, Smile, X, Reply } from 'lucide-react';
import type { ChatResult, ReplyRef } from '../../services/chat';

/* ---------- small helpers ---------- */

export const fmtTime = (ms: number): string => {
  const d = new Date(ms);
  let h = d.getHours();
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(d.getMinutes()).padStart(2, '0')} ${ap}`;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayKey = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
export const dayLabel = (ms: number): string => {
  const now = Date.now();
  if (dayKey(ms) === dayKey(now)) return 'Today';
  if (dayKey(ms) === dayKey(now - 86400000)) return 'Yesterday';
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

/** stable, readable colour for a player name */
export const nameColor = (uid: string): string => {
  let h = 0;
  for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) % 360;
  return `hsl(${h} 75% 72%)`;
};

/* ---------- avatar ---------- */

export const ChatAvatar: React.FC<{ src?: string | null; name: string; uid: string; size?: number; vip?: boolean; onClick?: () => void; dot?: boolean }> = ({
  src, name, uid, size = 36, vip, onClick, dot,
}) => {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  const Tag: any = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-label={onClick ? `Open ${name}` : undefined}
      className={`relative shrink-0 rounded-full overflow-hidden flex items-center justify-center font-heading font-black text-slate-900 border-2 ${vip ? 'border-yellow-400' : 'border-emerald-700/70'} ${onClick ? 'active:scale-90 transition-transform' : ''}`}
      style={{ width: size, height: size, background: src && !broken ? '#0a1411' : nameColor(uid), fontSize: size * 0.42 }}
    >
      {src && !broken ? <img src={src} alt="" className="w-full h-full object-cover" onError={() => setBroken(true)} draggable={false} /> : initial}
      {dot && <span className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-red-500 border border-[#07100d]" />}
    </Tag>
  );
};

/* ---------- composer (text only) ---------- */

const EMOJIS = ['😀', '😂', '🤣', '😍', '😎', '🤩', '😅', '😇', '🙂', '😉', '🥳', '🤝', '👍', '👏', '🙏', '💪', '🔥', '⚡', '🎮', '🏆', '👑', '💰', '🎯', '😡', '😭', '😴', '🤔', '🙌', '❤️', '💯', '🎉', '✨'];

// remembers the last send time per chat so the countdown survives leaving / re-opening the screen
const lastSentAt = new Map<string, number>();

interface ComposerProps {
  storeKey: string;
  placeholder: string;
  maxLen: number;
  cooldownMs: number;
  onSend: (text: string) => Promise<ChatResult>;
  /** when set the box is replaced by this notice */
  blockedText?: string;
  onSent?: () => void;
  /** message that is being replied to (shown above the box) */
  replyTo?: ReplyRef | null;
  onCancelReply?: () => void;
}

export const Composer: React.FC<ComposerProps> = ({ storeKey, placeholder, maxLen, cooldownMs, onSend, blockedText, onSent, replyTo, onCancelReply }) => {
  const [text, setText] = useState('');
  const [emoji, setEmoji] = useState(false);
  const [err, setErr] = useState('');
  const [sending, setSending] = useState(false);
  const [now, setNow] = useState(Date.now());
  const inputRef = useRef<HTMLInputElement>(null);

  const readyAt = (lastSentAt.get(storeKey) || 0) + cooldownMs;
  const remainingMs = Math.max(0, readyAt - now);
  const remaining = Math.ceil(remainingMs / 1000);

  useEffect(() => {
    if (remainingMs <= 0) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [remainingMs <= 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // reply chosen -> put the cursor in the box
  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (blockedText) {
    return <div className="shrink-0 border-t border-emerald-950/60 bg-[#07100d] px-4 py-4 text-center text-xs text-slate-400">{blockedText}</div>;
  }

  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    if (Date.now() < readyAt) return;
    setSending(true);
    setErr('');
    const res = await onSend(t);
    setSending(false);
    if (res.ok) {
      lastSentAt.set(storeKey, Date.now());
      setNow(Date.now());
      setText('');
      setEmoji(false);
      onSent?.();
    } else {
      setErr(res.error || 'Could not send.');
      // rate-limit refusals from the database: wait a moment before the next try
      lastSentAt.set(storeKey, Date.now() - cooldownMs + 1500);
      setNow(Date.now());
    }
  };

  const wait = remaining > 0;
  const pct = wait ? Math.min(100, (remainingMs / cooldownMs) * 100) : 0;

  return (
    <div className="shrink-0 border-t border-emerald-950/60 bg-[#07100d] px-3 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
      {err && <p className="text-[11px] text-red-300 mb-1.5 px-1">{err}</p>}
      {replyTo && (
        <div className="flex items-center gap-2 mb-2 rounded-xl bg-[#0a1411] border border-emerald-950/70 border-l-4 border-l-emerald-400 pl-3 pr-1 py-1.5">
          <Reply className="w-4 h-4 text-emerald-300 shrink-0" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-[11px] font-bold text-emerald-300 truncate">Replying to {replyTo.name}</p>
            <p className="text-xs text-slate-400 truncate">{replyTo.text}</p>
          </div>
          <button type="button" onClick={onCancelReply} aria-label="Cancel reply" className="p-2 text-slate-400 active:scale-90"><X className="w-4 h-4" /></button>
        </div>
      )}
      {emoji && (
        <div className="grid grid-cols-8 gap-1 mb-2 p-2 rounded-2xl bg-[#0a1411] border border-emerald-950/70">
          {EMOJIS.map((e) => (
            <button key={e} type="button" onClick={() => { setText((v) => (v + e).slice(0, maxLen)); inputRef.current?.focus(); }} className="text-xl py-1 rounded-lg active:scale-90 active:bg-emerald-900/40">
              {e}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <input
            ref={inputRef}
            value={text}
            maxLength={maxLen}
            onChange={(e) => { setText(e.target.value); if (err) setErr(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void send(); } }}
            placeholder={placeholder}
            enterKeyHint="send"
            autoComplete="off"
            autoCorrect="on"
            className="w-full bg-[#040907] border border-emerald-950 focus:border-emerald-500/70 outline-none rounded-2xl pl-4 pr-10 py-3 text-sm text-slate-100 placeholder:text-slate-500 select-text"
          />
          <button type="button" onClick={() => setEmoji((v) => !v)} aria-label="Emoji" className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full ${emoji ? 'text-emerald-300' : 'text-slate-400'} active:scale-90`}>
            <Smile className="w-5 h-5" />
          </button>
          {text.length > maxLen * 0.8 && <span className="absolute -top-4 right-2 text-[10px] text-slate-500">{text.length}/{maxLen}</span>}
        </div>
        <button
          type="button"
          onClick={() => void send()}
          disabled={wait || sending || !text.trim()}
          aria-label={wait ? `Wait ${remaining} seconds` : 'Send'}
          className="relative overflow-hidden shrink-0 h-11 min-w-[72px] px-4 rounded-2xl bg-[#10e5a5] text-slate-950 font-heading font-black text-sm tracking-wider flex items-center justify-center gap-1.5 disabled:opacity-60 active:scale-95 transition-transform"
        >
          {wait ? <span className="tabular-nums">{remaining}s</span> : <><Send className="w-4 h-4" /> SEND</>}
          {wait && <span className="absolute left-0 bottom-0 h-1 bg-slate-950/40" style={{ width: `${pct}%`, transition: 'width 200ms linear' }} />}
        </button>
      </div>
    </div>
  );
};

/* ---------- swipe right to reply (WhatsApp style) ---------- */

const SWIPE_TRIGGER = 56;

export const SwipeRow: React.FC<{ onReply: () => void; children: React.ReactNode; className?: string }> = ({ onReply, children, className = '' }) => {
  const [dx, setDx] = useState(0);
  const st = useRef<{ x: number; y: number; id: number; active: boolean } | null>(null);
  const raw = useRef(0);
  const buzzed = useRef(false);
  const swiped = useRef(false);

  const end = () => {
    const s = st.current;
    if (s?.active && raw.current >= SWIPE_TRIGGER) onReply();
    st.current = null;
    raw.current = 0;
    buzzed.current = false;
    setDx(0);
  };

  return (
    <div
      className={`relative ${className}`}
      style={{ touchAction: 'pan-y' }}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        st.current = { x: e.clientX, y: e.clientY, id: e.pointerId, active: false };
        raw.current = 0;
        swiped.current = false;
      }}
      onPointerMove={(e) => {
        const s = st.current;
        if (!s || s.id !== e.pointerId) return;
        const mx = e.clientX - s.x;
        const my = e.clientY - s.y;
        if (!s.active) {
          if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) { st.current = null; return; } // normal scrolling
          if (mx > 12 && mx > Math.abs(my) * 1.5) {
            s.active = true;
            swiped.current = true;
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
          } else return;
        }
        const v = Math.max(0, Math.min(mx, 120));
        raw.current = v;
        setDx(v > SWIPE_TRIGGER ? SWIPE_TRIGGER + (v - SWIPE_TRIGGER) * 0.25 : v);
        if (v >= SWIPE_TRIGGER && !buzzed.current) {
          buzzed.current = true;
          try { navigator.vibrate?.(12); } catch { /* ignore */ }
        } else if (v < SWIPE_TRIGGER) buzzed.current = false;
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onClickCapture={(e) => {
        if (swiped.current) { e.preventDefault(); e.stopPropagation(); swiped.current = false; }
      }}
    >
      <span
        aria-hidden="true"
        className="absolute left-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-emerald-500/25 text-emerald-300 flex items-center justify-center pointer-events-none"
        style={{ opacity: Math.min(1, dx / SWIPE_TRIGGER), transform: `translateY(-50%) scale(${0.6 + Math.min(1, dx / SWIPE_TRIGGER) * 0.4})` }}
      >
        <Reply className="w-4 h-4" />
      </span>
      <div style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: dx ? 'none' : 'transform 200ms ease-out' }}>{children}</div>
    </div>
  );
};

/* ---------- the quoted message inside a bubble ---------- */

export const ReplyQuote: React.FC<{ reply: ReplyRef; mine: boolean; onJump: (id: string) => void }> = ({ reply, mine, onJump }) => (
  <button
    type="button"
    onClick={(e) => { e.stopPropagation(); onJump(reply.id); }}
    className={`block w-full text-left mb-1.5 rounded-lg px-2.5 py-1.5 border-l-4 ${mine ? 'bg-black/15 border-emerald-950/70' : 'bg-white/5 border-emerald-400'}`}
  >
    <span className={`block text-[11px] font-bold truncate ${mine ? 'text-emerald-950' : 'text-emerald-300'}`}>{reply.name}</span>
    <span className={`block text-xs truncate ${mine ? 'text-emerald-950/80' : 'text-slate-300'}`}>{reply.text}</span>
  </button>
);

/* ---------- tap a message: Reply / Copy / Delete ---------- */

export interface MsgAction {
  key: string;
  label: string;
  icon: React.ReactNode;
  danger?: boolean;
  /** first tap only asks "sure?", second tap does it */
  confirm?: boolean;
  onClick: () => void;
}

export const MessageSheet: React.FC<{ preview: string; actions: MsgAction[]; onClose: () => void }> = ({ preview, actions, onClose }) => {
  const [pending, setPending] = useState('');
  return (
    <div className="fixed inset-0 z-[70] flex items-end bg-black/60" onClick={onClose} role="dialog" aria-modal="true">
      <div className="w-full rounded-t-3xl bg-[#07100d] border-t border-emerald-500/30 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto h-1.5 w-10 rounded-full bg-white/20 mb-3" />
        <p className="text-xs text-slate-400 truncate mb-3 px-1">{preview}</p>
        <div className="space-y-1.5">
          {actions.map((a) => {
            const asking = pending === a.key;
            return (
              <button
                key={a.key}
                type="button"
                onClick={() => {
                  if (a.confirm && !asking) { setPending(a.key); return; }
                  onClose();
                  a.onClick();
                }}
                className={`w-full min-h-[52px] px-4 rounded-2xl border flex items-center gap-3 text-sm font-bold active:scale-[0.98] transition-transform ${
                  a.danger ? 'bg-red-500/10 border-red-500/30 text-red-300' : 'bg-[#0a1411] border-emerald-950 text-slate-100'
                }`}
              >
                {a.icon}
                <span>{asking ? `Sure? Tap again to ${a.label.toLowerCase()}` : a.label}</span>
              </button>
            );
          })}
          <button type="button" onClick={onClose} className="w-full min-h-[48px] rounded-2xl text-sm font-bold text-slate-400 active:scale-[0.98]">Cancel</button>
        </div>
      </div>
    </div>
  );
};

/** copy text (works in the Android WebView too) */
export const copyText = async (t: string): Promise<void> => {
  try {
    await navigator.clipboard.writeText(t);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = t;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch { /* ignore */ }
    document.body.removeChild(ta);
  }
};

/** scroll to a message by element id and flash it */
export const jumpToMessage = (elId: string, flash: (on: boolean) => void): void => {
  const el = document.getElementById(elId);
  if (!el) return;
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  flash(true);
  window.setTimeout(() => flash(false), 1400);
};
