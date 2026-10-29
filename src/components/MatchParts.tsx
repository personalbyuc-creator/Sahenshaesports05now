import React, { useState } from 'react';
import { Key, Copy, Check, Swords, Trophy, ChevronDown, Loader2 } from 'lucide-react';
import { useDbValue } from '../hooks/useDb';
import { Match, MatchRoom, MatchResultRow, MyMatchEntry } from '../types';
import { useApp } from '../context/AppContext';
import { computeFeeAllocation } from '../utils/rewards';

export const CopyChip: React.FC<{ label: string; value: string }> = ({ label, value }) => {
  const [ok, setOk] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(value).catch(() => {});
        setOk(true);
        setTimeout(() => setOk(false), 1500);
      }}
      className="flex-1 bg-[#050c0a] border border-emerald-500/40 rounded-xl px-3 py-2 text-left active:scale-95 transition-all"
    >
      <span className="text-[9px] text-slate-400 uppercase font-bold block">{label}</span>
      <span className="flex items-center justify-between gap-2">
        <span className="font-mono font-black text-base text-emerald-300 truncate">{value}</span>
        {ok ? <Check className="w-4 h-4 text-emerald-400 shrink-0" /> : <Copy className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
      </span>
    </button>
  );
};

/** Room ID & password – only fetched (and only allowed by the database) for joined players. */
export const RoomPanel: React.FC<{ match: Match }> = ({ match }) => {
  const { data, error } = useDbValue<MatchRoom>(match.roomReleased ? `matchRooms/${match.id}` : null);
  if (!match.roomReleased) {
    return (
      <div className="mt-3 rounded-xl border border-dashed border-slate-700 bg-[#050c0a] px-3 py-2.5 flex items-center gap-2 text-[11px] text-slate-400">
        <Key className="w-4 h-4 text-slate-500" />
        <span>Room ID & Password will appear here ~10-15 min before start.</span>
      </div>
    );
  }
  return (
    <div className="mt-3 rounded-xl border border-emerald-500/50 bg-emerald-950/30 p-3 space-y-2 shadow-[0_0_18px_rgba(16,229,165,0.12)]">
      <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
        <Key className="w-3.5 h-3.5" />
        <span>Room Details Released</span>
        <span className="ml-auto w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
      </div>
      {data ? (
        <div className="flex gap-2">
          <CopyChip label="Room ID" value={data.roomId} />
          <CopyChip label="Password" value={data.roomPassword} />
        </div>
      ) : (
        <p className="text-[11px] text-slate-400">{error ? 'Room details are visible only to joined players.' : 'Loading…'}</p>
      )}
    </div>
  );
};

