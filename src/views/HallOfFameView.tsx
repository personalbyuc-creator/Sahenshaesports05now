import React, { useEffect, useMemo, useState } from 'react';
import { Trophy, Award, Crown, BadgeCheck, IdCard, Star, Gamepad2, Flame, Users, Calendar, ChevronRight, Medal, ArrowDownToLine, ArrowUpFromLine, ArrowLeft } from 'lucide-react';
import { HomeBanners } from '../components/HomeBanners';
import { useApp } from '../context/AppContext';
import { useDbValue } from '../hooks/useDb';
import { vipStatus } from '../utils/format';
import { LeaderboardPlayer, MatchResultRow } from '../types';
import { fetchArchiveStats, ArchivePlayer, fetchMoneyBoards, MoneyBoards, normalizeLbConfig, prizeLabel } from '../utils/leaderboard';
import { Coin } from '../components/Coin';
import { SHOW_MONEY } from '../config/features';
import { useBonusXpMap } from '../hooks/useBonusXp';
import { useGlTitleMap } from '../hooks/useGlChampions';
import { streakLabel, fmtDate } from '../utils/glChampions';
import { PlayerCard, CardPlayer, AvatarFace, TierBadge, tierForLevel, levelInfo, xpFor } from '../components/PlayerCard';

export const HallOfFameView: React.FC = () => {
  const { user, matches, firebaseUser, vipActive, navigateTo } = useApp();
  const lbRaw = useDbValue<any>('config/leaderboard').data;
  // public photo + VIP state of every player (written by the server, see api/vip/sync)
  const publicProfiles = useDbValue<Record<string, { avatarUrl?: string; isVip?: boolean; vipDaysLeft?: number; vipUntil?: number }>>('publicProfiles').data || {};
  const extra = (uid: string): { avatarUrl?: string; isVip: boolean } =>
    uid === firebaseUser?.uid
      ? { avatarUrl: user?.avatarUrl || undefined, isVip: vipActive }
      : { avatarUrl: publicProfiles[uid]?.avatarUrl || undefined, isVip: vipStatus(publicProfiles[uid]).active };
  const [showRewardsModal, setShowRewardsModal] = useState(false);

  // reward rules (admin can change them in the database: config/leaderboard)
  const lb = useMemo(() => normalizeLbConfig(lbRaw), [lbRaw]);
  // Top Deposit / Top Withdrawal of the last 7 days – built by the server (other players' money is private)
  const [money, setMoney] = useState<MoneyBoards | null>(null);
  const [moneyLoading, setMoneyLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    fetchMoneyBoards().then((b) => {
      if (!alive) return;
      setMoney(b);
      setMoneyLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Results of matches the admin deleted – kept forever on the server, so wins / matches / earnings never disappear.
  const [archive, setArchive] = useState<ArchivePlayer[]>([]);
  useEffect(() => {
    let alive = true;
    fetchArchiveStats().then((a) => alive && setArchive(a));
    return () => {
      alive = false;
    };
  }, []);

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
    type Row = { uid: string; name: string; matches: number; wins: number; earned: number; weekly: number; top3: number; bestKills: number };
    const map: Record<string, Row> = {};
    const weekAgo = Date.now() - 7 * 86400000;
    for (const m of matches) {
      if (m.status !== 'results' || !m.results) continue;
      const rows = (Array.isArray(m.results) ? m.results : Object.values(m.results)) as MatchResultRow[];
      const when = m.resultsAt || m.startAt || 0;
      for (const r of rows) {
        if (!r || !r.uid) continue;
        const row = (map[r.uid] ||= { uid: r.uid, name: r.inGameName || 'Player', matches: 0, wins: 0, earned: 0, weekly: 0, top3: 0, bestKills: 0 });
        const prize = Number(r.prize) || 0;
        row.matches += 1;
        if (prize > 0) row.wins += 1;
        if (Number(r.rank) >= 1 && Number(r.rank) <= 3) row.top3 += 1;
        row.bestKills = Math.max(row.bestKills, Number(r.kills) || 0);
        row.earned += prize;
        if (when >= weekAgo) row.weekly += prize;
        if (r.inGameName) row.name = r.inGameName;
      }
    }
    for (const a of archive) {
      const row = (map[a.uid] ||= { uid: a.uid, name: a.name || 'Player', matches: 0, wins: 0, earned: 0, weekly: 0, top3: 0, bestKills: 0 });
      row.matches += a.matches;
      row.wins += a.wins;
      row.earned += a.earned;
      row.weekly += a.weekly;
    }
    return Object.values(map);
  }, [matches, archive]);

  const build = (
    label: string,
    value: (r: (typeof stats)[number]) => number,
    format: (n: number) => string,
    myFallback?: { value: number; text: string },
    decorate?: (r: (typeof stats)[number]) => { prizeText?: string; note?: string }
  ): LeaderboardPlayer[] => {
    const ranked = stats.filter((r) => value(r) > 0).sort((a, b) => value(b) - value(a));
    const top: LeaderboardPlayer[] = ranked.slice(0, 20).map((r, i) => ({
      uid: r.uid,
      rank: i + 1,
      name: r.uid === myUid ? user?.name || r.name : r.name,
      metric: label,
      metricValue: format(value(r)),
      avatarBg: gradFor(r.uid),
      isCurrentUser: r.uid === myUid,
      ...extra(r.uid),
      ...(decorate ? decorate(r) : {}),
    }));
    if (myUid && !top.some((p) => p.isCurrentUser)) {
      const idx = ranked.findIndex((r) => r.uid === myUid);
      if (idx >= 0) {
        top.push({ uid: myUid, rank: idx + 1, name: user?.name || 'You', metric: label, metricValue: format(value(ranked[idx])), avatarBg: gradFor(myUid), isCurrentUser: true, ...extra(myUid), ...(decorate ? decorate(ranked[idx]) : {}) });
      } else if (myFallback) {
        top.push({ uid: myUid, rank: 0, name: user?.name || 'You', metric: label, metricValue: myFallback.text, avatarBg: gradFor(myUid), isCurrentUser: true, ...extra(myUid) });
      }
    }
    return top;
  };

  const bonusMap = useBonusXpMap();
  const gl = useGlTitleMap(); // Sahensha Grand League champions (cups + streak)
  const xpOf = (r: { uid?: string; matches: number; wins: number }) => xpFor(r.matches, r.wins, bonusMap[r.uid || ''] || 0);
  const inr = (n: number) => `${Math.round(n * 100) / 100} Coins`;

  // ---- weekly prize rule: only players who reached the minimum EARNING get a prize (VIP needs less) ----
  const weeklyDecor = useMemo(() => {
    const map = new Map<string, { prizeText?: string; note?: string }>();
    const ranked = stats.filter((r) => r.weekly > 0).sort((a, b) => b.weekly - a.weekly);
    let eligibleRank = 0;
    for (const r of ranked) {
      const vip = r.uid === myUid ? vipActive : vipStatus(publicProfiles[r.uid]).active;
      const need = vip ? lb.vipMinEarning : lb.minEarning;
      const counted = lb.eligibilityBy === 'weekly' ? r.weekly : r.earned;
      if (counted + 1e-9 >= need && eligibleRank < lb.weeklyPrizes.length) {
        eligibleRank += 1;
        map.set(r.uid, { prizeText: prizeLabel(lb.weeklyPrizes[eligibleRank - 1], eligibleRank === 1 ? lb.rank1VipDays : 0) });
      } else if (counted + 1e-9 < need) {
        map.set(r.uid, { note: `No prize • needs ${need} Coins ${lb.eligibilityBy === 'weekly' ? 'weekly' : 'total'} earning` });
      }
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats, publicProfiles, lb, myUid, vipActive]);

  const moneyRows = (list: { uid: string; name: string; value: number }[] | undefined, label: string, prizes: number[]): LeaderboardPlayer[] =>
    (list || []).map((r, i) => ({
      uid: r.uid,
      rank: i + 1,
      name: r.uid === myUid ? user?.name || r.name : r.name,
      metric: label,
      metricValue: inr(r.value),
      avatarBg: gradFor(r.uid),
      isCurrentUser: r.uid === myUid,
      ...extra(r.uid),
      ...(prizes[i] > 0 ? { prizeText: prizeLabel(prizes[i]) } : {}),
    }));

  const leaderboardsData: Record<string, LeaderboardPlayer[]> = {
    'TOP LEVELS': build('Level', (r) => xpOf(r), (n) => `Level ${levelInfo(n).level}`),
    'MOST MATCHES': build('Matches', (r) => r.matches, (n) => `${n} Played`),
    'TOP EARNINGS': build('Earnings', (r) => r.earned, inr),
    // Login streak and referral counts are private per player – only your own real value can be shown.
    'LOGIN STREAK': user && user.loginStreak > 0 ? [{ uid: myUid, rank: 0, name: user.name, metric: 'Streak', metricValue: `${user.loginStreak} Days`, avatarBg: gradFor(myUid), isCurrentUser: true, ...extra(myUid) }] : [],
    'TOP REFERRALS': user && user.friendsInvited > 0 ? [{ uid: myUid, rank: 0, name: user.name, metric: 'Referrals', metricValue: `${user.friendsInvited} Friends`, avatarBg: gradFor(myUid), isCurrentUser: true, ...extra(myUid) }] : [],
    'TOP DEPOSIT': moneyRows(money?.deposit, 'Deposited (7 days)', lb.depositPrizes),
    'TOP WITHDRAWAL': moneyRows(money?.withdrawal, 'Withdrawn (7 days)', lb.withdrawPrizes),
    'SAHENSHA CHAMPIONS': gl.board.map((c, i) => ({
      uid: c.uid, rank: i + 1, name: c.uid === myUid ? user?.name || c.name : c.name, metric: 'Cups', metricValue: `🏆 ${c.cups}x`,
      avatarBg: gradFor(c.uid), isCurrentUser: c.uid === myUid, ...extra(c.uid),
      note: [streakLabel(c.streak), c.lastWinAt ? `Last win ${fmtDate(c.lastWinAt)}` : ''].filter(Boolean).join(' • '),
    })),
    'WEEKLY LEADERBOARD': build('Weekly', (r) => r.weekly, inr, undefined, (r) => weeklyDecor.get(r.uid) || {}),
    'OVERALL LEADERBOARD': build('All-Time', (r) => r.earned, inr),
  };

  // ---------- player lookup for tiers + profile card ----------
  const statsByUid = useMemo(() => Object.fromEntries(stats.map((r) => [r.uid, r])), [stats]);
  const overallRankOf = useMemo(() => {
    const m: Record<string, number> = {};
    stats.filter((r) => r.earned > 0).sort((a, b) => b.earned - a.earned).forEach((r, i) => (m[r.uid] = i + 1));
    return m;
  }, [stats]);

  const BOARDS: { id: string; label: string }[] = [
    { id: 'SAHENSHA CHAMPIONS', label: '👑 Champions' },
    { id: 'OVERALL LEADERBOARD', label: 'Overall' },
    { id: 'WEEKLY LEADERBOARD', label: 'Weekly' },
    { id: 'TOP EARNINGS', label: 'Earnings' },
    { id: 'MOST MATCHES', label: 'Matches' },
    { id: 'TOP LEVELS', label: 'Levels' },
    ...(SHOW_MONEY ? [{ id: 'TOP DEPOSIT', label: 'Deposit' }, { id: 'TOP WITHDRAWAL', label: 'Withdrawal' }] : []),
    { id: 'TOP REFERRALS', label: 'Referrals' },
    { id: 'LOGIN STREAK', label: 'Streak' },
  ];
  const [board, setBoard] = useState<string | null>(null);
  const chipsRef = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    chipsRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [board]);
  const rows = (leaderboardsData[board || ''] || []).filter((p) => p.uid);
  const [cardUid, setCardUid] = useState<string | null>(null);
  const cardIdx = cardUid ? rows.findIndex((p) => p.uid === cardUid) : -1;
  const openCardAt = (i: number) => { const p = rows[i]; if (p?.uid) setCardUid(p.uid); };

  const weeklyRankOf = useMemo(() => {
    const m: Record<string, number> = {};
    stats.filter((r) => r.weekly > 0).sort((a, b) => b.weekly - a.weekly).forEach((r, i) => (m[r.uid] = i + 1));
    return m;
  }, [stats]);

  const cardPlayer = (p: LeaderboardPlayer): CardPlayer => {
    const s = statsByUid[p.uid!];
    return {
      uid: p.uid!, name: p.name, avatarUrl: p.avatarUrl, isVip: !!p.isVip, isCurrentUser: p.isCurrentUser,
      matches: s?.matches || 0, wins: s?.wins || 0, top3: s?.top3 || 0, bestKills: s?.bestKills || 0,
      overallRank: overallRankOf[p.uid!] || 0,
      earned: s?.earned || 0,
      bonusXp: bonusMap[p.uid!] || 0,
      glCups: gl.of(p.uid!).cups,
      glStreak: gl.of(p.uid!).streak,
      glLastWin: fmtDate(gl.of(p.uid!).lastWinAt),
      weeklyRank: weeklyRankOf[p.uid!] || 0,
      inviteCode: p.isCurrentUser ? user?.inviteCode : undefined,
    };
  };

  const startChallenge = (p: LeaderboardPlayer) => {
    try { sessionStorage.setItem('cm_target', JSON.stringify({ uid: p.uid, name: p.name })); } catch { /* ignore */ }
    setCardUid(null);
    navigateTo('challenge_mode');
  };

  const valueNode = (v: string | number) => {
    const t = String(v);
    return t.endsWith(' Coins') ? <><Coin />{t.slice(0, -6)}</> : <>{t}</>;
  };
  const isMoney = (m: string) => m.endsWith(' Coins');

  return (
    <div className="flex-1 flex flex-col px-3 pt-3 pb-28 space-y-3 select-none [text-size-adjust:100%] [-webkit-text-size-adjust:100%]">
      <HomeBanners section="hall_of_fame" className="" />

      {board === null ? (
        <>
          <div className="flex flex-col items-center justify-center text-center pt-2">
            <div className="w-16 h-16 rounded-full bg-yellow-500/10 flex items-center justify-center mb-2">
              <Trophy className="w-12 h-12 text-[#eab308] fill-[#eab308] drop-shadow-[0_0_15px_rgba(234,179,8,0.7)]" />
            </div>
            <h1 className="font-heading font-black text-2xl tracking-widest text-slate-100 uppercase">HALL OF FAME</h1>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => setBoard('TOP LEVELS')} className="bg-[#091512] hover:bg-[#0d1d19] border-2 border-cyan-400/90 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-[0_0_12px_rgba(34,211,238,0.2)] active:scale-95 transition-all">
              <Star className="w-8 h-8 text-cyan-400 fill-cyan-400 mb-2" />
              <span className="font-heading font-bold text-xs tracking-wider text-slate-100 uppercase">TOP LEVELS</span>
            </button>
            <button onClick={() => setBoard('MOST MATCHES')} className="bg-[#091512] hover:bg-[#0d1d19] border-2 border-emerald-400/90 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-[0_0_12px_rgba(52,211,153,0.2)] active:scale-95 transition-all">
              <Gamepad2 className="w-8 h-8 text-emerald-400 mb-2" />
              <span className="font-heading font-bold text-xs tracking-wider text-slate-100 uppercase">MOST MATCHES</span>
            </button>
            <button onClick={() => setBoard('TOP EARNINGS')} className="bg-[#091512] hover:bg-[#0d1d19] border-2 border-yellow-400/90 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-[0_0_12px_rgba(250,204,21,0.2)] active:scale-95 transition-all">
              <div className="flex items-center justify-center mb-2"><span className="text-2xl text-yellow-400 font-bold">💵</span></div>
              <span className="font-heading font-bold text-xs tracking-wider text-slate-100 uppercase">TOP EARNINGS</span>
            </button>
            <button onClick={() => setBoard('LOGIN STREAK')} className="bg-[#091512] hover:bg-[#0d1d19] border-2 border-red-500/90 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-[0_0_12px_rgba(239,68,68,0.2)] active:scale-95 transition-all">
              <Flame className="w-8 h-8 text-red-500 fill-red-500 mb-2" />
              <span className="font-heading font-bold text-xs tracking-wider text-slate-100 uppercase">LOGIN STREAK</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <button onClick={() => setBoard('TOP REFERRALS')} className="bg-[#091512] hover:bg-[#0d1d19] border-2 border-cyan-400/90 rounded-2xl py-4 px-1.5 flex flex-col items-center justify-center text-center shadow-[0_0_12px_rgba(34,211,238,0.2)] active:scale-95 transition-all">
              <Users className="w-7 h-7 text-cyan-400 fill-cyan-400 mb-2" />
              <span className="font-heading font-bold text-[10px] leading-tight tracking-wider text-slate-100 uppercase">TOP REFERRALS</span>
            </button>
            <button onClick={() => setBoard('TOP DEPOSIT')} className="bg-[#091512] hover:bg-[#0d1d19] border-2 border-emerald-400/90 rounded-2xl py-4 px-1.5 flex flex-col items-center justify-center text-center shadow-[0_0_12px_rgba(52,211,153,0.2)] active:scale-95 transition-all">
              <ArrowDownToLine className="w-7 h-7 text-emerald-400 mb-2" />
              <span className="font-heading font-bold text-[10px] leading-tight tracking-wider text-slate-100 uppercase">TOP DEPOSIT</span>
            </button>
            <button onClick={() => setBoard('TOP WITHDRAWAL')} className="bg-[#091512] hover:bg-[#0d1d19] border-2 border-yellow-400/90 rounded-2xl py-4 px-1.5 flex flex-col items-center justify-center text-center shadow-[0_0_12px_rgba(250,204,21,0.2)] active:scale-95 transition-all">
              <ArrowUpFromLine className="w-7 h-7 text-yellow-400 mb-2" />
              <span className="font-heading font-bold text-[10px] leading-tight tracking-wider text-slate-100 uppercase">TOP WITHDRAWAL</span>
            </button>
          </div>

          <button onClick={() => setBoard('WEEKLY LEADERBOARD')} className="w-full bg-[#091512] hover:bg-[#0c1c18] border-2 border-emerald-400/90 rounded-2xl p-4 flex items-center justify-between text-left shadow-[0_0_12px_rgba(52,211,153,0.2)] active:scale-95 transition-all">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-400"><Calendar className="w-5 h-5" /></div>
              <div>
                <h3 className="font-heading font-bold text-sm tracking-wider text-slate-100 uppercase">WEEKLY LEADERBOARD</h3>
                <p className="text-xs text-slate-400">This week's top earners</p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400" />
          </button>

          <button onClick={() => setShowRewardsModal(true)} className="w-full text-center py-2 text-xs font-heading font-bold tracking-wider text-yellow-400 hover:text-yellow-300 flex items-center justify-center gap-1.5 transition-colors">
            <Trophy className="w-4 h-4 text-yellow-400 fill-yellow-400" />
            <span>Show Weekly Leaderboard Rewards</span>
          </button>

          <button onClick={() => setBoard('OVERALL LEADERBOARD')} className="w-full bg-[#091512] hover:bg-[#0c1c18] border-2 border-yellow-600/90 rounded-2xl p-4 flex items-center justify-between text-left shadow-[0_0_12px_rgba(202,138,4,0.2)] active:scale-95 transition-all">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-yellow-500/20 flex items-center justify-center text-yellow-400"><Medal className="w-5 h-5" /></div>
              <div>
                <h3 className="font-heading font-bold text-sm tracking-wider text-slate-100 uppercase">OVERALL LEADERBOARD</h3>
                <p className="text-xs text-slate-400">All-time top earners</p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400" />
          </button>
        </>
      ) : (
        <>
      <div className="flex items-center gap-3 px-1">
        <button onClick={() => setBoard(null)} aria-label="Back to Hall of Fame" className="p-1.5 -ml-1 text-slate-300 active:scale-90"><ArrowLeft className="w-5 h-5" /></button>
        <Trophy className="w-6 h-6 text-sky-400 fill-sky-400 drop-shadow-[0_0_10px_rgba(56,189,248,.6)]" />
        <h1 className="font-cyber font-bold text-xl text-slate-50">Top Players</h1>
      </div>

      <div ref={chipsRef} className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3">
        {BOARDS.map((b) => (
          <button key={b.id} data-active={board === b.id} onClick={() => setBoard(b.id)} className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all active:scale-95 ${board === b.id ? 'bg-sky-400 text-slate-950 border-sky-400 shadow-[0_0_12px_rgba(56,189,248,.5)]' : 'bg-[#0a1424] text-slate-300 border-slate-700/80'}`}>{b.label}</button>
        ))}
      </div>

      {board === 'WEEKLY LEADERBOARD' && (
        <p className="text-[11px] text-yellow-300/90 px-1 -mt-1">Weekly prize only for players with <Coin />{lb.minEarning}+ {lb.eligibilityBy === 'weekly' ? 'weekly' : 'total'} earning (VIP: <Coin />{lb.vipMinEarning}+)</p>
      )}
      {(board === 'TOP DEPOSIT' || board === 'TOP WITHDRAWAL') && (
        <p className="text-[11px] text-yellow-300/90 px-1 -mt-1">Last 7 days • top {(board === 'TOP DEPOSIT' ? lb.depositPrizes : lb.withdrawPrizes).filter((x) => x > 0).length} get a weekly prize</p>
      )}

      <div className="rounded-2xl border border-slate-700/60 bg-[#0b1220]/95 overflow-hidden shadow-[0_8px_30px_rgba(0,0,0,.4)]">
        {rows.length === 0 && (
          <p className="text-center text-xs text-slate-400 py-10 px-6">
            {board === 'TOP DEPOSIT' || board === 'TOP WITHDRAWAL'
              ? moneyLoading ? 'Loading…' : money ? 'Nobody yet this week. This board fills up as deposits / withdrawals are completed.' : 'Could not load this board right now. Please try again in a moment.'
              : 'No real players on this board yet. It fills up as matches are completed.'}
          </p>
        )}
        {rows.map((p, i) => {
          const s = statsByUid[p.uid!];
          const lv = levelInfo(xpFor(s?.matches || 0, s?.wins || 0, bonusMap[p.uid!] || 0)).level;
          const tier = tierForLevel(lv);
          return (
            <button
              key={`${board}-${p.uid}-${i}`}
              onClick={() => setCardUid(p.uid!)}
              className={`w-full text-left flex items-center gap-2 px-3 py-2.5 border-b border-slate-700/50 last:border-b-0 active:bg-white/5 transition-colors ${p.isCurrentUser ? 'bg-sky-500/10' : ''}`}
            >
              <span className={`w-6 shrink-0 text-center font-cyber font-bold text-base ${p.rank === 1 ? 'text-yellow-400' : p.rank === 2 ? 'text-slate-300' : p.rank === 3 ? 'text-amber-600' : 'text-slate-500'}`}>{p.rank > 0 ? p.rank : '–'}</span>
              <div className={`shrink-0 w-10 h-10 rounded-full overflow-hidden flex items-center justify-center bg-[#16203a] ${p.isVip ? 'ring-2 ring-yellow-400 shadow-[0_0_10px_rgba(250,204,21,.55)]' : ''}`}>
                <AvatarFace p={{ uid: p.uid!, avatarUrl: p.avatarUrl }} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-cyber font-bold text-[15px] leading-tight text-slate-50 truncate">{p.name}</span>
                  {p.isVip && <Crown className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400 shrink-0" />}
                  {p.isVip && <BadgeCheck className="w-4 h-4 text-white fill-sky-500 shrink-0" />}
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400 min-w-0">
                  <TierBadge tier={tier} size={13} />
                  <span className="whitespace-nowrap truncate">{tier.name} | Lv.{lv}</span>
                  {p.isCurrentUser && <span className="ml-1 text-[9px] font-black px-1.5 py-0.5 rounded bg-sky-400/20 text-sky-300">YOU</span>}
                </div>
                {p.note && <div className={`mt-0.5 text-[10px] truncate ${p.metric === 'Cups' ? 'text-amber-300/90 font-bold' : 'text-red-300/80'}`}>{p.note}</div>}
                {p.metric !== 'Cups' && gl.of(p.uid!).cups > 0 && <div className="mt-0.5 text-[10px] font-black text-amber-300 truncate">🏆 {gl.of(p.uid!).cups}x Grand League{gl.of(p.uid!).streak >= 2 ? ` • ${streakLabel(gl.of(p.uid!).streak)}` : ''}</div>}
              </div>
              <div className="text-right shrink-0 max-w-[40%]">
                <div className={`font-cyber font-bold text-base leading-tight ${isMoney(String(p.metricValue)) ? 'text-yellow-400' : 'text-emerald-300'}`}>{valueNode(p.metricValue)}</div>
                {p.prizeText && <div className="text-[9px] font-black text-yellow-300">🎁 {p.prizeText}</div>}
                <div className="mt-0.5 text-[10px] text-slate-500 flex items-center justify-end gap-1">Card <IdCard className="w-3 h-3 text-sky-400" /></div>
              </div>
            </button>
          );
        })}
      </div>

      <button onClick={() => setShowRewardsModal(true)} className="w-full text-center py-2 text-xs font-heading font-bold tracking-wider text-yellow-400 hover:text-yellow-300 flex items-center justify-center gap-1.5 transition-colors">
        <Trophy className="w-4 h-4 text-yellow-400 fill-yellow-400" />
        <span>Show Weekly Leaderboard Rewards</span>
      </button>

      {cardIdx >= 0 && rows[cardIdx] && (
        <PlayerCard
          player={cardPlayer(rows[cardIdx])}
          onClose={() => setCardUid(null)}
          onPrev={cardIdx > 0 ? () => openCardAt(cardIdx - 1) : undefined}
          onNext={cardIdx < rows.length - 1 ? () => openCardAt(cardIdx + 1) : undefined}
          onChallenge={() => startChallenge(rows[cardIdx])}
        />
      )}

        </>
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
              {(() => {
                const p = lb.weeklyPrizes;
                const cash = (n: number) => `${n} Coins`;
                const rank1 = `${cash(p[0] || 0)}${lb.rank1VipDays > 0 ? ' + VIP Pass' : ''}`;
                const rest = p.slice(3);
                const same = rest.length > 0 && rest.every((x) => x === rest[0]);
                return (
                  <>
                    <div className="flex justify-between items-center p-2 rounded-xl bg-yellow-500/10 border border-yellow-500/30">
                      <span className="font-bold text-yellow-300">🥇 Rank 1</span>
                      <span className="font-mono font-bold text-yellow-300">{rank1}</span>
                    </div>
                    {p.length > 1 && (
                      <div className="flex justify-between items-center p-2 rounded-xl bg-slate-400/10 border border-slate-400/30">
                        <span className="font-bold text-slate-300">🥈 Rank 2</span>
                        <span className="font-mono font-bold text-slate-300">{cash(p[1])}</span>
                      </div>
                    )}
                    {p.length > 2 && (
                      <div className="flex justify-between items-center p-2 rounded-xl bg-amber-600/10 border border-amber-600/30">
                        <span className="font-bold text-amber-400">🥉 Rank 3</span>
                        <span className="font-mono font-bold text-amber-400">{cash(p[2])}</span>
                      </div>
                    )}
                    {same ? (
                      <div className="flex justify-between items-center p-2 rounded-xl bg-slate-800/40 border border-slate-700/40">
                        <span className="text-slate-400">Ranks 4-{p.length}</span>
                        <span className="font-mono font-semibold text-slate-300">{cash(rest[0])} Each</span>
                      </div>
                    ) : (
                      rest.map((x, i) => (
                        <div key={i} className="flex justify-between items-center p-2 rounded-xl bg-slate-800/40 border border-slate-700/40">
                          <span className="text-slate-400">Rank {i + 4}</span>
                          <span className="font-mono font-semibold text-slate-300">{cash(x)}</span>
                        </div>
                      ))
                    )}
                  </>
                );
              })()}
            </div>

            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-2.5 text-[11px] text-emerald-200 leading-snug">
              <b>Minimum earning rule:</b> the weekly prize is paid only to players who have earned at least <b><Coin />{lb.minEarning}</b>
              {' '}({lb.eligibilityBy === 'weekly' ? 'this week' : 'in total'}). <b>VIP players need only <Coin />{lb.vipMinEarning}.</b> Players below the minimum get no prize.
            </div>

            {SHOW_MONEY && (
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-xl bg-[#060e0c] border border-emerald-500/30 p-2">
                <span className="font-bold text-emerald-300 block mb-0.5">⬇ Top Deposit</span>
                <span className="text-slate-300 font-mono">{lb.depositPrizes.map((x) => `${x} Coins`).join(' / ')}</span>
              </div>
              <div className="rounded-xl bg-[#060e0c] border border-yellow-500/30 p-2">
                <span className="font-bold text-yellow-300 block mb-0.5">⬆ Top Withdrawal</span>
                <span className="text-slate-300 font-mono">{lb.withdrawPrizes.map((x) => `${x} Coins`).join(' / ')}</span>
              </div>
            </div>
            )}

            <p className="text-[10px] text-slate-400 text-center">
              Weekly rewards are auto-credited to winners' {SHOW_MONEY ? 'Deposit wallets' : 'wallets'} every Sunday at midnight.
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
