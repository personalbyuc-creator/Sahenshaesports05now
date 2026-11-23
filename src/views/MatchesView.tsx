import React, { useState, useEffect } from 'react';
import { Frown, Award, Clock, Users, XCircle, RotateCcw, ChevronRight } from 'lucide-react';
import { HomeBanners } from '../components/HomeBanners';
import { useApp } from '../context/AppContext';
import { TopBar } from '../components/TopBar';
import { RoomPanel, ResultsPanel, JoinModal } from '../components/MatchParts';
import { scheduleLabel, relativeTime } from '../utils/format';
import { PrizeArrow, PrizePanel, prizePoolText } from '../components/PrizeBreakdown';
import { Coin } from '../components/Coin';

const useNow = (ms = 30000) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
};

export const MatchesView: React.FC = () => {
  const [openPrize, setOpenPrize] = useState<string | null>(null);
  const { matches, selectedGameId, joinMatch, myMatches, totalBalance, games, openMatch } = useApp();
  const now = useNow();
  const [tab, setTab] = useState<'Upcoming' | 'Ongoing' | 'Results'>('Upcoming');
  const [joiningMatchId, setJoiningMatchId] = useState<string | null>(null);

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

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#060b09] pb-24 select-none">
      <TopBar title={`${(game?.name || selectedGameId).toUpperCase()} MATCHES`} showBack />
      <HomeBanners section="matches" className="mx-4 mt-3" />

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
                  onClick={() => openMatch(match.id)}
                  className={`relative overflow-hidden rounded-2xl border p-4 shadow-lg transition-all cursor-pointer active:scale-[0.99] ${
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

                  {match.image && (
                    <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-800/80 bg-black/40">
                      <img src={match.image} alt="" loading="lazy" className="w-full h-32 object-cover" onError={(e) => ((e.currentTarget.parentElement as HTMLElement).style.display = 'none')} />
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-800/80 text-center">
                    <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800">
                      <span className="text-[9px] text-slate-400 uppercase font-semibold block">Entry</span>
                      <span className="font-black text-slate-100 text-sm">{match.entryFee > 0 ? `${match.entryFee} Coins` : 'FREE'}</span>
                    </div>
                    <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800">
                      <span className="text-[9px] text-slate-400 uppercase font-semibold block">Per Kill</span>
                      <span className="font-black text-emerald-400 text-sm"><Coin />{match.perKill}</span>
                    </div>
                    <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800">
                      <span className="text-[9px] text-slate-400 uppercase font-semibold block">Prize Pool</span>
                      <span className="font-black text-amber-400 text-sm">{prizePoolText(match)}<PrizeArrow match={match} open={openPrize === match.id} onToggle={() => setOpenPrize(openPrize === match.id ? null : match.id)} /></span>
                    </div>
                  </div>
                  {openPrize === match.id && <PrizePanel match={match} />}

                  {cancelled ? (
                    <div className="mt-3 rounded-xl border border-red-500/30 bg-red-950/30 px-3 py-2.5 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 text-red-300 font-bold"><XCircle className="w-4 h-4" /> Match cancelled</div>
                      {match.cancelReason && <p className="text-slate-400">{match.cancelReason}</p>}
                      {wasRefunded && (
                        <p className="text-emerald-400 font-semibold flex items-center gap-1.5"><RotateCcw className="w-3.5 h-3.5" /> Your entry fee <Coin />{mine!.fee} was refunded to the wallet(s) you paid from.</p>
                      )}
                    </div>
                  ) : (
                    <>
                      {wasRefunded && match.status !== 'results' && (
                        <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-300 font-semibold flex items-center gap-1.5">
                          <RotateCcw className="w-3.5 h-3.5" /> Refunded <Coin />{mine!.fee} – you were removed from this match.
                        </div>
                      )}
                      {match.status !== 'results' && (
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <div className="flex-1">
                            <div className="flex justify-between text-[11px] text-slate-400 mb-1 font-medium">
                              <span className="flex items-center gap-1"><Users className="w-3 h-3" /> {match.filledSlots}/{match.totalSlots}</span>
                              <span className={spotsLeft <= 5 ? 'text-red-400 font-bold' : 'text-emerald-400'}>{spotsLeft > 0 ? `${spotsLeft} slots left` : 'Full'}</span>
                            </div>
                            <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                              <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all" style={{ width: `${fill}%` }} />
                            </div>
                          </div>
                          {joinable && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (isJoined) return;
                                setJoiningMatchId(match.id);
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

                      {isJoined && (match.status === 'upcoming' || match.status === 'ongoing') && <div onClick={(e) => e.stopPropagation()}><RoomPanel match={match} /></div>}
                      <div className="mt-3 flex items-center justify-end text-[10px] font-bold text-emerald-400 uppercase tracking-wider">Rules & details <ChevronRight className="w-3.5 h-3.5" /></div>
                      {match.status === 'results' && (
                        <>
                          {match.winner && (
                            <div className="mt-3 bg-amber-950/40 border border-amber-500/40 px-3 py-2 rounded-xl flex items-center gap-2">
                              <Award className="w-5 h-5 text-amber-400" />
                              <div>
                                <span className="text-[9px] text-slate-400 uppercase block">Top Winner</span>
                                <span className="text-xs font-bold text-amber-300">{match.winner.playerName} • {match.winner.kills} kills (+<Coin />{match.winner.prizeWon})</span>
                              </div>
                            </div>
                          )}
                          <div onClick={(e) => e.stopPropagation()}><ResultsPanel match={match} mine={mine} /></div>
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
        <JoinModal match={selectedMatch} balance={totalBalance} onClose={() => setJoiningMatchId(null)} onJoin={joinMatch} />
      )}
    </div>
  );
};
