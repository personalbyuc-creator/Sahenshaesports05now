import React, { useMemo, useState } from 'react';
import {
  Trophy,
  Star,
  Gamepad2,
  DollarSign,
  Flame,
  Users,
  Calendar,
  ChevronRight,
  Medal,
  Award,
  Crown,
} from 'lucide-react';
import { HomeBanners } from '../components/HomeBanners';
import { useApp } from '../context/AppContext';
import { useDbValue } from '../hooks/useDb';
import { vipStatus } from '../utils/format';
import { LeaderboardPlayer, MatchResultRow } from '../types';

export const HallOfFameView: React.FC = () => {
  const { user, matches, firebaseUser, vipActive } = useApp();
  // public photo + VIP state of every player (written by the server, see api/vip/sync)
  const publicProfiles = useDbValue<Record<string, { avatarUrl?: string; isVip?: boolean; vipDaysLeft?: number; vipUntil?: number }>>('publicProfiles').data || {};
  const extra = (uid: string): { avatarUrl?: string; isVip: boolean } =>
    uid === firebaseUser?.uid
      ? { avatarUrl: user?.avatarUrl || undefined, isVip: vipActive }
      : { avatarUrl: publicProfiles[uid]?.avatarUrl || undefined, isVip: vipStatus(publicProfiles[uid]).active };
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showRewardsModal, setShowRewardsModal] = useState(false);

  // ---- REAL leaderboard data ----
  // Everything below is built from declared match results (public) – no fake / sample players.
  const GRADIENTS = [
    'from-purple-600 to-indigo-600',
    'from-amber-500 to-red-600',
    'from-cyan-500 to-blue-600',
    'from-emerald-500 to-teal-600',
    'from-pink-500 to-rose-600',
    'from-yellow-500 to-amber-600',
  ];
  const gradFor = (key: string) => GRADIENTS[Array.from(key).reduce((h, c) => h + c.charCodeAt(0), 0) % GRADIENTS.length];
  const myUid = firebaseUser?.uid || '';

  const stats = useMemo(() => {
    type Row = { uid: string; name: string; matches: number; wins: number; earned: number; weekly: number };
    const map: Record<string, Row> = {};
    const weekAgo = Date.now() - 7 * 86400000;
    for (const m of matches) {
      if (m.status !== 'results' || !m.results) continue;
      const rows = (Array.isArray(m.results) ? m.results : Object.values(m.results)) as MatchResultRow[];
      const when = m.resultsAt || m.startAt || 0;
      for (const r of rows) {
        if (!r || !r.uid) continue;
        const row = (map[r.uid] ||= { uid: r.uid, name: r.inGameName || 'Player', matches: 0, wins: 0, earned: 0, weekly: 0 });
        const prize = Number(r.prize) || 0;
        row.matches += 1;
        if (prize > 0) row.wins += 1;
        row.earned += prize;
        if (when >= weekAgo) row.weekly += prize;
        if (r.inGameName) row.name = r.inGameName;
      }
    }
    return Object.values(map);
  }, [matches]);

  const build = (
    label: string,
    value: (r: (typeof stats)[number]) => number,
    format: (n: number) => string,
    myFallback?: { value: number; text: string }
  ): LeaderboardPlayer[] => {
    const ranked = stats.filter((r) => value(r) > 0).sort((a, b) => value(b) - value(a));
    const top: LeaderboardPlayer[] = ranked.slice(0, 20).map((r, i) => ({
      rank: i + 1,
      name: r.uid === myUid ? user?.name || r.name : r.name,
      metric: label,
      metricValue: format(value(r)),
      avatarBg: gradFor(r.uid),
      isCurrentUser: r.uid === myUid,
      ...extra(r.uid),
    }));
    if (myUid && !top.some((p) => p.isCurrentUser)) {
      const idx = ranked.findIndex((r) => r.uid === myUid);
      if (idx >= 0) {
        top.push({ rank: idx + 1, name: user?.name || 'You', metric: label, metricValue: format(value(ranked[idx])), avatarBg: gradFor(myUid), isCurrentUser: true, ...extra(myUid) });
      } else if (myFallback) {
        top.push({ rank: 0, name: user?.name || 'You', metric: label, metricValue: myFallback.text, avatarBg: gradFor(myUid), isCurrentUser: true, ...extra(myUid) });
      }
    }
    return top;
  };

  const xpOf = (r: { matches: number; wins: number }) => r.matches * 10 + r.wins * 20;
  const inr = (n: number) => `₹${Math.round(n * 100) / 100}`;

  const leaderboardsData: Record<string, LeaderboardPlayer[]> = {
    'TOP LEVELS': build('Level', (r) => xpOf(r), (n) => `Level ${1 + Math.floor(n / 50)}`),
    'MOST MATCHES': build('Matches', (r) => r.matches, (n) => `${n} Played`),
    'TOP EARNINGS': build('Earnings', (r) => r.earned, inr),
    // Login streak and referral counts are private per player – only your own real value can be shown.
    'LOGIN STREAK': user && user.loginStreak > 0 ? [{ rank: 0, name: user.name, metric: 'Streak', metricValue: `${user.loginStreak} Days`, avatarBg: gradFor(myUid), isCurrentUser: true, ...extra(myUid) }] : [],
    'TOP REFERRALS': user && user.friendsInvited > 0 ? [{ rank: 0, name: user.name, metric: 'Referrals', metricValue: `${user.friendsInvited} Friends`, avatarBg: gradFor(myUid), isCurrentUser: true, ...extra(myUid) }] : [],
    'WEEKLY LEADERBOARD': build('Weekly', (r) => r.weekly, inr),
    'OVERALL LEADERBOARD': build('All-Time', (r) => r.earned, inr),
  };

  return (
    <div className="flex-1 flex flex-col px-4 pt-4 pb-28 space-y-5 select-none">
      <HomeBanners section="hall_of_fame" className="" />
      {/* Big Golden Trophy and Header matching Page 6 */}
      <div className="flex flex-col items-center justify-center text-center pt-2">
        <div className="w-16 h-16 rounded-full bg-yellow-500/10 flex items-center justify-center mb-2">
          <Trophy className="w-12 h-12 text-[#eab308] fill-[#eab308] drop-shadow-[0_0_15px_rgba(234,179,8,0.7)]" />
        </div>
        <h1 className="font-heading font-black text-2xl tracking-widest text-slate-100 uppercase">
          HALL OF FAME
        </h1>
      </div>

      {/* 4 Cards Grid matching Page 6 & 7 */}
      <div className="grid grid-cols-2 gap-3">
        {/* 1. TOP LEVELS (Cyan border) */}
        <button
          onClick={() => setSelectedCategory('TOP LEVELS')}
          className="bg-[#091512] hover:bg-[#0d1d19] border-2 border-cyan-400/90 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-[0_0_12px_rgba(34,211,238,0.2)] active:scale-95 transition-all"
        >
          <Star className="w-8 h-8 text-cyan-400 fill-cyan-400 mb-2" />
          <span className="font-heading font-bold text-xs tracking-wider text-slate-100 uppercase">
            TOP LEVELS
          </span>
        </button>

        {/* 2. MOST MATCHES (Green border) */}
        <button
          onClick={() => setSelectedCategory('MOST MATCHES')}
          className="bg-[#091512] hover:bg-[#0d1d19] border-2 border-emerald-400/90 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-[0_0_12px_rgba(52,211,153,0.2)] active:scale-95 transition-all"
        >
          <Gamepad2 className="w-8 h-8 text-emerald-400 mb-2" />
          <span className="font-heading font-bold text-xs tracking-wider text-slate-100 uppercase">
            MOST MATCHES
          </span>
        </button>

        {/* 3. TOP EARNINGS (Yellow border) */}
        <button
          onClick={() => setSelectedCategory('TOP EARNINGS')}
          className="bg-[#091512] hover:bg-[#0d1d19] border-2 border-yellow-400/90 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-[0_0_12px_rgba(250,204,21,0.2)] active:scale-95 transition-all"
        >
          <div className="flex items-center justify-center mb-2">
            <span className="text-2xl text-yellow-400 font-bold">💵</span>
          </div>
          <span className="font-heading font-bold text-xs tracking-wider text-slate-100 uppercase">
            TOP EARNINGS
          </span>
        </button>

        {/* 4. LOGIN STREAK (Red border) */}
        <button
          onClick={() => setSelectedCategory('LOGIN STREAK')}
          className="bg-[#091512] hover:bg-[#0d1d19] border-2 border-red-500/90 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-[0_0_12px_rgba(239,68,68,0.2)] active:scale-95 transition-all"
        >
          <Flame className="w-8 h-8 text-red-500 fill-red-500 mb-2" />
          <span className="font-heading font-bold text-xs tracking-wider text-slate-100 uppercase">
            LOGIN STREAK
          </span>
        </button>
      </div>

      {/* TOP REFERRALS Full Width Card (Cyan border) */}
      <button
        onClick={() => setSelectedCategory('TOP REFERRALS')}
        className="w-full bg-[#091512] hover:bg-[#0d1d19] border-2 border-cyan-400/90 rounded-2xl py-4 px-6 flex flex-col items-center justify-center text-center shadow-[0_0_12px_rgba(34,211,238,0.2)] active:scale-95 transition-all"
      >
        <Users className="w-8 h-8 text-cyan-400 fill-cyan-400 mb-2" />
        <span className="font-heading font-bold text-xs tracking-wider text-slate-100 uppercase">
          TOP REFERRALS
        </span>
      </button>

      {/* WEEKLY LEADERBOARD Banner (Green border) */}
      <button
        onClick={() => setSelectedCategory('WEEKLY LEADERBOARD')}
        className="w-full bg-[#091512] hover:bg-[#0c1c18] border-2 border-emerald-400/90 rounded-2xl p-4 flex items-center justify-between text-left shadow-[0_0_12px_rgba(52,211,153,0.2)] active:scale-95 transition-all"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-400">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-heading font-bold text-sm tracking-wider text-slate-100 uppercase">
              WEEKLY LEADERBOARD
            </h3>
            <p className="text-xs text-slate-400">This week's top earners</p>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400" />
      </button>

      {/* Show Weekly Leaderboard Rewards Button */}
      <button
        onClick={() => setShowRewardsModal(true)}
        className="w-full text-center py-2 text-xs font-heading font-bold tracking-wider text-yellow-400 hover:text-yellow-300 flex items-center justify-center gap-1.5 transition-colors"
      >
        <Trophy className="w-4 h-4 text-yellow-400 fill-yellow-400" />
        <span>Show Weekly Leaderboard Rewards</span>
      </button>

      {/* OVERALL LEADERBOARD Banner (Olive/Gold border) */}
      <button
        onClick={() => setSelectedCategory('OVERALL LEADERBOARD')}
        className="w-full bg-[#091512] hover:bg-[#0c1c18] border-2 border-yellow-600/90 rounded-2xl p-4 flex items-center justify-between text-left shadow-[0_0_12px_rgba(202,138,4,0.2)] active:scale-95 transition-all"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-yellow-500/20 flex items-center justify-center text-yellow-400">
            <Medal className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-heading font-bold text-sm tracking-wider text-slate-100 uppercase">
              OVERALL LEADERBOARD
            </h3>
            <p className="text-xs text-slate-400">All-time top earners</p>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400" />
      </button>

      {/* Leaderboard Detail Modal */}
      {selectedCategory && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-emerald-500/50 rounded-2xl p-5 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-emerald-400">
                  Hall of Fame Rankings
                </span>
                <h3 className="font-heading font-bold text-lg text-slate-100">
                  {selectedCategory}
                </h3>
              </div>
              <button
                onClick={() => setSelectedCategory(null)}
                className="text-slate-400 hover:text-slate-100 text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {(leaderboardsData[selectedCategory] || []).length === 0 && (
                <p className="text-center text-xs text-slate-400 py-8">
                  No real players on this board yet. It fills up as matches are completed.
                </p>
              )}
              {(leaderboardsData[selectedCategory] || []).map((player) => (
                <div
                  key={`${player.rank}-${player.name}`}
                  className={`p-3 rounded-xl border flex items-center justify-between transition-all ${
                    player.isCurrentUser
                      ? 'bg-emerald-950/60 border-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.3)]'
                      : 'bg-[#060e0c] border-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-cyber font-bold text-sm w-6 text-center ${
                        player.rank === 1
                          ? 'text-yellow-400'
                          : player.rank === 2
                          ? 'text-slate-300'
                          : player.rank === 3
                          ? 'text-amber-600'
                          : 'text-slate-500'
                      }`}
                    >
                      {player.rank > 0 ? `#${player.rank}` : '—'}
                    </span>
                    <div className="relative shrink-0">
                      <div
                        className={`w-9 h-9 rounded-full overflow-hidden bg-gradient-to-tr ${player.avatarBg} flex items-center justify-center font-bold text-xs text-white shadow-sm ${
                          player.isVip ? 'ring-2 ring-yellow-400 shadow-[0_0_12px_rgba(250,204,21,0.8)] animate-pulse' : ''
                        }`}
                      >
                        {player.avatarUrl ? (
                          <img src={player.avatarUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover" />
                        ) : (
                          player.name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      {player.isVip && <Crown className="absolute -top-2 -right-1.5 w-4 h-4 text-yellow-300 fill-yellow-400 drop-shadow-[0_0_4px_rgba(250,204,21,0.9)]" />}
                    </div>
                    <div>
                      <span className={`text-xs font-semibold block ${player.isVip ? 'text-yellow-300' : 'text-slate-100'}`}>
                        {player.name} {player.isCurrentUser && '(You)'}
                        {player.isVip && <span className="ml-1.5 align-middle text-[8px] font-black tracking-wider px-1.5 py-0.5 rounded bg-yellow-400/20 border border-yellow-400/60 text-yellow-300">VIP</span>}
                      </span>
                      <span className="text-[10px] text-slate-400">{player.metric}</span>
                    </div>
                  </div>

                  <span className="text-xs font-bold font-mono text-emerald-400">
                    {player.metricValue}
                  </span>
                </div>
              ))}
            </div>

            <button
              onClick={() => setSelectedCategory(null)}
              className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase tracking-wider"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Rewards Info Modal */}
      {showRewardsModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border border-yellow-500/50 rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-yellow-400" />
                <h3 className="font-heading font-bold text-base text-slate-100 uppercase">
                  Weekly Leaderboard Rewards
                </h3>
              </div>
              <button
                onClick={() => setShowRewardsModal(false)}
                className="text-slate-400 hover:text-slate-100 text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between items-center p-2 rounded-xl bg-yellow-500/10 border border-yellow-500/30">
                <span className="font-bold text-yellow-300">🥇 Rank 1</span>
                <span className="font-mono font-bold text-yellow-300">₹100 Cash + VIP Pass</span>
              </div>
              <div className="flex justify-between items-center p-2 rounded-xl bg-slate-400/10 border border-slate-400/30">
                <span className="font-bold text-slate-300">🥈 Rank 2</span>
                <span className="font-mono font-bold text-slate-300">₹50 Cash</span>
              </div>
              <div className="flex justify-between items-center p-2 rounded-xl bg-amber-600/10 border border-amber-600/30">
                <span className="font-bold text-amber-400">🥉 Rank 3</span>
                <span className="font-mono font-bold text-amber-400">₹30 Cash</span>
              </div>
              <div className="flex justify-between items-center p-2 rounded-xl bg-slate-800/40 border border-slate-700/40">
                <span className="text-slate-400">Ranks 4-10</span>
                <span className="font-mono font-semibold text-slate-300">₹10 Cash Each</span>
              </div>
            </div>

            <p className="text-[10px] text-slate-400 text-center">
              Weekly rewards are auto-credited to winners' wallets every Sunday at midnight.
            </p>

            <button
              onClick={() => setShowRewardsModal(false)}
              className="w-full bg-yellow-400 hover:bg-yellow-300 text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
