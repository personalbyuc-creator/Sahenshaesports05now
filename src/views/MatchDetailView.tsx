import React, { useState } from 'react';
import { ArrowLeft, Shield, Users, Clock, Zap, XCircle, RotateCcw, Award } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useDbValue } from '../hooks/useDb';
import { RoomPanel, ResultsPanel, JoinModal, teamSizeOf, seatLabel } from '../components/MatchParts';
import { scheduleLabel, relativeTime, toList, seatKey } from '../utils/format';
import { PrizeArrow, PrizePanel, prizePoolText } from '../components/PrizeBreakdown';
import { Coin } from '../components/Coin';

export const DEFAULT_RULES = ['Record your gameplay (POV is mandatory)', 'Hack / cheat = permanent ban', 'No emulators allowed'];

export const MatchDetailView: React.FC = () => {
  const { matches, selectedMatchId, games, myMatches, joinMatch, totalBalance, goBack } = useApp();
  const [tab, setTab] = useState<'rules' | 'members'>('rules');
  const [joining, setJoining] = useState(false);
  const [showPrize, setShowPrize] = useState(false);
  const match = matches.find((m) => m.id === selectedMatchId);
  const members = useDbValue<Record<string, { name: string; slot?: number; slots?: number[]; slotNames?: Record<string, string> }>>(match ? `matchMembers/${match.id}` : null).data;

  if (!match) {
    return (
      <div className="flex-1 min-h-screen flex flex-col items-center justify-center gap-3 bg-[#060b09] text-slate-400 text-sm">
        <p>Match not found.</p>
        <button onClick={goBack} className="text-emerald-400 font-bold">Go back</button>
      </div>
    );
  }

  const game = games.find((g) => g.id === match.gameId);
  const mine = myMatches[match.id];
  const isJoined = !!mine && (mine.status === 'joined' || mine.status === 'settled' || mine.status === 'joining');
  const wasRefunded = mine?.status === 'refunded';
  const cancelled = match.status === 'cancelled';
  const spotsLeft = match.totalSlots - match.filledSlots;
  const canJoin = match.status === 'upcoming' && !(match as any).cancelling && !isJoined && spotsLeft > 0;
  const rules = (match.rules || '').split('\n').map((r) => r.trim()).filter(Boolean);
  const shownRules = rules.length ? rules : DEFAULT_RULES;
  // one row per seat ("T1·S1  Name"), sorted by seat. Older bookings (one name for all seats) show that name on each seat.
  const size = teamSizeOf(match.matchType);
  const seatRows = toList<{ id?: string; name: string; slot?: number; slots?: number[]; slotNames?: Record<string, string> }>(members)
    .flatMap((m) => {
      const seats = m.slots?.length ? m.slots : m.slot ? [m.slot] : [];
      if (!seats.length) return [{ key: m.id || m.name, seat: 0, label: '', name: m.name }];
      return seats.map((n) => ({ key: `${m.id || m.name}-${n}`, seat: n, label: seatLabel(n, size).replace('Slot ', 'S'), name: m.slotNames?.[seatKey(n)] || m.name }));
    })
    .sort((a, b) => (a.seat || 999) - (b.seat || 999));
  const shortId = match.id.replace(/^M-/, '#').slice(0, 9);

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#060b09] pb-28 select-none">
      <div className="sticky top-0 z-30 bg-[#060b09]/95 backdrop-blur border-b border-emerald-950 px-4 py-3 flex items-center gap-3">
        <button onClick={goBack} className="w-9 h-9 rounded-xl bg-[#0a1411] border border-slate-800 flex items-center justify-center text-slate-200 active:scale-95" aria-label="Back"><ArrowLeft className="w-5 h-5" /></button>
        <div className="min-w-0 flex-1">
          <h1 className="font-heading font-bold text-base text-slate-100 truncate leading-tight">{match.title}</h1>
          <span className="text-[10px] text-slate-500 font-mono">{shortId}</span>
        </div>
        <span className="text-[10px] font-bold uppercase px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/40">{match.matchType}</span>
      </div>

      {/* hero */}
      <div className={`relative h-44 bg-gradient-to-br ${game?.bannerColor || 'from-emerald-950 to-teal-900'} overflow-hidden`}>
        {(match.image || game?.image) && <img src={match.image || game?.image} alt="" className="absolute inset-0 w-full h-full object-cover" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />}
        <div className="absolute inset-0 bg-gradient-to-t from-[#060b09] via-black/30 to-black/10" />
        <span className="absolute left-4 bottom-4 bg-emerald-500 text-slate-950 text-[11px] font-black px-3 py-1 rounded-full">{match.map}</span>
        <span className="absolute right-4 bottom-4 bg-black/60 backdrop-blur text-slate-100 text-[11px] font-mono font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-emerald-400" />
          {scheduleLabel(match.startAt, match.scheduleTime)}
        </span>
        {match.status === 'ongoing' && <span className="absolute left-4 top-4 bg-red-500 text-white text-[10px] font-black px-2.5 py-1 rounded animate-pulse">● LIVE</span>}
        {cancelled && <span className="absolute left-4 top-4 bg-red-600 text-white text-[10px] font-black px-2.5 py-1 rounded">CANCELLED</span>}
      </div>

      {/* stats */}
      <div className="grid grid-cols-3 gap-2 px-4 -mt-3 relative z-10">
        {[['Prize Pool', prizePoolText(match), 'text-amber-400'], ['Per Kill', `${match.perKill} Coins`, 'text-emerald-400'], ['Entry Fee', match.entryFee > 0 ? `${match.entryFee} Coins` : 'FREE', 'text-slate-100']].map(([l, v, c]) => (
          <div key={l} className="bg-[#0a1411] border border-emerald-900/60 rounded-2xl py-3 text-center shadow-lg">
            <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider block">{l}</span>
            <span className={`text-lg font-black font-mono ${c}`}>{v}{l === 'Prize Pool' && <PrizeArrow match={match} open={showPrize} onToggle={() => setShowPrize(!showPrize)} />}</span>
          </div>
        ))}
      </div>
      {showPrize && <div className="px-4 mt-2"><PrizePanel match={match} /></div>}

      {/* status banners */}
      <div className="px-4 mt-3 space-y-2">
        {cancelled && (
          <div className="rounded-xl border border-red-500/30 bg-red-950/30 px-3 py-2.5 text-xs space-y-1">
            <div className="flex items-center gap-1.5 text-red-300 font-bold"><XCircle className="w-4 h-4" /> Match cancelled</div>
            {match.cancelReason && <p className="text-slate-400">{match.cancelReason}</p>}
            {wasRefunded && <p className="text-emerald-400 font-semibold flex items-center gap-1.5"><RotateCcw className="w-3.5 h-3.5" /> <Coin />{mine!.fee} refunded to the wallet you paid from.</p>}
          </div>
        )}
        {match.status === 'results' && match.winner && (
          <div className="bg-amber-950/40 border border-amber-500/40 px-3 py-2 rounded-xl flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" />
            <div><span className="text-[9px] text-slate-400 uppercase block">Top Winner</span><span className="text-xs font-bold text-amber-300">{match.winner.playerName} • {match.winner.kills} kills (+<Coin />{match.winner.prizeWon})</span></div>
          </div>
        )}
        {isJoined && (match.status === 'upcoming' || match.status === 'ongoing') && <RoomPanel match={match} />}
        {match.status === 'results' && <ResultsPanel match={match} mine={mine} />}
      </div>

      {/* tabs */}
      <div className="flex border-b border-slate-800 mt-4 px-2">
        {([['rules', 'Match Rules & Info'], ['members', `Joined Members (${match.filledSlots}/${match.totalSlots})`]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`flex-1 py-3 text-[11px] font-bold uppercase tracking-wide border-b-2 transition-all ${tab === k ? 'border-emerald-400 text-emerald-300' : 'border-transparent text-slate-500'}`}>{l}</button>
        ))}
      </div>

      <div className="px-4 py-4 space-y-4">
        {tab === 'rules' ? (
          <>
            <div className="bg-[#0a1411] border border-emerald-900/50 rounded-2xl p-4">
              <h3 className="flex items-center gap-2 font-heading font-bold text-sm text-slate-100 uppercase tracking-wide mb-3"><Shield className="w-4 h-4 text-emerald-400" /> Tournament Rules</h3>
              <ul className="space-y-2">
                {shownRules.map((r, i) => (
                  <li key={i} className="flex gap-2.5 text-sm text-slate-200 leading-snug"><span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />{r}</li>
                ))}
              </ul>
            </div>
            <div className="bg-[#0a1411] border border-emerald-900/50 rounded-2xl p-4">
              <h3 className="font-heading font-bold text-sm text-slate-100 uppercase tracking-wide mb-3">Match Structure</h3>
              <div className="grid grid-cols-2 gap-2">
                {[['Mode', match.matchType], ['Version', match.perspective], ['Map', match.map], ['Category', game?.name || '-']].map(([l, v]) => (
                  <div key={l} className="bg-[#050c0a] border border-slate-800 rounded-xl px-3 py-2.5">
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">{l}</span>
                    <span className="text-sm font-bold text-slate-100 block truncate">{v}</span>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-slate-500 text-center">{relativeTime(match.startAt || Date.now())}{match.startAt && match.status === 'upcoming' ? ' • joining closes when the match starts' : ''}</p>
          </>
        ) : (
          <div className="bg-[#0a1411] border border-emerald-900/50 rounded-2xl p-3">
            {seatRows.length === 0 ? (
              <p className="text-center text-xs text-slate-500 py-8 flex flex-col items-center gap-2"><Users className="w-8 h-8 text-slate-700" />No members have joined yet. Be the first!</p>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {seatRows.map((r, i) => (
                  <div key={r.key} className="flex items-center gap-3 py-2 px-1">
                    <span className="w-14 shrink-0 h-7 whitespace-nowrap rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-black flex items-center justify-center">{r.label || i + 1}</span>
                    <span className="text-sm font-semibold text-slate-100 truncate min-w-0">{r.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* sticky action */}
      {(match.status === 'upcoming' || isJoined) && !cancelled && (
        <div className="fixed bottom-0 left-0 right-0 z-40 flex justify-center pointer-events-none">
          <div className="w-full max-w-md px-4 pb-6 pt-3 bg-gradient-to-t from-[#060b09] via-[#060b09]/95 to-transparent pointer-events-auto">
            {isJoined ? (
              <div className="w-full text-center py-3.5 rounded-2xl font-bold text-sm bg-emerald-950 text-emerald-300 border border-emerald-500/40">You are registered ✓{(mine as any)?.slots?.length ? ` • ${(mine as any).slots.map((n: number) => seatLabel(n, teamSizeOf(match.matchType))).join(', ')}` : mine?.slot ? ` • Slot ${mine.slot}` : ''}</div>
            ) : canJoin ? (
              <button onClick={() => setJoining(true)} className="w-full py-3.5 rounded-2xl font-bold text-sm uppercase tracking-wider bg-gradient-to-r from-[#10e5a5] to-[#00d4f0] text-slate-950 shadow-[0_0_20px_rgba(16,229,165,0.4)] active:scale-[0.98] flex items-center justify-center gap-2">
                <Zap className="w-4 h-4" /> Select slot &amp; join {match.entryFee > 0 ? `(${match.entryFee} Coins)` : '(Free)'}
              </button>
            ) : (
              <div className="w-full text-center py-3.5 rounded-2xl font-bold text-sm bg-slate-900 text-slate-500 border border-slate-800">{spotsLeft <= 0 ? 'Match is full' : 'Registration closed'}</div>
            )}
          </div>
        </div>
      )}
      {joining && <JoinModal match={match} balance={totalBalance} onClose={() => setJoining(false)} onJoin={joinMatch} />}
    </div>
  );
};