export const ResultsPanel: React.FC<{ match: Match; mine?: MyMatchEntry }> = ({ match, mine }) => {
  const [open, setOpen] = useState(false);
  const rows: MatchResultRow[] = (match.results ? (Array.isArray(match.results) ? match.results : Object.values(match.results)) : [])
    .filter((r) => r.prize > 0 || r.kills > 0)
    .sort((a, b) => (a.rank || 99) - (b.rank || 99) || b.kills - a.kills);
  return (
    <div className="mt-3 space-y-2">
      {mine?.status === 'settled' && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-3 py-2 flex items-center justify-between text-xs">
          <span className="text-amber-200 font-semibold">
            Your result: Rank #{mine.rank || '-'} • {mine.kills ?? 0} kills
          </span>
          <span className={`font-black font-mono ${mine.prize ? 'text-emerald-400' : 'text-slate-400'}`}>{mine.prize ? `+₹${mine.prize}` : '₹0'}</span>
        </div>
      )}
      {rows.length > 0 && (
        <>
          <button onClick={() => setOpen(!open)} className="w-full flex items-center justify-between text-[11px] font-bold text-slate-300 bg-[#050c0a] border border-slate-800 rounded-xl px-3 py-2">
            <span className="flex items-center gap-1.5"><Trophy className="w-3.5 h-3.5 text-amber-400" /> Full Leaderboard</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
          {open && (
            <div className="rounded-xl border border-slate-800 overflow-hidden text-xs">
              {rows.map((r, i) => (
                <div key={r.uid} className={`flex items-center px-3 py-2 gap-2 ${i % 2 ? 'bg-[#08120f]' : 'bg-[#0a1713]'}`}>
                  <span className="w-6 font-black text-amber-400 font-mono">#{r.rank || '-'}</span>
                  <span className="flex-1 truncate text-slate-200 font-semibold">{r.inGameName}</span>
                  <span className="text-slate-400">{r.kills} kills</span>
                  <span className="w-16 text-right font-bold font-mono text-emerald-400">{r.prize ? `₹${r.prize}` : '-'}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

/** Join sheet – the player only types the in-game name. */
export const JoinModal: React.FC<{
  match: Match;
  /** (old prop, no longer needed – the spendable balance is worked out here) */
  balance?: number;
  onClose: () => void;
  onJoin: (matchId: string, inGameName: string) => Promise<{ success: boolean; message: string }>;
}> = ({ match, onClose, onJoin }) => {
  const { depositBalance, winningsBalance, bonusBalance, bonusConfig } = useApp();
  // exactly how the entry fee will be paid: Bonus (up to the admin's %), then Deposit, then Winnings
  const split = computeFeeAllocation(match.entryFee, { deposit: depositBalance, winnings: winningsBalance, bonus: bonusBalance }, bonusConfig.matchPct / 100);
  const spendable = split ? match.entryFee : Math.round((depositBalance + winningsBalance + Math.min(bonusBalance, (match.entryFee * bonusConfig.matchPct) / 100)) * 100) / 100;
  const balance = spendable;
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const res = await onJoin(match.id, name);
    setBusy(false);
    setMsg({ text: res.message, error: !res.success });
    if (res.success) setTimeout(onClose, 1200);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
      <div className="w-full max-w-sm bg-[#091512] border border-emerald-500/50 rounded-3xl p-5 shadow-2xl space-y-4">
        <div className="flex justify-between items-start border-b border-slate-800 pb-3">
          <div>
            <span className="text-[10px] uppercase font-bold text-emerald-400 flex items-center gap-1"><Swords className="w-3 h-3" /> Register for tournament</span>
            <h3 className="font-heading font-bold text-lg text-slate-100 leading-tight">{match.title}</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-100 text-lg font-bold p-1">✕</button>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800"><span className="text-slate-400 block text-[10px]">Entry Fee</span><span className="font-bold text-slate-100">₹{match.entryFee}</span></div>
          <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800"><span className="text-slate-400 block text-[10px]">Per Kill</span><span className="font-bold text-emerald-400">₹{match.perKill}</span></div>
          <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800"><span className="text-slate-400 block text-[10px]">You can pay</span><span className={`font-bold ${split ? 'text-amber-400' : 'text-red-400'}`}>₹{balance}</span></div>
        </div>
        <form onSubmit={submit} className="space-y-3">
          {msg && <div className={`text-xs p-2.5 rounded-xl border text-center ${msg.error ? 'bg-red-950/60 border-red-500/50 text-red-300' : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'}`}>{msg.text}</div>}
          <div>
            <label className="text-[11px] font-bold text-slate-300 block mb-1 uppercase">In-Game Player Name</label>
            <input type="text" required autoFocus placeholder="e.g. MortalGamer77" value={name} onChange={(e) => setName(e.target.value)} className="w-full bg-[#040907] border border-slate-700 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-sm text-slate-100 focus:outline-none" />
          </div>
          {match.entryFee > 0 && (
            <div className="text-[11px] bg-[#050c0a] border border-slate-800 rounded-xl p-2.5 space-y-0.5">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Payment split</span>
              {split ? (
                <span className="text-slate-200">
                  {[split.bonus > 0 && `₹${split.bonus} Bonus`, split.deposit > 0 && `₹${split.deposit} Deposit`, split.winnings > 0 && `₹${split.winnings} Winnings`].filter(Boolean).join(' + ')}
                </span>
              ) : (
                <span className="text-red-300">Not enough balance – please deposit first.</span>
              )}
            </div>
          )}
          <p className="text-[10px] text-slate-500 leading-relaxed">Bonus pays up to {bonusConfig.matchPct}% of the entry fee, the rest is taken from your Deposit wallet, then Winnings. If the match is cancelled you get back exactly what you paid, into the same wallets.</p>
          <button type="submit" disabled={busy} className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] disabled:opacity-60 text-slate-950 font-bold py-3 rounded-xl shadow-[0_0_15px_rgba(16,229,165,0.4)] text-sm active:scale-95 transition-all flex items-center justify-center gap-2">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{busy ? 'Registering…' : `Pay ₹${match.entryFee} & Confirm`}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
