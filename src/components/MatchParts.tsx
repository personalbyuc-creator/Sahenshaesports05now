import React, { useState } from 'react';
import { Key, Copy, Check, Swords, Trophy, ChevronDown, ChevronLeft, Lock, Loader2 } from 'lucide-react';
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
  onJoin: (matchId: string, inGameName: string, slot: number) => Promise<{ success: boolean; message: string }>;
}> = ({ match, onClose, onJoin }) => {
  const { depositBalance, winningsBalance, bonusBalance, bonusConfig, vipActive, vipConfig } = useApp();
  // VIP players pay less (the % is set by the admin). The server-side join uses the same rule.
  const vipPct = vipActive && match.entryFee > 0 ? Math.max(0, Math.min(90, vipConfig.entryDiscountPct || 0)) : 0;
  const fee = vipPct > 0 ? Math.max(1, Math.round(match.entryFee * (100 - vipPct)) / 100) : match.entryFee;
  // exactly how the entry fee will be paid: Bonus (up to the admin's %), then Deposit, then Winnings
  const split = fee > 0 ? computeFeeAllocation(fee, { deposit: depositBalance, winnings: winningsBalance, bonus: bonusBalance }, bonusConfig.matchPct / 100) : { bonus: 0, deposit: 0, winnings: 0 };

  const [step, setStep] = useState<'slot' | 'details'>('slot');
  const [slot, setSlot] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  // seats already taken (live): matchSlots/{matchId}/{slotNo} = uid
  const taken = useDbValue<Record<string, string>>(`matchSlots/${match.id}`).data || {};
  const slots = Array.from({ length: Math.max(1, match.totalSlots) }, (_, i) => i + 1);
  const isBooked = (n: number) => !!(taken as any)[n];
  const freeCount = slots.filter((n) => !isBooked(n)).length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || slot === null) return;
    setBusy(true);
    setMsg(null);
    const res = await onJoin(match.id, name, slot);
    setBusy(false);
    setMsg({ text: res.message, error: !res.success });
    if (res.success) setTimeout(onClose, 1400);
    else if (/slot/i.test(res.message) && /booked|select/i.test(res.message)) {
      setSlot(null);
      setStep('slot'); // seat was taken meanwhile → choose again
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-[#060b09] flex flex-col max-w-md mx-auto">
      {/* header */}
      <div className="px-4 pt-4 pb-3 border-b border-emerald-950 bg-[#0a1411] flex items-center gap-3">
        <button onClick={step === 'details' && !busy ? () => setStep('slot') : onClose} className="w-9 h-9 rounded-xl bg-[#0d1b17] border border-slate-800 flex items-center justify-center text-slate-200 active:scale-95" aria-label="Back">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-heading font-black text-lg text-slate-100 leading-tight truncate">{step === 'slot' ? 'Select Your Slot' : 'Confirm & Join'}</h3>
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/40">{match.matchType}</span>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block truncate">{match.entryFee > 0 ? 'Paid match' : 'Free match'} • {match.title}</span>
        </div>
        <button onClick={onClose} className="text-slate-500 text-lg font-bold p-1" aria-label="Close">✕</button>
      </div>

      {step === 'slot' ? (
        <>
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            <div className="rounded-2xl border border-emerald-900/60 bg-[#0a1411] px-3.5 py-3 flex items-start gap-3">
              <Swords className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
              <p className="text-[13px] font-semibold text-slate-200 leading-snug">Select your preferred slot number to join. {freeCount} of {slots.length} slots are still free.</p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0a1411] px-3 py-2.5 flex items-center justify-around text-[12px] font-bold text-slate-300">
              <span className="flex items-center gap-1.5"><span className="w-4 h-4 rounded-full bg-[#0d1b17] border border-slate-600" /> Available</span>
              <span className="flex items-center gap-1.5"><span className="w-4 h-4 rounded-full bg-gradient-to-br from-[#10e5a5] to-[#00d4f0]" /> Selected</span>
              <span className="flex items-center gap-1.5"><span className="w-4 h-4 rounded-full bg-red-500/20 border border-red-500/60 flex items-center justify-center"><Lock className="w-2.5 h-2.5 text-red-400" /></span> Booked</span>
            </div>

            <div className="rounded-3xl border border-emerald-900/60 bg-[#0a1411] p-3">
              <div className="grid grid-cols-5 gap-2.5">
                {slots.map((n) => {
                  const booked = isBooked(n);
                  const on = slot === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      disabled={booked}
                      onClick={() => setSlot(on ? null : n)}
                      className={`relative aspect-square rounded-2xl border flex flex-col items-center justify-center transition-all active:scale-95 ${
                        booked
                          ? 'bg-red-950/30 border-red-500/30 text-slate-600 cursor-not-allowed'
                          : on
                            ? 'bg-gradient-to-br from-[#10e5a5] to-[#00d4f0] border-emerald-300 text-slate-950 shadow-[0_0_16px_rgba(16,229,165,0.55)] scale-105'
                            : 'bg-[#0d1b17] border-slate-700/80 text-slate-100'
                      }`}
                    >
                      <span className={`text-[9px] font-bold tracking-wider ${on ? 'text-slate-900' : 'text-slate-400'}`}>SLOT</span>
                      <span className="text-lg font-black leading-none font-heading">{n}</span>
                      {booked ? (
                        <Lock className="absolute top-1 right-1 w-3 h-3 text-red-400" />
                      ) : (
                        <span className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${on ? 'bg-slate-950' : 'bg-emerald-400'}`} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="px-4 pt-3 pb-5 border-t border-emerald-950 bg-[#0a1411] flex items-center gap-3">
            <div className="shrink-0">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Selected</span>
              <span className="text-sm font-black text-slate-100">{slot ? `Slot ${slot}` : 'No slot yet'}</span>
            </div>
            <button
              disabled={slot === null}
              onClick={() => { setMsg(null); setStep('details'); }}
              className="flex-1 py-3.5 rounded-2xl font-black text-sm uppercase tracking-wider bg-gradient-to-r from-[#10e5a5] to-[#00d4f0] text-slate-950 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 active:scale-[0.98] transition-all"
            >
              Confirm Slot
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={submit} className="flex-1 flex flex-col">
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {msg && <div className={`text-xs p-2.5 rounded-xl border text-center ${msg.error ? 'bg-red-950/60 border-red-500/50 text-red-300' : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'}`}>{msg.text}</div>}

            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase text-emerald-300 block">Your slot</span>
                <span className="font-heading font-black text-2xl text-slate-100">Slot {slot}</span>
              </div>
              <button type="button" onClick={() => setStep('slot')} disabled={busy} className="text-[11px] font-bold text-cyan-300 border border-cyan-500/40 rounded-lg px-3 py-1.5">Change</button>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1 uppercase">In-Game Player Name</label>
              <input type="text" required autoFocus placeholder="e.g. MortalGamer77" value={name} onChange={(e) => setName(e.target.value)} className="w-full bg-[#040907] border border-slate-700 focus:border-emerald-400 rounded-xl px-3 py-3 text-sm text-slate-100 focus:outline-none" />
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block text-[10px]">Entry Fee</span>
                {vipPct > 0 ? (
                  <span className="font-bold text-slate-100"><s className="text-slate-500 text-[10px] mr-1">₹{match.entryFee}</s>₹{fee}</span>
                ) : (
                  <span className="font-bold text-slate-100">{match.entryFee > 0 ? `₹${match.entryFee}` : 'FREE'}</span>
                )}
              </div>
              <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800"><span className="text-slate-400 block text-[10px]">Per Kill</span><span className="font-bold text-emerald-400">₹{match.perKill}</span></div>
              <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800"><span className="text-slate-400 block text-[10px]">Wallet</span><span className={`font-bold ${split ? 'text-amber-400' : 'text-red-400'}`}>{split ? 'OK' : 'Low'}</span></div>
            </div>

            {vipPct > 0 && (
              <div className="text-[11px] rounded-xl border border-yellow-400/50 bg-yellow-500/10 text-yellow-200 px-3 py-2 font-semibold">👑 VIP discount {vipPct}% applied – you save ₹{Math.round((match.entryFee - fee) * 100) / 100}</div>
            )}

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
          </div>

          <div className="px-4 pt-3 pb-5 border-t border-emerald-950 bg-[#0a1411]">
            <button type="submit" disabled={busy || !name.trim()} className="w-full bg-gradient-to-r from-[#10e5a5] to-[#00d4f0] disabled:opacity-60 text-slate-950 font-black py-3.5 rounded-2xl shadow-[0_0_15px_rgba(16,229,165,0.4)] text-sm uppercase tracking-wider active:scale-[0.98] transition-all flex items-center justify-center gap-2">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{busy ? 'Registering…' : fee > 0 ? `Pay ₹${fee} & Join Slot ${slot}` : `Join Slot ${slot} (Free)`}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
