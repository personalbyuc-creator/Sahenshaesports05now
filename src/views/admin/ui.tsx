import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, X, Search } from 'lucide-react';

/** Small shared building blocks for the admin screens. */

type DialogReq = { kind: 'confirm' | 'prompt'; message: string; def?: string; resolve: (v: any) => void };
let pushDialog: ((d: DialogReq) => void) | null = null;

/** In-app replacements for window.confirm / window.prompt (browsers block those inside embedded previews, which made buttons silently do nothing). */
export const askConfirm = (message: string): Promise<boolean> =>
  new Promise((res) => (pushDialog ? pushDialog({ kind: 'confirm', message, resolve: res }) : res(window.confirm(message))));
export const askPrompt = (message: string, def = ''): Promise<string | null> =>
  new Promise((res) => (pushDialog ? pushDialog({ kind: 'prompt', message, def, resolve: res }) : res(window.prompt(message, def))));

export const DialogHost: React.FC = () => {
  const [d, setD] = useState<DialogReq | null>(null);
  const [val, setVal] = useState('');
  React.useEffect(() => {
    pushDialog = (req) => {
      setVal(req.def || '');
      setD(req);
    };
    return () => {
      pushDialog = null;
    };
  }, []);
  if (!d) return null;
  const close = (v: any) => {
    d.resolve(v);
    setD(null);
  };
  return (
    <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-[#0d1424] border border-cyan-500/40 rounded-2xl p-4 space-y-3 shadow-2xl">
        <p className="text-sm text-slate-200 whitespace-pre-line leading-relaxed">{d.message}</p>
        {d.kind === 'prompt' && (
          <input autoFocus value={val} onChange={(e) => setVal(e.target.value)} className="w-full bg-[#080d1a] border border-[#1c2740] focus:border-cyan-400 text-slate-100 text-sm px-3 py-2.5 rounded-xl focus:outline-none" />
        )}
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => close(d.kind === 'confirm' ? false : null)} className="py-2.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold uppercase">Cancel</button>
          <button onClick={() => close(d.kind === 'confirm' ? true : val)} className="py-2.5 rounded-xl bg-gradient-to-r from-[#00d4f0] to-[#0a6cff] text-slate-950 text-xs font-bold uppercase">OK</button>
        </div>
      </div>
    </div>
  );
};

export const Card: React.FC<{ children: React.ReactNode; className?: string; tone?: 'default' | 'warn' | 'good' | 'bad' }> = ({
  children,
  className = '',
  tone = 'default',
}) => {
  const tones = {
    default: 'border-[#1c2740] bg-[#0d1424]',
    warn: 'border-amber-500/40 bg-amber-950/10',
    good: 'border-emerald-500/40 bg-emerald-950/10',
    bad: 'border-red-500/40 bg-red-950/10',
  };
  return <div className={`rounded-2xl border p-4 ${tones[tone]} ${className}`}>{children}</div>;
};

export const Stat: React.FC<{ label: string; value: React.ReactNode; color?: string; sub?: string }> = ({ label, value, color = 'text-emerald-400', sub }) => (
  <div className="bg-[#08120f] border border-slate-800 rounded-2xl p-3.5">
    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-[0.15em] block">{label}</span>
    <div className={`text-3xl font-black font-mono leading-tight mt-1 ${color}`}>{value}</div>
    {sub && <span className="text-[10px] text-slate-500">{sub}</span>}
  </div>
);

