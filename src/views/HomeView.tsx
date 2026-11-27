import React, { useState } from 'react';
import { prizePoolText } from '../components/PrizeBreakdown';
import { DollarSign, Trophy, Wallet, MessagesSquare, Headphones, ShieldCheck, Zap, ChevronRight, Gamepad2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useChat } from '../context/ChatContext';
import { HomeBanners } from '../components/HomeBanners';

export const HomeView: React.FC = () => {
  const { navigateTo, matches, userJoinedMatchIds, games, socialLinks } = useApp();
  const { badge } = useChat();
  const supportUrl = socialLinks.filter((l) => l.active !== false && l.kind === 'support').sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0]?.url || 'https://t.me/sahenshaesports05';
  const [contestFilter, setContestFilter] = useState<'upcoming' | 'ongoing' | 'results'>('upcoming');

  // Only matches the player actually joined (previously Ongoing/Results showed everyone's matches)
  const registeredMatches = matches.filter((m) => userJoinedMatchIds.includes(m.id) && m.status === contestFilter);

  return (
    <div className="flex-1 flex flex-col px-4 pt-4 pb-28 space-y-6 select-none">
      {/* Auto-sliding banners (admin: Banners tab) */}
      <HomeBanners />

      {/* 4 Circular Action Buttons matching Page 4 */}
      <div className="grid grid-cols-5 gap-1.5 pt-1">
        {/* 1. Earn */}
        <button
          onClick={() => navigateTo('earn')}
          className="flex flex-col items-center group active:scale-95 transition-all"
        >
          <div className="w-14 h-14 rounded-full bg-[#0a1512] border-2 border-emerald-500/80 flex items-center justify-center text-emerald-400 group-hover:border-emerald-300 group-hover:shadow-[0_0_15px_rgba(16,185,129,0.5)] transition-all">
            <DollarSign className="w-6 h-6 stroke-[2.5]" />
          </div>
          <span className="text-[11px] font-semibold text-slate-200 mt-2">Earn</span>
        </button>

        {/* 2. Top Players */}
        <button
          onClick={() => navigateTo('hall_of_fame')}
          className="flex flex-col items-center group active:scale-95 transition-all"
        >
          <div className="w-14 h-14 rounded-full bg-[#0a1512] border-2 border-emerald-500/80 flex items-center justify-center text-emerald-400 group-hover:border-emerald-300 group-hover:shadow-[0_0_15px_rgba(16,185,129,0.5)] transition-all">
            <Trophy className="w-6 h-6" />
          </div>
          <span className="text-[11px] font-semibold text-slate-200 mt-2 whitespace-nowrap">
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
          <span className="text-[11px] font-semibold text-slate-200 mt-2 whitespace-nowrap">
            My Wallet
          </span>
        </button>

        {/* 4. Live Chat (next to My Wallet) */}
        <button
          onClick={() => navigateTo('live_chat')}
          aria-label={badge > 0 ? `Live Chat (${badge} new)` : 'Live Chat'}
          className="flex flex-col items-center group active:scale-95 transition-all"
        >
          <div className="relative w-14 h-14 rounded-full bg-[#0a1512] border-2 border-emerald-500/80 flex items-center justify-center text-emerald-400 group-hover:border-emerald-300 group-hover:shadow-[0_0_15px_rgba(16,185,129,0.5)] transition-all">
            <MessagesSquare className="w-6 h-6" />
            {badge > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-red-600 text-white rounded-full text-[10px] font-bold flex items-center justify-center border-2 border-[#07100d] shadow-[0_0_8px_rgba(220,38,38,0.8)]">
                {badge > 9 ? '9+' : badge}
              </span>
            )}
          </div>
          <span className="text-[11px] font-semibold text-slate-200 mt-2 whitespace-nowrap">Live Chat</span>
        </button>

        {/* 5. Support (first active support link from Admin → Links) */}
        <a
          href={supportUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-col items-center group active:scale-95 transition-all"
        >
          <div className="w-14 h-14 rounded-full bg-[#0a1512] border-2 border-cyan-500/80 flex items-center justify-center text-cyan-400 group-hover:border-cyan-300 group-hover:shadow-[0_0_15px_rgba(6,182,212,0.5)] transition-all">
            <Headphones className="w-6 h-6" />
          </div>
          <span className="text-[11px] font-semibold text-slate-200 mt-2">Support</span>
        </a>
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
                    <span className="text-xs font-bold text-amber-400">{prizePoolText(match)}</span>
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
              onClick={() => navigateTo('matches', games[0]?.id || '')}
              className="mt-2 text-xs text-emerald-400 hover:underline font-semibold"
            >
              Explore Available Matches →
            </button>
          </div>
        )}
      </div>

      {/* SAHENSHA GRAND LEAGUE (Solo • Duo • Squad) */}
      <button
        onClick={() => navigateTo('grand_league')}
        className="w-full rounded-xl border border-[#2f5db0] bg-gradient-to-br from-[#1b3a6b] to-[#112248] px-4 py-2.5 text-left active:scale-[0.98] transition-transform"
      >
        <span className="block font-black text-sm text-white tracking-wide">SAHENSHA GRAND LEAGUE</span>
        <span className="block text-[11px] text-blue-100/90">SOLO • DUO • SQUAD</span>
      </button>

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
          {/* Every category comes from the database (admin edits/deletes/reorders them live) */}
          {games.map((game) => (
            <div
              key={game.id}
              onClick={() => navigateTo('matches', game.id)}
              className="group cursor-pointer flex flex-col items-start active:scale-95 transition-all"
            >
              <div
                className={`w-full aspect-square max-w-[150px] bg-gradient-to-b ${game.bannerColor} rounded-2xl flex flex-col items-center justify-center p-3 shadow-lg border border-emerald-900/60 relative overflow-hidden group-hover:border-emerald-400 transition-colors`}
              >
                {game.image ? (
                  <>
                    <img src={game.image} alt={game.name} loading="lazy" className="absolute inset-0 w-full h-full object-cover" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                    <span className="absolute bottom-2 left-2 right-2 text-[10px] text-emerald-300 font-mono font-bold text-center drop-shadow">
                      {game.activeMatches} Matches
                    </span>
                  </>
                ) : (
                  <>
                    <Gamepad2 className="w-8 h-8 text-emerald-400 mb-2" />
                    <span className="text-xs font-bold text-center text-slate-200 px-1">{game.thumbnail}</span>
                    <span className="text-[10px] text-emerald-400 font-mono mt-1">{game.activeMatches} Matches</span>
                  </>
                )}
              </div>
              <span className="text-sm font-bold text-slate-200 mt-2 px-1 truncate w-full">{game.name}</span>
            </div>
          ))}
          {games.length === 0 && (
            <div className="col-span-2 sm:col-span-3 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-2xl py-8">
              No game categories yet. Please check back soon!
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
