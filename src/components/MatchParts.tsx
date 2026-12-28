import React, { useState } from 'react';
import { Key, Copy, Check, Swords, Trophy, ChevronDown, ChevronLeft, Lock, Loader2, Youtube } from 'lucide-react';
import { useDbValue } from '../hooks/useDb';
import { Match, MatchRoom, MatchResultRow, MyMatchEntry } from '../types';
import { useApp } from '../context/AppContext';
import { SHOW_MONEY } from '../config/features';
import { computeFeeAllocation } from '../utils/rewards';
import { Coin } from './Coin';

// (seat names are typed one per slot)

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

/** Only an https YouTube link may be opened from the room card (extra safety on top of the admin-side check). */
const safeLive = (u?: string): string => {
  try {
    if (!u) return '';
    const p = new URL(u);
    const h = p.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    return p.protocol === 'https:' && (h === 'youtube.com' || h === 'youtu.be' || h === 'youtube-nocookie.com') ? p.toString() : '';
  } catch {
    return '';
  }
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
          {safeLive(data.liveUrl) && (
            <a
              href={safeLive(data.liveUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 bg-[#050c0a] border border-red-500/50 rounded-xl px-3 py-2 text-left active:scale-95 transition-all"
            >
              <span className="text-[9px] text-slate-400 uppercase font-bold block">Live</span>
              <span className="flex items-center justify-between gap-2">
                <span className="font-black text-sm text-red-400 truncate">Watch</span>
                <Youtube className="w-4 h-4 text-red-500 shrink-0" />
              </span>
            </a>
          )}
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
          <span className={`font-black font-mono ${mine.prize ? 'text-emerald-400' : 'text-slate-400'}`}>{mine.prize ? `+${mine.prize} Coins` : '0 Coins'}</span>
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
                  <span className="w-16 text-right font-bold font-mono text-emerald-400">{r.prize ? `${r.prize} Coins` : '-'}</span>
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
/** Players per team for a match type (Solo 1, Duo 2, Squad 4). */
export const teamSizeOf = (t: Match['matchType'] | string) => (t === 'Squad' ? 4 : t === 'Duo' ? 2 : 1);

/** Human label of a seat: "Slot 7" in Solo, "T2 • S3" in Duo / Squad. */
export const seatLabel = (n: number, size: number) => (size > 1 ? `T${Math.floor((n - 1) / size) + 1}·S${((n - 1) % size) + 1}` : `Slot ${n}`);

export const JoinModal: React.FC<{
  match: Match;
  /** (old prop, no longer needed – the spendable balance is worked out here) */
  balance?: number;
  onClose: () => void;
  onJoin: (matchId: string, inGameNames: Record<number, string>, slots: number[]) => Promise<{ success: boolean; message: string }>;
}> = ({ match, onClose, onJoin }) => {
  const { depositBalance, winningsBalance, bonusBalance, bonusConfig, vipActive, vipConfig } = useApp();
  const size = teamSizeOf(match.matchType);
  const isFree = !(match.entryFee > 0);
  // VIP players pay less per seat (the % is set by the admin). The join itself applies the same rule.
  const vipPct = vipActive && !isFree ? Math.max(0, Math.min(90, vipConfig.entryDiscountPct || 0)) : 0;
  const feeEach = vipPct > 0 ? Math.max(1, Math.round(match.entryFee * (100 - vipPct)) / 100) : match.entryFee;

  const [step, setStep] = useState<'slot' | 'details'>('slot');
  const [picked, setPicked] = useState<number[]>([]);
  // one in-game name per seat: { [seatNo]: name } (kept when the player goes back to change slots)
  const [names, setNames] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const count = picked.length;
  const total = Math.round(feeEach * count * 100) / 100;
  const fullPrice = Math.round(match.entryFee * count * 100) / 100;
  const split = total > 0 ? computeFeeAllocation(total, { deposit: depositBalance, winnings: winningsBalance, bonus: bonusBalance }, bonusConfig.matchPct / 100) : { bonus: 0, deposit: 0, winnings: 0 };

  // seats already taken (live): matchSlots/{matchId}/{seatNo} = uid
  const taken = (useDbValue<Record<string, string>>(`matchSlots/${match.id}`).data || {}) as Record<string, string>;
  const isBooked = (n: number) => !!taken[n];
  const totalSeats = Math.max(1, match.totalSlots);
  const seats = Array.from({ length: totalSeats }, (_, i) => i + 1);
  const teams = size > 1 ? Array.from({ length: Math.ceil(totalSeats / size) }, (_, t) => seats.slice(t * size, t * size + size)) : [];
  const freeCount = seats.filter((n) => !isBooked(n)).length;
  const leftForMe = Math.max(0, match.totalSlots - match.filledSlots);
  const maxPick = isFree ? 1 : Math.max(1, Math.min(leftForMe || 1, Math.max(4, size * 2)));
  const kindWord = match.matchType === 'Squad' ? 'squad' : match.matchType === 'Duo' ? 'duo' : 'solo';

  const toggle = (n: number) => {
    if (isBooked(n)) return;
    setMsg(null);
    setPicked((cur) => {
      if (cur.includes(n)) return cur.filter((x) => x !== n);
      if (maxPick === 1) return [n]; // free matches: tapping another slot just moves your pick
      if (cur.length >= maxPick) {
        setMsg({ text: `You can select up to ${maxPick} slots at once.`, error: true });
        return cur;
      }
      return [...cur, n].sort((a, b) => a - b);
    });
  };
  const toggleTeam = (list: number[]) => {
    const free = list.filter((n) => !isBooked(n));
    if (!free.length) return;
    setMsg(null);
    setPicked((cur) => {
      const all = free.every((n) => cur.includes(n));
      if (all) return cur.filter((n) => !free.includes(n));
      const next = Array.from(new Set([...cur, ...free])).sort((a, b) => a - b);
      if (next.length > maxPick) {
        setMsg({ text: `You can select up to ${maxPick} slots at once.`, error: true });
        return cur;
      }
      return next;
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !count) return;
    setBusy(true);
    setMsg(null);
    const clean: Record<number, string> = {};
    for (const n of picked) clean[n] = (names[n] || '').trim();
    const missing = picked.find((n) => clean[n].length < 2);
    if (missing) {
      setBusy(false);
      setMsg({ text: `Enter the in-game name for ${seatLabel(missing, size).replace('·', ' • ')}.`, error: true });
      return;
    }
    const res = await onJoin(match.id, clean, picked);
    setBusy(false);
    setMsg({ text: res.message, error: !res.success });
    if (res.success) setTimeout(onClose, 1400);
    else if (/slot/i.test(res.message) && /booked|select|free/i.test(res.message)) {
      setPicked((cur) => cur.filter((n) => !taken[n]));
      setStep('slot'); // a seat was taken meanwhile → choose again
    }
  };

  /* ---- one seat button ---- */
  const seat = (n: number, label: string, big?: boolean) => {
    const booked = isBooked(n);
    const on = picked.includes(n);
    return (
      <button
        key={n}
        type="button"
        disabled={booked}
        onClick={() => toggle(n)}
        aria-label={`${label} ${booked ? 'booked' : on ? 'selected' : 'available'}`}
        className={`relative flex-1 min-w-0 ${big ? 'aspect-square' : 'h-[3.6rem]'} rounded-2xl border flex flex-col items-center justify-center transition-all duration-150 active:scale-90 ${
          booked
            ? 'bg-red-950/25 border-red-500/30 cursor-not-allowed'
            : on
              ? 'bg-gradient-to-br from-[#10e5a5] to-[#00d4f0] border-emerald-200/80 shadow-[0_0_18px_rgba(16,229,165,0.5)] -translate-y-0.5'
              : 'bg-[#0d1b17] border-slate-700/80 hover:border-emerald-500/50'
        }`}
      >
        <span className={`text-[9px] font-bold tracking-widest ${booked ? 'text-slate-600' : on ? 'text-slate-900/80' : 'text-slate-400'}`}>{label.split(' ')[0]}</span>
        <span className={`${big ? 'text-lg' : 'text-xl'} font-black leading-none font-heading ${booked ? 'text-slate-600' : on ? 'text-slate-950' : 'text-slate-100'}`}>{label.split(' ')[1]}</span>
        {booked ? (
          <Lock className="absolute top-1 right-1 w-3 h-3 text-red-400" />
        ) : on ? (
          <Check className="absolute top-1 right-1 w-3.5 h-3.5 text-slate-950" strokeWidth={4} />
        ) : (
          <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
        )}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-[70] bg-[#060b09] flex flex-col max-w-md mx-auto">
      {/* header */}
      <div className="px-4 pt-4 pb-3 border-b border-emerald-950 bg-gradient-to-b from-[#0c1a15] to-[#0a1411] flex items-center gap-3">
        <button onClick={step === 'details' && !busy ? () => setStep('slot') : onClose} className="w-9 h-9 rounded-xl bg-[#0d1b17] border border-slate-800 flex items-center justify-center text-slate-200 active:scale-95" aria-label="Back">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-heading font-black text-lg text-slate-100 leading-tight truncate">{step === 'slot' ? 'Select Your Slots' : 'Confirm & Join'}</h3>
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/40">{match.matchType}</span>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block truncate">{isFree ? 'Free match' : `Paid match • ${match.entryFee} Coins per slot`} • {match.title}</span>
        </div>
        <button onClick={onClose} className="text-slate-500 text-lg font-bold p-1" aria-label="Close">✕</button>
      </div>

      {step === 'slot' ? (
        <>
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-3.5">
            <div className="rounded-2xl border border-emerald-900/60 bg-[#0a1411] px-3.5 py-3 flex items-start gap-3">
              <Swords className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
              <p className="text-[13px] font-semibold text-slate-200 leading-snug">
                {size === 1
                  ? `This is a Solo ${isFree ? 'free' : 'paid'} match. Select your preferred slot number to join.`
                  : `This is a ${match.matchType} ${isFree ? 'free' : 'paid'} match. Select individual spots or tap a TEAM to take the whole ${kindWord}.`}
              </p>
            </div>

            {/* slots left + legend */}
            <div className="rounded-2xl border border-slate-800 bg-[#0a1411] px-3 py-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-slate-400 uppercase tracking-wider">Slots free</span>
                <span className="text-emerald-300">{freeCount} / {totalSeats}</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-[#10e5a5] to-[#00d4f0] transition-all" style={{ width: `${Math.round(((totalSeats - freeCount) / totalSeats) * 100)}%` }} /></div>
              <div className="flex items-center justify-around text-[12px] font-bold text-slate-300 pt-0.5">
                <span className="flex items-center gap-1.5"><span className="w-4 h-4 rounded-full bg-[#0d1b17] border border-slate-600" /> Available</span>
                <span className="flex items-center gap-1.5"><span className="w-4 h-4 rounded-full bg-gradient-to-br from-[#10e5a5] to-[#00d4f0]" /> Selected</span>
                <span className="flex items-center gap-1.5"><span className="w-4 h-4 rounded-full bg-red-500/20 border border-red-500/60 flex items-center justify-center"><Lock className="w-2.5 h-2.5 text-red-400" /></span> Booked</span>
              </div>
            </div>

            {msg && <div className={`text-xs p-2.5 rounded-xl border text-center ${msg.error ? 'bg-red-950/60 border-red-500/50 text-red-300' : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'}`}>{msg.text}</div>}

            {/* seats */}
            <div className="rounded-3xl border border-emerald-900/60 bg-[#0a1411] p-3">
              {size === 1 ? (
                <div className="grid grid-cols-5 gap-2.5">
                  {seats.map((n) => seat(n, `SLOT ${n}`, true))}
                </div>
              ) : (
                <div className="space-y-3">
                  {teams.map((list, t) => {
                    const free = list.filter((n) => !isBooked(n));
                    const chosen = list.filter((n) => picked.includes(n)).length;
                    const allOn = free.length > 0 && free.every((n) => picked.includes(n));
                    const full = free.length === 0;
                    return (
                      <div key={t} className={`rounded-2xl border p-2.5 transition-colors ${allOn ? 'border-emerald-400/60 bg-emerald-500/[0.07]' : 'border-emerald-950 bg-[#07110e]'}`}>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={full}
                            onClick={() => toggleTeam(list)}
                            className={`w-[4.6rem] shrink-0 h-[3.6rem] rounded-2xl border flex flex-col items-center justify-center transition-all active:scale-90 ${
                              full
                                ? 'bg-red-950/25 border-red-500/30 cursor-not-allowed'
                                : allOn
                                  ? 'bg-amber-500/20 border-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.35)]'
                                  : chosen > 0
                                    ? 'bg-emerald-950/70 border-emerald-500/60'
                                    : 'bg-[#0d1b17] border-slate-700/80'
                            }`}
                            aria-label={`Team ${t + 1}`}
                          >
                            <span className={`text-[9px] font-bold tracking-widest ${full ? 'text-slate-600' : allOn ? 'text-amber-200' : 'text-slate-400'}`}>TEAM</span>
                            <span className={`text-xl font-black leading-none font-heading ${full ? 'text-slate-600' : allOn ? 'text-amber-100' : 'text-slate-100'}`}>{t + 1}</span>
                          </button>
                          <div className="flex-1 flex gap-1.5 min-w-0">
                            {list.map((n, k) => seat(n, `SLOT ${k + 1}`))}
                          </div>
                        </div>
                        <div className="flex items-center justify-between mt-1.5 px-0.5 text-[10px] font-bold">
                          <span className={full ? 'text-red-400' : 'text-slate-500'}>{full ? 'Team full' : `${free.length} of ${list.length} free`}</span>
                          {!full && <button type="button" onClick={() => toggleTeam(list)} className={allOn ? 'text-amber-300' : 'text-cyan-300'}>{allOn ? 'Deselect team' : 'Select whole team'}</button>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            {!isFree && <p className="text-[10px] text-slate-500 text-center px-3">You can book up to {maxPick} slots at once. The entry fee is charged per slot.</p>}
          </div>

          <div className="px-4 pt-3 pb-5 border-t border-emerald-950 bg-[#0a1411] flex items-center gap-3">
            <div className="shrink-0 min-w-[6.5rem]">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Selected</span>
              <span className="text-sm font-black text-slate-100 block">{count} {count === 1 ? 'Slot' : 'Slots'}</span>
              {count > 0 && !isFree && <span className="text-[11px] font-bold text-emerald-300"><Coin />{total}{vipPct > 0 && <s className="text-slate-500 ml-1 font-normal"><Coin />{fullPrice}</s>}</span>}
            </div>
            <button
              disabled={!count}
              onClick={() => { setMsg(null); setStep('details'); }}
              className="flex-1 py-3.5 rounded-2xl font-black text-sm uppercase tracking-wider bg-gradient-to-r from-[#10e5a5] to-[#00d4f0] text-slate-950 shadow-[0_0_16px_rgba(16,229,165,0.35)] disabled:shadow-none disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 active:scale-[0.98] transition-all"
            >
              Confirm Selection
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={submit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-4">
            {msg && <div className={`text-xs p-2.5 rounded-xl border text-center ${msg.error ? 'bg-red-950/60 border-red-500/50 text-red-300' : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'}`}>{msg.text}</div>}

            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-emerald-300">Your {count === 1 ? 'slot' : `${count} slots`}</span>
                <button type="button" onClick={() => setStep('slot')} disabled={busy} className="text-[11px] font-bold text-cyan-300 border border-cyan-500/40 rounded-lg px-3 py-1">Change</button>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {picked.map((n) => (
                  <span key={n} className="px-2.5 py-1 rounded-lg bg-gradient-to-br from-[#10e5a5] to-[#00d4f0] text-slate-950 text-xs font-black">{seatLabel(n, size).replace('·', ' • ')}</span>
                ))}
              </div>
            </div>

            {/* one in-game name per slot */}
            <div className="space-y-2.5">
              <span className="text-[11px] font-bold text-slate-300 block uppercase">{count === 1 ? 'In-Game Player Name' : `In-Game Names (${count} players)`}</span>
              {picked.map((n, idx) => {
                const label = seatLabel(n, size).replace('·', ' • ');
                return (
                  <div key={n} className="rounded-2xl border border-slate-800 bg-[#0a1411] px-3 py-2.5">
                    <label htmlFor={`ign-${n}`} className="flex items-center justify-between mb-1.5">
                      <span className="px-2.5 py-0.5 rounded-lg bg-gradient-to-br from-[#10e5a5] to-[#00d4f0] text-slate-950 text-[11px] font-black">{label}</span>
                      <span className="text-[10px] font-bold text-slate-500 uppercase">Player {idx + 1}</span>
                    </label>
                    <input
                      id={`ign-${n}`}
                      type="text"
                      required
                      maxLength={30}
                      autoFocus={idx === 0}
                      autoComplete="off"
                      placeholder="e.g. MortalGamer77"
                      value={names[n] || ''}
                      onChange={(e) => setNames((cur) => ({ ...cur, [n]: e.target.value }))}
                      className="w-full bg-[#040907] border border-slate-700 focus:border-emerald-400 rounded-xl px-3 py-3 text-sm text-slate-100 focus:outline-none"
                    />
                  </div>
                );
              })}
              {count > 1 && <p className="text-[10px] text-slate-500">Room ID & password will be visible on this account. Share them with your teammates.</p>}
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800">
                <span className="text-slate-400 block text-[10px]">{count > 1 ? `Fee × ${count}` : 'Entry Fee'}</span>
                {vipPct > 0 ? (
                  <span className="font-bold text-slate-100"><s className="text-slate-500 text-[10px] mr-1"><Coin />{fullPrice}</s><Coin />{total}</span>
                ) : (
                  <span className="font-bold text-slate-100">{isFree ? 'FREE' : `${total} Coins`}</span>
                )}
              </div>
              <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800"><span className="text-slate-400 block text-[10px]">Per Kill</span><span className="font-bold text-emerald-400"><Coin />{match.perKill}</span></div>
              <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800"><span className="text-slate-400 block text-[10px]">Wallet</span><span className={`font-bold ${split ? 'text-amber-400' : 'text-red-400'}`}>{split ? 'OK' : 'Low'}</span></div>
            </div>

            {vipPct > 0 && (
              <div className="text-[11px] rounded-xl border border-yellow-400/50 bg-yellow-500/10 text-yellow-200 px-3 py-2 font-semibold">👑 VIP discount {vipPct}% applied – you save <Coin />{Math.round((fullPrice - total) * 100) / 100}</div>
            )}

            {!isFree && (
              <div className="text-[11px] bg-[#050c0a] border border-slate-800 rounded-xl p-2.5 space-y-0.5">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Payment split</span>
                {split ? (
                  <span className="text-slate-200">
                    {[split.bonus > 0 && `${split.bonus} Coins Bonus`, split.deposit > 0 && `${split.deposit} Coins Deposit`, split.winnings > 0 && `${split.winnings} Coins Winnings`].filter(Boolean).join(' + ')}
                  </span>
                ) : (
                  <span className="text-red-300">{SHOW_MONEY ? 'Not enough balance – please deposit first.' : 'Not enough balance.'}</span>
                )}
              </div>
            )}
            <p className="text-[10px] text-slate-500 leading-relaxed">Bonus pays up to {bonusConfig.matchPct}% of the entry fee, the rest is taken from your Deposit wallet, then Winnings. If the match is cancelled you get back exactly what you paid, into the same wallets.</p>
          </div>

          <div className="px-4 pt-3 pb-5 border-t border-emerald-950 bg-[#0a1411]">
            <button type="submit" disabled={busy || picked.some((n) => (names[n] || '').trim().length < 2)} className="w-full bg-gradient-to-r from-[#10e5a5] to-[#00d4f0] disabled:opacity-60 text-slate-950 font-black py-3.5 rounded-2xl shadow-[0_0_15px_rgba(16,229,165,0.4)] text-sm uppercase tracking-wider active:scale-[0.98] transition-all flex items-center justify-center gap-2">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{busy ? 'Registering…' : !isFree ? `Pay ${total} Coins & Join ${count} ${count === 1 ? 'Slot' : 'Slots'}` : 'Join (Free)'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
