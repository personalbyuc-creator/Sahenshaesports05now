import React, { useEffect, useRef, useState } from 'react';
import { Send, Smile } from 'lucide-react';
import type { ChatResult } from '../../services/chat';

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
}

export const Composer: React.FC<ComposerProps> = ({ storeKey, placeholder, maxLen, cooldownMs, onSend, blockedText, onSent }) => {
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
