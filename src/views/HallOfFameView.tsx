import React, { useState } from 'react';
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
} from 'lucide-react';
import { HomeBanners } from '../components/HomeBanners';
import { useApp } from '../context/AppContext';
import { LeaderboardPlayer } from '../types';

export const HallOfFameView: React.FC = () => {
  const { user } = useApp();
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showRewardsModal, setShowRewardsModal] = useState(false);

  // Sample real leaderboard data for each category
  const leaderboardsData: Record<string, LeaderboardPlayer[]> = {
    'TOP LEVELS': [
      { rank: 1, name: 'VampireKing_X', metric: 'Level', metricValue: 'Level 84', avatarBg: 'from-purple-600 to-indigo-600' },
      { rank: 2, name: 'Soul_Mortal99', metric: 'Level', metricValue: 'Level 79', avatarBg: 'from-amber-500 to-red-600' },
      { rank: 3, name: 'SniperQueen', metric: 'Level', metricValue: 'Level 72', avatarBg: 'from-cyan-500 to-blue-600' },
      { rank: 4, name: 'ThunderBolt', metric: 'Level', metricValue: 'Level 65', avatarBg: 'from-emerald-500 to-teal-600' },
      { rank: 14, name: user?.name || 'Player One', metric: 'Level', metricValue: `Level ${user?.level || 18}`, avatarBg: 'from-teal-500 to-emerald-600', isCurrentUser: true },
    ],
    'MOST MATCHES': [
      { rank: 1, name: 'NightFury_OP', metric: 'Matches', metricValue: '842 Played', avatarBg: 'from-red-600 to-orange-600' },
      { rank: 2, name: 'DevilGamer', metric: 'Matches', metricValue: '710 Played', avatarBg: 'from-purple-600 to-pink-600' },
      { rank: 3, name: 'ApexPredator', metric: 'Matches', metricValue: '625 Played', avatarBg: 'from-blue-600 to-cyan-600' },
      { rank: 18, name: user?.name || 'Player One', metric: 'Matches', metricValue: '28 Played', avatarBg: 'from-teal-500 to-emerald-600', isCurrentUser: true },
    ],
    'TOP EARNINGS': [
      { rank: 1, name: 'GodL_Jonathan', metric: 'Earnings', metricValue: '₹48,250', avatarBg: 'from-amber-400 to-yellow-600' },
      { rank: 2, name: 'Dynamo_Hydra', metric: 'Earnings', metricValue: '₹34,120', avatarBg: 'from-red-500 to-rose-600' },
      { rank: 3, name: 'ScoutOP', metric: 'Earnings', metricValue: '₹29,800', avatarBg: 'from-cyan-400 to-blue-600' },
      { rank: 42, name: user?.name || 'Player One', metric: 'Earnings', metricValue: '₹510', avatarBg: 'from-teal-500 to-emerald-600', isCurrentUser: true },
    ],
    'LOGIN STREAK': [
      { rank: 1, name: 'AlwaysOnline', metric: 'Streak', metricValue: '142 Days', avatarBg: 'from-orange-500 to-red-600' },
      { rank: 2, name: 'PhoenixClaw', metric: 'Streak', metricValue: '118 Days', avatarBg: 'from-amber-500 to-orange-600' },
      { rank: 3, name: 'ZenithLegend', metric: 'Streak', metricValue: '95 Days', avatarBg: 'from-pink-500 to-rose-600' },
      { rank: 22, name: user?.name || 'Player One', metric: 'Streak', metricValue: `${user?.loginStreak || 12} Days`, avatarBg: 'from-teal-500 to-emerald-600', isCurrentUser: true },
    ],
    'TOP REFERRALS': [
      { rank: 1, name: 'CryptoHunter', metric: 'Referrals', metricValue: '215 Friends', avatarBg: 'from-emerald-500 to-cyan-600' },
      { rank: 2, name: 'SocialGuru_99', metric: 'Referrals', metricValue: '164 Friends', avatarBg: 'from-blue-500 to-indigo-600' },
      { rank: 3, name: 'ViralKing', metric: 'Referrals', metricValue: '120 Friends', avatarBg: 'from-yellow-500 to-amber-600' },
      { rank: 35, name: user?.name || 'Player One', metric: 'Referrals', metricValue: `${user?.friendsInvited || 3} Friends`, avatarBg: 'from-teal-500 to-emerald-600', isCurrentUser: true },
    ],
    'WEEKLY LEADERBOARD': [
      { rank: 1, name: 'GodL_Jonathan', metric: 'Weekly', metricValue: '₹8,450', avatarBg: 'from-amber-400 to-yellow-600' },
      { rank: 2, name: 'ShadowSniper', metric: 'Weekly', metricValue: '₹6,200', avatarBg: 'from-emerald-500 to-teal-600' },
      { rank: 3, name: 'BlazeWarrior', metric: 'Weekly', metricValue: '₹4,900', avatarBg: 'from-cyan-400 to-blue-600' },
      { rank: 4, name: 'ToxicBeast', metric: 'Weekly', metricValue: '₹3,750', avatarBg: 'from-purple-500 to-pink-600' },
    ],
    'OVERALL LEADERBOARD': [
      { rank: 1, name: 'GodL_Jonathan', metric: 'All-Time', metricValue: '₹148,250', avatarBg: 'from-amber-400 to-yellow-600' },
      { rank: 2, name: 'Soul_Mortal99', metric: 'All-Time', metricValue: '₹112,400', avatarBg: 'from-red-500 to-rose-600' },
      { rank: 3, name: 'Dynamo_Hydra', metric: 'All-Time', metricValue: '₹98,500', avatarBg: 'from-blue-500 to-cyan-600' },
      { rank: 4, name: 'ScoutOP', metric: 'All-Time', metricValue: '₹84,200', avatarBg: 'from-emerald-500 to-teal-600' },
    ],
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
              {(leaderboardsData[selectedCategory] || []).map((player) => (
                <div
                  key={player.name}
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
                      #{player.rank}
                    </span>
                    <div
                      className={`w-9 h-9 rounded-full bg-gradient-to-tr ${player.avatarBg} flex items-center justify-center font-bold text-xs text-white shadow-sm`}
                    >
                      {player.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <span className="text-xs font-semibold text-slate-100 block">
                        {player.name} {player.isCurrentUser && '(You)'}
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
                <span className="font-mono font-bold text-yellow-300">₹2,000 Cash + VIP Pass</span>
              </div>
              <div className="flex justify-between items-center p-2 rounded-xl bg-slate-400/10 border border-slate-400/30">
                <span className="font-bold text-slate-300">🥈 Rank 2</span>
                <span className="font-mono font-bold text-slate-300">₹1,000 Cash + 5 Spins</span>
              </div>
              <div className="flex justify-between items-center p-2 rounded-xl bg-amber-600/10 border border-amber-600/30">
                <span className="font-bold text-amber-400">🥉 Rank 3</span>
                <span className="font-mono font-bold text-amber-400">₹500 Cash + 3 Spins</span>
              </div>
              <div className="flex justify-between items-center p-2 rounded-xl bg-slate-800/40 border border-slate-700/40">
                <span className="text-slate-400">Ranks 4-10</span>
                <span className="font-mono font-semibold text-slate-300">₹100 Cash Prize</span>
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
