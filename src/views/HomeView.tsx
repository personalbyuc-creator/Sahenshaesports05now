import React, { useState } from 'react';
import { DollarSign, Trophy, Wallet, Headphones, ShieldCheck, Zap, ChevronRight, Gamepad2, Swords, Flame } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const HomeView: React.FC = () => {
  const { navigateTo, matches, userJoinedMatchIds, games } = useApp();
  const [contestFilter, setContestFilter] = useState<'upcoming' | 'ongoing' | 'results'>('upcoming');

  // Only matches the player actually joined (previously Ongoing/Results showed everyone's matches)
  const registeredMatches = matches.filter((m) => userJoinedMatchIds.includes(m.id) && m.status === contestFilter);

  return (
    <div className="flex-1 flex flex-col px-4 pt-4 pb-28 space-y-6 select-none">
      {/* 4 Circular Action Buttons matching Page 4 */}
      <div className="grid grid-cols-4 gap-2 pt-1">
        {/* 1. Earn */}
        <button
          onClick={() => navigateTo('earn')}
          className="flex flex-col items-center group active:scale-95 transition-all"
        >
          <div className="w-14 h-14 rounded-full bg-[#0a1512] border-2 border-emerald-500/80 flex items-center justify-center text-emerald-400 group-hover:border-emerald-300 group-hover:shadow-[0_0_15px_rgba(16,185,129,0.5)] transition-all">
            <DollarSign className="w-6 h-6 stroke-[2.5]" />
          </div>
          <span className="text-xs font-semibold text-slate-200 mt-2">Earn</span>
        </button>

        {/* 2. Top Players */}
        <button
          onClick={() => navigateTo('hall_of_fame')}
          className="flex flex-col items-center group active:scale-95 transition-all"
        >
          <div className="w-14 h-14 rounded-full bg-[#0a1512] border-2 border-emerald-500/80 flex items-center justify-center text-emerald-400 group-hover:border-emerald-300 group-hover:shadow-[0_0_15px_rgba(16,185,129,0.5)] transition-all">
            <Trophy className="w-6 h-6" />
          </div>
          <span className="text-xs font-semibold text-slate-200 mt-2 whitespace-nowrap">
            Top Players
          </span>
        </button>

        {/* 3. My Wallet */}
        <button
          onClick={() => navigateTo('wallet')}
          className="flex flex-col items-center group active:scale-95 transition-all"
        >
          <div className="w-14 h-14 rounded-full bg-[#0a1512] border-2 border-teal-500/80 flex items-center justify-center text-teal-400 group-hover:border-teal-300 group-hover:shadow-[0_0_15px_rgba(20,184,166,0.5)] transition-all">
            <Wallet className="w-6 h-6" />
          </div>
          <span className="text-xs font-semibold text-slate-200 mt-2 whitespace-nowrap">
            My Wallet
          </span>
        </button>

        {/* 4. Support */}
        <button
          onClick={() => navigateTo('ai_help')}
          className="flex flex-col items-center group active:scale-95 transition-all"
        >
          <div className="w-14 h-14 rounded-full bg-[#0a1512] border-2 border-cyan-500/80 flex items-center justify-center text-cyan-400 group-hover:border-cyan-300 group-hover:shadow-[0_0_15px_rgba(6,182,212,0.5)] transition-all">
            <Headphones className="w-6 h-6" />
          </div>
          <span className="text-xs font-semibold text-slate-200 mt-2">Support</span>
        </button>
      </div>

      {/* NEW: Dedicated Free Fire Challenge Mode Banner */}
      <div
        onClick={() => navigateTo('challenge_mode' as any)}
        className="w-full rounded-2xl bg-gradient-to-r from-[#7c2d12] via-[#431407] to-[#1c1917] border-2 border-orange-500/80 p-4 cursor-pointer hover:border-orange-400 shadow-[0_0_20px_rgba(249,115,22,0.35)] active:scale-[0.98] transition-all relative overflow-hidden group"
      >
        <div className="flex items-center justify-between relative z-10">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <span className="bg-orange-500 text-slate-950 font-black text-[9px] px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1">
                <Flame className="w-3 h-3 fill-slate-950" />
                NEW MODE
              </span>
              <span className="text-[10px] text-amber-300 font-bold">
                CS • BR • Lone Wolf
              </span>
            </div>
            <h3 className="font-heading font-black text-lg text-slate-100 tracking-wide uppercase group-hover:text-orange-300 transition-colors">
              FREE FIRE CHALLENGE MODE
            </h3>
            <p className="text-[11px] text-orange-200/90 leading-tight">
              1v1, 2v2, 4v4 Instant Duels • Custom Stakes • UID Challenges
            </p>
          </div>

          <div className="w-11 h-11 rounded-2xl bg-orange-500/20 border border-orange-400/80 flex items-center justify-center text-orange-400 shrink-0 group-hover:scale-110 transition-transform">
            <Swords className="w-6 h-6" />
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-orange-500/30 flex items-center justify-between text-xs relative z-10">
          <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            Live Open Challenges Waiting
          </span>
          <span className="text-orange-300 font-bold text-xs flex items-center gap-1 group-hover:translate-x-1 transition-transform">
            <span>Enter Arena</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>

      {/* MY CONTESTS Section matching Page 4 */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <h2 className="font-heading font-bold text-lg text-slate-100 tracking-wider uppercase">
            MY CONTESTS
          </h2>
        </div>

        {/* 3 Pill Tabs */}
        <div className="grid grid-cols-3 gap-2.5">
          <button
            onClick={() => setContestFilter('upcoming')}
            className={`py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all ${
              contestFilter === 'upcoming'
                ? 'border-emerald-400 bg-emerald-950/40 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.3)]'
                : 'border-slate-800 bg-[#0a1310] text-slate-300 hover:border-slate-700'
            }`}
          >
            <span className="text-lg">⏳</span>
            <span className="text-xs font-semibold">Upcoming</span>
          </button>

          <button
            onClick={() => setContestFilter('ongoing')}
            className={`py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all ${
              contestFilter === 'ongoing'
                ? 'border-teal-400 bg-teal-950/40 text-teal-300 shadow-[0_0_12px_rgba(20,184,166,0.3)]'
                : 'border-slate-800 bg-[#0a1310] text-slate-300 hover:border-slate-700'
            }`}
          >
            <span className="text-lg">⏱️</span>
            <span className="text-xs font-semibold">Ongoing</span>
          </button>

          <button
            onClick={() => setContestFilter('results')}
            className={`py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all ${
              contestFilter === 'results'
                ? 'border-amber-400 bg-amber-950/40 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.3)]'
                : 'border-slate-800 bg-[#0a1310] text-slate-300 hover:border-slate-700'
            }`}
          >
            <Trophy className="w-4 h-4 text-slate-200" />
            <span className="text-xs font-semibold">Results</span>
          </button>
        </div>

        {/* Contest List or Quick Status */}
        {registeredMatches.length > 0 ? (
          <div className="space-y-2 pt-1">
            {registeredMatches.slice(0, 3).map((match) => (
              <div
                key={match.id}
                onClick={() => navigateTo('matches', match.gameId)}
                className="bg-[#0b1613] border border-emerald-900/50 hover:border-emerald-500/60 rounded-xl p-3 flex items-center justify-between cursor-pointer transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 uppercase">
                      {match.map} • {match.matchType}
                    </span>
                    <span className="text-xs text-slate-400">{match.scheduleTime}</span>
                  </div>
                  <h4 className="text-sm font-semibold text-slate-200 mt-1">{match.title}</h4>
                </div>
                <div className="text-right flex items-center gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Pool</span>
                    <span className="text-xs font-bold text-amber-400">₹{match.totalPrize}</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-[#08120f] border border-slate-800/80 rounded-xl p-4 text-center">
            <p className="text-xs text-slate-400">
              No registered {contestFilter} contests right now.
            </p>
            <button
              onClick={() => navigateTo('matches', 'hh')}
              className="mt-2 text-xs text-emerald-400 hover:underline font-semibold"
            >
              Explore Available Matches →
            </button>
          </div>
        )}
      </div>

      {/* ESPORT GAMES Section matching Page 4 */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Zap className="w-5 h-5 text-yellow-400 fill-yellow-400" />
          <h2 className="font-heading font-bold text-lg text-slate-100 tracking-wider uppercase">
            ESPORT GAMES
          </h2>
        </div>

        {/* Game Cards Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {/* Card 1: exact "150 × 150 hh" card from Page 4 */}
          <div
            onClick={() => navigateTo('matches', 'hh')}
            className="group cursor-pointer flex flex-col items-start active:scale-95 transition-all"
          >
            <div className="w-full aspect-square max-w-[150px] bg-gradient-to-b from-slate-200 via-slate-100 to-slate-300 rounded-2xl flex flex-col items-center justify-center p-3 shadow-lg border border-slate-700/60 relative overflow-hidden group-hover:border-emerald-400 transition-colors">
              {/* 150 x 150 graphic placeholder text matching screenshot */}
              <div className="text-center">
                <span className="text-slate-500 font-mono text-sm font-semibold block">
                  150 × 150
                </span>
                <div className="mt-4 flex items-center justify-center gap-1 text-slate-800">
                  <Gamepad2 className="w-5 h-5" />
                  <span className="font-bold text-sm tracking-wider">hh</span>
                </div>
              </div>
            </div>
            <span className="text-sm font-bold text-slate-200 mt-2 px-1">hh</span>
          </div>

          {/* Additional games */}
          {games
            .filter((g) => g.id !== 'hh')
            .map((game) => (
              <div
                key={game.id}
                onClick={() => navigateTo('matches', game.id)}
                className="group cursor-pointer flex flex-col items-start active:scale-95 transition-all"
              >
                <div
                  className={`w-full aspect-square max-w-[150px] bg-gradient-to-b ${game.bannerColor} rounded-2xl flex flex-col items-center justify-center p-3 shadow-lg border border-emerald-900/60 relative overflow-hidden group-hover:border-emerald-400 transition-colors`}
                >
                  <Gamepad2 className="w-8 h-8 text-emerald-400 mb-2" />
                  <span className="text-xs font-bold text-center text-slate-200 px-1">
                    {game.thumbnail}
                  </span>
                  <span className="text-[10px] text-emerald-400 font-mono mt-1">
                    {game.activeMatches} Matches
                  </span>
                </div>
                <span className="text-sm font-bold text-slate-200 mt-2 px-1 truncate w-full">
                  {game.name}
                </span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
