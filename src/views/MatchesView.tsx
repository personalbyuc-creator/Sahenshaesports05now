import React, { useState, useEffect } from 'react';
import { Frown, Award, Key, Copy, Check, Clock, Users, Swords, Trophy, XCircle, RotateCcw, ChevronDown, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TopBar } from '../components/TopBar';
import { useDbValue } from '../hooks/useDb';
import { Match, MatchRoom, MatchResultRow, MyMatchEntry } from '../types';
import { scheduleLabel, relativeTime } from '../utils/format';

const useNow = (ms = 30000) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
};

const CopyChip: React.FC<{ label: string; value: string }> = ({ label, value }) => {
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
const RoomPanel: React.FC<{ match: Match }> = ({ match }) => {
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

const ResultsPanel: React.FC<{ match: Match; mine?: MyMatchEntry }> = ({ match, mine }) => {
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
          <span className={`font-black font-mono ${mine.prize ? 'text-emerald-400' : 'text-slate-400'}`}>
            {mine.prize ? `+₹${mine.prize}` : '₹0'}
          </span>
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

export const MatchesView: React.FC = () => {
  const { matches, selectedGameId, joinMatch, myMatches, totalBalance, games } = useApp();
  const now = useNow();
  const [tab, setTab] = useState<'Upcoming' | 'Ongoing' | 'Results'>('Upcoming');
  const [joiningMatchId, setJoiningMatchId] = useState<string | null>(null);
  const [inGameName, setInGameName] = useState('');
  const [inGameId, setInGameId] = useState('');
  const [joinMsg, setJoinMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const game = games.find((g) => g.id === selectedGameId);
  const gameMatches = matches.filter((m) => m.gameId === selectedGameId);
  const filteredMatches = gameMatches.filter((m) =>
    tab === 'Upcoming' ? m.status === 'upcoming' : tab === 'Ongoing' ? m.status === 'ongoing' : m.status === 'results' || m.status === 'cancelled'
  );
  const counts = {
    Upcoming: gameMatches.filter((m) => m.status === 'upcoming').length,
    Ongoing: gameMatches.filter((m) => m.status === 'ongoing').length,
    Results: gameMatches.filter((m) => m.status === 'results' || m.status === 'cancelled').length,
  };
  const selectedMatch = matches.find((m) => m.id === joiningMatchId);

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joiningMatchId || busy) return;
    setBusy(true);
    setJoinMsg(null);
    const res = await joinMatch(joiningMatchId, inGameName, inGameId);
    setBusy(false);
    setJoinMsg({ text: res.message, error: !res.success });
    if (res.success) {
      setTimeout(() => {
        setJoiningMatchId(null);
        setJoinMsg(null);
      }, 1200);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#060b09] pb-24 select-none">
      <TopBar title={`${(game?.name || selectedGameId).toUpperCase()} MATCHES`} showBack />

      <div className="px-4 pt-3 pb-2">
        <div className="flex bg-[#0a1411] border border-slate-800 rounded-2xl p-1 gap-1">
          {(['Upcoming', 'Ongoing', 'Results'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                tab === t ? 'bg-[#10e5a5] text-slate-950 shadow-[0_0_12px_rgba(16,229,165,0.4)]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t}
              {counts[t] > 0 && (
                <span className={`text-[10px] px-1.5 rounded-full font-black ${tab === t ? 'bg-slate-950/20' : 'bg-slate-800 text-slate-300'}`}>{counts[t]}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 px-4 py-3 flex flex-col">
        {filteredMatches.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-center">
            <div className="w-20 h-20 rounded-full border-2 border-slate-600/70 flex items-center justify-center text-slate-400 mb-5">
              <Frown className="w-11 h-11 stroke-[1.8]" />
            </div>
            <p className="text-slate-300 font-medium text-sm">No {tab.toLowerCase()} matches right now.</p>
            <button
              onClick={() => setTab(tab === 'Upcoming' ? 'Ongoing' : 'Upcoming')}
              className="mt-6 text-xs text-emerald-400 font-semibold px-4 py-2 rounded-xl bg-emerald-950/40 border border-emerald-500/30 hover:border-emerald-400"
            >
              Check Other Matches
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredMatches.map((match) => {
              const mine = myMatches[match.id];
              const isJoined = !!mine && (mine.status === 'joined' || mine.status === 'settled' || mine.status === 'joining');
              const wasRefunded = mine?.status === 'refunded';
              const spotsLeft = match.totalSlots - match.filledSlots;
              const fill = Math.min(100, Math.round((match.filledSlots / Math.max(1, match.totalSlots)) * 100));
              const cancelled = match.status === 'cancelled';
              const joinable = match.status === 'upcoming' && !(match as any).cancelling;

              return (
                <div
                  key={match.id}
                  className={`relative overflow-hidden rounded-2xl border p-4 shadow-lg transition-all ${
                    cancelled ? 'bg-[#120a0a] border-red-900/40' : isJoined ? 'bg-gradient-to-b from-[#0b1d17] to-[#091512] border-emerald-500/50' : 'bg-[#091512] border-emerald-900/50 hover:border-emerald-500/40'
                  }`}
                >
                  {isJoined && !cancelled && (
                    <div className="absolute top-0 right-0 bg-emerald-500 text-slate-950 text-[9px] font-black px-3 py-0.5 rounded-bl-xl tracking-wider">REGISTERED</div>
                  )}

                  <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                    <span className="bg-emerald-500/20 text-emerald-300 font-bold px-2 py-0.5 rounded uppercase">{match.map}</span>
                    <span className="bg-slate-800 text-slate-300 font-semibold px-2 py-0.5 rounded uppercase">{match.matchType}</span>
                    <span className="bg-slate-800 text-slate-300 font-semibold px-2 py-0.5 rounded uppercase">{match.perspective}</span>
                    {match.status === 'ongoing' && <span className="bg-red-500 text-white font-black px-2 py-0.5 rounded animate-pulse">● LIVE</span>}
                    {cancelled && <span className="bg-red-500/20 text-red-300 font-black px-2 py-0.5 rounded">CANCELLED</span>}
                  </div>

                  <h3 className="font-heading font-bold text-lg text-slate-100 mt-2 leading-tight">{match.title}</h3>
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium mt-0.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{scheduleLabel(match.startAt, match.scheduleTime, now)}</span>
                    {match.startAt && match.status === 'upcoming' && <span className="text-slate-500">• {relativeTime(match.startAt, now)}</span>}
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-800/80 text-center">
                    <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800">
                      <span className="text-[9px] text-slate-400 uppercase font-semibold block">Entry</span>
                      <span className="font-black text-slate-100 text-sm">{match.entryFee > 0 ? `₹${match.entryFee}` : 'FREE'}</span>
                    </div>
                    <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800">
                      <span className="text-[9px] text-slate-400 uppercase font-semibold block">Per Kill</span>
                      <span className="font-black text-emerald-400 text-sm">₹{match.perKill}</span>
                    </div>
                    <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800">
                      <span className="text-[9px] text-slate-400 uppercase font-semibold block">Prize Pool</span>
                      <span className="font-black text-amber-400 text-sm">₹{match.totalPrize}</span>
                    </div>
                  </div>

                  {cancelled ? (
                    <div className="mt-3 rounded-xl border border-red-500/30 bg-red-950/30 px-3 py-2.5 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 text-red-300 font-bold"><XCircle className="w-4 h-4" /> Match cancelled</div>
                      {match.cancelReason && <p className="text-slate-400">{match.cancelReason}</p>}
                      {wasRefunded && (
                        <p className="text-emerald-400 font-semibold flex items-center gap-1.5"><RotateCcw className="w-3.5 h-3.5" /> Your entry fee ₹{mine!.fee} was refunded to the wallet(s) you paid from.</p>
                      )}
                    </div>
                  ) : (
                    <>
                      {wasRefunded && match.status !== 'results' && (
                        <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-300 font-semibold flex items-center gap-1.5">
                          <RotateCcw className="w-3.5 h-3.5" /> Refunded ₹{mine!.fee} – you were removed from this match.
                        </div>
                      )}
                      {match.status !== 'results' && (
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <div className="flex-1">
                            <div className="flex justify-between text-[11px] text-slate-400 mb-1 font-medium">
                              <span className="flex items-center gap-1"><Users className="w-3 h-3" /> {match.filledSlots}/{match.totalSlots}</span>
                              <span className={spotsLeft <= 5 ? 'text-red-400 font-bold' : 'text-emerald-400'}>{spotsLeft > 0 ? `${spotsLeft} spots left` : 'Full'}</span>
                            </div>
                            <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                              <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all" style={{ width: `${fill}%` }} />
                            </div>
                          </div>
                          {joinable && (
                            <button
                              onClick={() => {
                                if (isJoined) return;
                                setJoiningMatchId(match.id);
                                setJoinMsg(null);
                              }}
                              disabled={isJoined || spotsLeft <= 0}
                              className={`px-5 py-2.5 rounded-xl font-bold text-xs tracking-wider uppercase transition-all ${
                                isJoined
                                  ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40 cursor-default'
                                  : spotsLeft <= 0
                                  ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                  : 'bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 shadow-[0_0_15px_rgba(16,229,165,0.4)] active:scale-95'
                              }`}
                            >
                              {isJoined ? 'Joined ✓' : spotsLeft <= 0 ? 'Full' : wasRefunded ? 'Join Again' : 'Join'}
                            </button>
                          )}
                        </div>
                      )}

                      {isJoined && (match.status === 'upcoming' || match.status === 'ongoing') && <RoomPanel match={match} />}
                      {match.status === 'results' && (
                        <>
                          {match.winner && (
                            <div className="mt-3 bg-amber-950/40 border border-amber-500/40 px-3 py-2 rounded-xl flex items-center gap-2">
                              <Award className="w-5 h-5 text-amber-400" />
                              <div>
                                <span className="text-[9px] text-slate-400 uppercase block">Top Winner</span>
                                <span className="text-xs font-bold text-amber-300">{match.winner.playerName} • {match.winner.kills} kills (+₹{match.winner.prizeWon})</span>
                              </div>
                            </div>
                          )}
                          <ResultsPanel match={match} mine={mine} />
                        </>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {joiningMatchId && selectedMatch && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-sm bg-[#091512] border border-emerald-500/50 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-start border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-emerald-400 flex items-center gap-1"><Swords className="w-3 h-3" /> Register for tournament</span>
                <h3 className="font-heading font-bold text-lg text-slate-100 leading-tight">{selectedMatch.title}</h3>
              </div>
              <button onClick={() => setJoiningMatchId(null)} className="text-slate-400 hover:text-slate-100 text-lg font-bold p-1">✕</button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800"><span className="text-slate-400 block text-[10px]">Entry Fee</span><span className="font-bold text-slate-100">₹{selectedMatch.entryFee}</span></div>
              <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800"><span className="text-slate-400 block text-[10px]">Per Kill</span><span className="font-bold text-emerald-400">₹{selectedMatch.perKill}</span></div>
              <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800"><span className="text-slate-400 block text-[10px]">Your Balance</span><span className={`font-bold ${totalBalance >= selectedMatch.entryFee ? 'text-amber-400' : 'text-red-400'}`}>₹{totalBalance}</span></div>
            </div>

            <form onSubmit={handleJoinSubmit} className="space-y-3">
              {joinMsg && (
                <div className={`text-xs p-2.5 rounded-xl border text-center ${joinMsg.error ? 'bg-red-950/60 border-red-500/50 text-red-300' : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'}`}>{joinMsg.text}</div>
              )}
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1 uppercase">In-Game Player Name</label>
                <input type="text" required placeholder="e.g. MortalGamer77" value={inGameName} onChange={(e) => setInGameName(e.target.value)} className="w-full bg-[#040907] border border-slate-700 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-sm text-slate-100 focus:outline-none" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1 uppercase">In-Game Character UID</label>
                <input type="text" inputMode="numeric" required placeholder="e.g. 5189204910" value={inGameId} onChange={(e) => setInGameId(e.target.value)} className="w-full bg-[#040907] border border-slate-700 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-sm text-slate-100 font-mono focus:outline-none" />
              </div>
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Entry fee is taken from Bonus (max 25%) → Deposit → Winnings. If the match is cancelled you get back exactly what you paid, into the same wallets.
              </p>
              <button type="submit" disabled={busy} className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] disabled:opacity-60 text-slate-950 font-bold py-3 rounded-xl shadow-[0_0_15px_rgba(16,229,165,0.4)] text-sm active:scale-95 transition-all flex items-center justify-center gap-2">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{busy ? 'Registering…' : `Pay ₹${selectedMatch.entryFee} & Confirm`}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