export const Badge: React.FC<{ children: React.ReactNode; color?: 'green' | 'amber' | 'red' | 'cyan' | 'slate' | 'purple' }> = ({ children, color = 'slate' }) => {
  const c = {
    green: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    amber: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    red: 'bg-red-500/15 text-red-300 border-red-500/40',
    cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
    purple: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
    slate: 'bg-slate-800 text-slate-300 border-slate-700',
  }[color];
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide ${c}`}>{children}</span>;
};

export const Btn: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'ghost' | 'danger' | 'amber' | 'cyan'; full?: boolean; small?: boolean }
> = ({ tone = 'primary', full, small, className = '', children, ...rest }) => {
  const tones = {
    primary: 'bg-gradient-to-r from-[#00d4f0] to-[#0a6cff] hover:brightness-110 text-slate-950 shadow-[0_0_14px_rgba(0,212,240,0.35)]',
    ghost: 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700',
    danger: 'bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/50',
    amber: 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/50',
    cyan: 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/50',
  }[tone];
  return (
    <button
      {...rest}
      className={`${full ? 'w-full' : ''} ${small ? 'px-3 py-1.5 text-[11px]' : 'px-4 py-2.5 text-xs'} rounded-xl font-bold uppercase tracking-wide flex items-center justify-center gap-1.5 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${tones} ${className}`}
    >
      {children}
    </button>
  );
};

export const Field: React.FC<{ label: string; children: React.ReactNode; hint?: string }> = ({ label, children, hint }) => (
  <label className="block">
    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">{label}</span>
    {children}
    {hint && <span className="text-[10px] text-slate-500 block mt-1">{hint}</span>}
  </label>
);

export const inputCls =
  'w-full bg-[#080d1a] border border-[#1c2740] focus:border-cyan-400 text-slate-100 text-sm px-3 py-2.5 rounded-xl focus:outline-none placeholder-slate-600';

export const Empty: React.FC<{ text: string }> = ({ text }) => (
  <div className="p-6 text-center text-xs text-slate-500 bg-[#0d1424] border border-dashed border-[#1c2740] rounded-2xl">{text}</div>
);

export interface ToastMsg {
  text: string;
  error?: boolean;
}

export const useToast = () => {
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const show = (text: string, error = false) => {
    setToast({ text, error });
    setTimeout(() => setToast(null), error ? 7000 : 4000);
  };
  const node = toast ? (
    <div className="fixed bottom-24 left-3 right-3 max-w-md mx-auto z-[60]">
      <div
        className={`flex items-start gap-2 p-3 rounded-2xl border text-xs font-semibold shadow-2xl backdrop-blur ${
          toast.error ? 'bg-red-950/95 border-red-500 text-red-200' : 'bg-emerald-950/95 border-emerald-400 text-emerald-200'
        }`}
      >
        {toast.error ? <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> : <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
        <span className="flex-1 whitespace-pre-line">{toast.text}</span>
        <button onClick={() => setToast(null)}>
          <X className="w-4 h-4 opacity-70" />
        </button>
      </div>
    </div>
  ) : null;
  return { show, node };
};

export const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }> = ({ title, onClose, children, wide }) => (
  <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-2">
    <div className={`w-full ${wide ? 'max-w-md' : 'max-w-sm'} max-h-[92vh] overflow-y-auto bg-[#0d1424] border border-cyan-500/40 rounded-3xl p-4 shadow-2xl space-y-3`}>
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
        <h3 className="font-heading font-bold text-base text-slate-100 leading-tight pr-2">{title}</h3>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-100 p-1">
          <X className="w-5 h-5" />
        </button>
      </div>
      {children}
    </div>
  </div>
);


/** True when the search text is empty or any of the values contains it (case-insensitive). */
export const matchesQuery = (q: string, ...vals: unknown[]): boolean => {
  const t = q.trim().toLowerCase();
  return !t || vals.some((v) => String(v ?? '').toLowerCase().includes(t));
};

/** Search field used on the admin lists. */
export const SearchBox: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string }> = ({ value, onChange, placeholder = 'Search…' }) => (
  <div className="relative">
    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
    <input
      className="w-full bg-[#080d1a] border border-[#1c2740] focus:border-cyan-400 text-slate-100 text-sm pl-9 pr-9 py-2.5 rounded-xl focus:outline-none"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
    {value && (
      <button type="button" onClick={() => onChange('')} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 p-1">
        <X className="w-4 h-4" />
      </button>
    )}
  </div>
);
