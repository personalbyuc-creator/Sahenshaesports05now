import React, { useState } from 'react';
import {
  Flame,
  Shield,
  Zap,
  Swords,
  Plus,
  Users,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Settings,
  Search,
  Filter,
  Eye,
  RotateCcw,
  Copy,
} from 'lucide-react';
import { HomeBanners } from '../components/HomeBanners';
import { useApp } from '../context/AppContext';
import { useChallenge } from '../context/ChallengeContext';
import { TopBar } from '../components/TopBar';
import { NumInput } from '../components/NumInput';
import {
  GameCategory,
  ChallengeType,
  ChallengeItem,
  MatchRules,
} from '../types/challenges';

export const ChallengeModeView: React.FC = () => {
  const { navigateTo, totalBalance, isAdmin, user } = useApp();
  const {
    challenges,
    categoryConfigs,
    setSelectedChallengeId,
    myId,
    createChallenge,
    acceptChallenge,
    rejectChallenge,
    cancelChallenge,
    requestRematch,
  } = useChallenge();

  const [activeTab, setActiveTab] = useState<'OPEN' | 'INCOMING' | 'SENT' | 'LIVE' | 'HISTORY'>('OPEN');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<'ALL' | GameCategory>('ALL');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; error?: boolean } | null>(null);

  // Create Challenge Modal state
  const [createCategory, setCreateCategory] = useState<GameCategory>('CS');
  const [createType, setCreateType] = useState<ChallengeType>('CS_1V1');
  const [isPublic, setIsPublic] = useState(true);
  const [targetUid, setTargetUid] = useState('');
  const [challengerUid, setChallengerUid] = useState('');
  const [entryFee, setEntryFee] = useState(50);
  const [gunAttrs, setGunAttrs] = useState<'ON' | 'OFF'>('OFF');
  const [charSkill, setCharSkill] = useState<'YES' | 'NO'>('YES');
  const [limitedAmmo, setLimitedAmmo] = useState<'YES' | 'NO'>('YES');
  const [headshotOnly, setHeadshotOnly] = useState(false);
  const [customMap, setCustomMap] = useState('Bermuda');
  const [rounds, setRounds] = useState(7);
  const [customNote, setCustomNote] = useState('');

  // Filter challenges based on tab & category
  const filteredChallenges = challenges.filter((c) => {
    // Category filter
    if (selectedCategoryFilter !== 'ALL' && c.category !== selectedCategoryFilter) {
      return false;
    }

    // Tab filter
    if (activeTab === 'OPEN') {
      return c.status === 'OPEN';
    }
    if (activeTab === 'INCOMING') {
      return (
        c.status === 'PENDING' &&
        ((c.targetUid || '').trim().toLowerCase() === challengerUid.trim().toLowerCase() || c.opponent?.userId === myId)
      );
    }
    if (activeTab === 'SENT') {
      return c.challenger.userId === myId && ['OPEN', 'PENDING'].includes(c.status);
    }
    if (activeTab === 'LIVE') {
      return ['ACCEPTED', 'ONGOING', 'SUBMITTED', 'DISPUTED'].includes(c.status);
    }
    if (activeTab === 'HISTORY') {
      return ['COMPLETED', 'CANCELLED', 'REJECTED'].includes(c.status);
    }
    return true;
  });

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rules: MatchRules = {
      gunAttributes: gunAttrs,
      characterSkill: charSkill,
      limitedAmmo: limitedAmmo,
      loadout: 'NO',
      headshotOnly,
      mapName: customMap,
      rounds,
      customNote: customNote.trim(),
    };

    const res = await createChallenge({
      category: createCategory,
      challengeType: createType,
      isPublicOpen: isPublic,
      targetUid: isPublic ? undefined : targetUid,
      challengerUid,
      entryFee,
      rules,
    });

    if (res.success) {
      setToastMsg({ text: res.message, error: false });
      setShowCreateModal(false);
      if (res.challengeId) {
        setSelectedChallengeId(res.challengeId);
        navigateTo('challenge_detail' as any);
      }
    } else {
      setToastMsg({ text: res.message, error: true });
    }
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleAccept = async (challengeId: string) => {
    const res = await acceptChallenge(challengeId, challengerUid.trim() || user?.name || 'Player');
    setToastMsg({ text: res.message, error: !res.success });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleReject = async (challengeId: string) => {
    const res = await rejectChallenge(challengeId);
    setToastMsg({ text: res.message, error: !res.success });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleCancel = async (challengeId: string) => {
    const res = await cancelChallenge(challengeId);
    setToastMsg({ text: res.message, error: !res.success });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleRematch = async (challengeId: string) => {
    const res = await requestRematch(challengeId);
    setToastMsg({ text: res.message, error: !res.success });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const getStatusBadge = (status: ChallengeItem['status']) => {
    switch (status) {
      case 'OPEN':
        return <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-bold px-2 py-0.5 rounded-full">OPEN LOBBY</span>;
      case 'PENDING':
        return <span className="bg-yellow-500/20 text-yellow-400 border border-yellow-500/40 text-[10px] font-bold px-2 py-0.5 rounded-full">PENDING ACCEPT</span>;
      case 'ACCEPTING':
        return <span className="bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 text-[10px] font-bold px-2 py-0.5 rounded-full">LOCKING STAKE…</span>;
      case 'ACCEPTED':
        return <span className="bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 text-[10px] font-bold px-2 py-0.5 rounded-full">ACCEPTED</span>;
      case 'ONGOING':
        return <span className="bg-emerald-500 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-full animate-pulse shadow-[0_0_10px_rgba(16,229,165,0.7)]">LIVE MATCH</span>;
      case 'SUBMITTED':
        return <span className="bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-bold px-2 py-0.5 rounded-full">RESULT SUBMITTED</span>;
      case 'DISPUTED':
        return <span className="bg-red-500/20 text-red-400 border border-red-500/40 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">⚠️ DISPUTED</span>;
      case 'COMPLETED':
        return <span className="bg-emerald-950 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold px-2 py-0.5 rounded-full">COMPLETED</span>;
      default:
        return null;
      case 'CANCELLED':
      case 'REJECTED':
        return <span className="bg-slate-800 text-slate-400 text-[10px] font-bold px-2 py-0.5 rounded-full">CANCELLED</span>;
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#040807] pb-28 select-none">
      {/* Top Header */}
      <TopBar
        title="CHALLENGE MODE"
        showBack
        onBack={() => navigateTo('home')}
      />

      {/* Admin Mode Bar & Subheader */}
      <div className="px-4 py-2 bg-[#091512] border-b border-emerald-950/80 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="font-heading font-bold text-slate-200 uppercase tracking-wide flex items-center gap-1.5">
            <Swords className="w-4 h-4 text-orange-400" />
            <span>Free Fire Arena</span>
          </span>
          <span className="text-[10px] text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded">
            Balance: <span className="rupee font-sans">₹</span>{totalBalance}
          </span>
        </div>

        {/* Admin Panel Link (verified admin only) */}
        {isAdmin && <button
          onClick={() => navigateTo('challenge_admin' as any)}
          className="flex items-center gap-1 text-[11px] font-bold text-amber-400 hover:text-amber-300 bg-amber-950/60 border border-amber-500/40 px-2.5 py-1 rounded-lg transition-colors active:scale-95"
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Admin Panel</span>
        </button>}
      </div>

      <HomeBanners section="challenge_mode" className="mx-4 mt-3" />
      {/* Toast message */}
      {toastMsg && (
        <div className="px-4 pt-2">
          <div
            className={`text-xs p-2.5 rounded-xl border text-center font-medium ${
              toastMsg.error
                ? 'bg-red-950/80 border-red-500 text-red-200'
                : 'bg-emerald-950/80 border-emerald-500 text-emerald-200'
            }`}
          >
            {toastMsg.text}
          </div>
        </div>
      )}

      {/* Hero Category Cards (Requirement 7: CS, BR, Lone Wolf in Dark Navy, Orange, Gold) */}
      <div className="px-4 pt-3 space-y-2.5">
        <div className="grid grid-cols-3 gap-2">
          {/* 1. Clash Squad (Orange / Red) */}
          <button
            onClick={() => {
              setSelectedCategoryFilter('CS');
              setCreateCategory('CS');
              setCreateType('CS_1V1');
            }}
            className={`rounded-2xl p-3 flex flex-col items-center justify-center text-center transition-all border ${
              selectedCategoryFilter === 'CS'
                ? 'bg-gradient-to-b from-[#7c2d12] to-[#431407] border-orange-400 shadow-[0_0_15px_rgba(249,115,22,0.4)]'
                : 'bg-[#0a1412] border-orange-500/30 hover:border-orange-500/70'
            }`}
          >
            <div className="w-10 h-10 rounded-full bg-orange-500/20 border border-orange-400/80 flex items-center justify-center mb-1.5">
              <Flame className="w-5 h-5 text-orange-400" />
            </div>
            <span className="font-heading font-black text-xs text-orange-300 tracking-wide uppercase block">
              CLASH SQUAD
            </span>
            <span className="text-[9px] text-slate-400 mt-0.5">1v1, 2v2, 4v4</span>
          </button>

          {/* 2. Battle Royale (Gold / Yellow) */}
          <button
            onClick={() => {
              setSelectedCategoryFilter('BR');
              setCreateCategory('BR');
              setCreateType('BR_SOLO');
            }}
            className={`rounded-2xl p-3 flex flex-col items-center justify-center text-center transition-all border ${
              selectedCategoryFilter === 'BR'
                ? 'bg-gradient-to-b from-[#713f12] to-[#422006] border-yellow-400 shadow-[0_0_15px_rgba(234,179,8,0.4)]'
                : 'bg-[#0a1412] border-yellow-500/30 hover:border-yellow-500/70'
            }`}
          >
            <div className="w-10 h-10 rounded-full bg-yellow-500/20 border border-yellow-400/80 flex items-center justify-center mb-1.5">
              <Shield className="w-5 h-5 text-yellow-400" />
            </div>
            <span className="font-heading font-black text-xs text-yellow-300 tracking-wide uppercase block">
              BATTLE ROYALE
            </span>
            <span className="text-[9px] text-slate-400 mt-0.5">Solo, Duo, Squad</span>
          </button>

          {/* 3. Lone Wolf (Cyan / Blue) */}
          <button
            onClick={() => {
              setSelectedCategoryFilter('LONE_WOLF');
              setCreateCategory('LONE_WOLF');
              setCreateType('LONE_WOLF_1V1');
            }}
            className={`rounded-2xl p-3 flex flex-col items-center justify-center text-center transition-all border ${
              selectedCategoryFilter === 'LONE_WOLF'
                ? 'bg-gradient-to-b from-[#0e3b43] to-[#082f49] border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.4)]'
                : 'bg-[#0a1412] border-cyan-500/30 hover:border-cyan-500/70'
            }`}
          >
            <div className="w-10 h-10 rounded-full bg-cyan-500/20 border border-cyan-400/80 flex items-center justify-center mb-1.5">
              <Zap className="w-5 h-5 text-cyan-400" />
            </div>
            <span className="font-heading font-black text-xs text-cyan-300 tracking-wide uppercase block">
              LONE WOLF
            </span>
            <span className="text-[9px] text-slate-400 mt-0.5">1v1 & 2v2 Cage</span>
          </button>
        </div>

        {selectedCategoryFilter !== 'ALL' && (
          <div className="flex justify-between items-center px-1">
            <span className="text-[11px] text-slate-400">
              Filtered by: <strong className="text-emerald-400">{selectedCategoryFilter}</strong>
            </span>
            <button
              onClick={() => setSelectedCategoryFilter('ALL')}
              className="text-[11px] text-cyan-400 hover:underline"
            >
              Show All Categories
            </button>
          </div>
        )}
      </div>

      {/* Navigation Tabs (Open, Incoming, Sent, Live, History) */}
      <div className="px-4 pt-3 pb-1">
        <div className="flex bg-[#071310] border border-slate-800 rounded-2xl p-1 gap-1 overflow-x-auto no-scrollbar">
          {[
            { id: 'OPEN', label: 'Open Lobby' },
            { id: 'INCOMING', label: 'Incoming' },
            { id: 'SENT', label: 'Sent' },
            { id: 'LIVE', label: 'Accepted & Live' },
            { id: 'HISTORY', label: 'History' },
          ].map((t) => {
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as any)}
                className={`py-2 px-3 text-[11px] font-bold rounded-xl whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-[#10e5a5] text-slate-950 shadow-[0_0_12px_rgba(16,229,165,0.4)]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Challenges List */}
      <div className="flex-1 px-4 py-3 space-y-3">
        {filteredChallenges.length === 0 ? (
          <div className="py-16 text-center bg-[#07120f] border border-slate-800 rounded-2xl p-6 space-y-3">
            <div className="w-14 h-14 mx-auto rounded-full bg-slate-800/80 flex items-center justify-center text-slate-400">
              <Swords className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-base text-slate-200">
                No Challenges in {activeTab}
              </h3>
              <p className="text-xs text-slate-400 max-w-xs mx-auto mt-1">
                Be the first to create a Free Fire 1v1, 2v2 or Squad match and challenge players for real cash!
              </p>
            </div>
            <button
              onClick={() => setShowCreateModal(true)}
              className="mt-2 bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider shadow-[0_0_15px_rgba(16,229,165,0.4)] active:scale-95"
            >
              + Create Challenge
            </button>
          </div>
        ) : (
          filteredChallenges.map((item) => {
            const isChallenger = item.challenger.userId === myId;
            const isTarget = (item.targetUid || '').trim().toLowerCase() === challengerUid.trim().toLowerCase() || item.opponent?.userId === myId;

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 space-y-3 transition-all ${
                  item.status === 'ONGOING'
                    ? 'bg-gradient-to-b from-[#091f19] to-[#061410] border-emerald-400 shadow-[0_0_20px_rgba(16,229,165,0.25)]'
                    : item.status === 'DISPUTED'
                    ? 'bg-gradient-to-b from-[#250d0d] to-[#130707] border-red-500/80'
                    : 'bg-[#081512] border-emerald-950/80 hover:border-emerald-500/40'
                }`}
              >
                {/* Header: ID, Category, Type, Status */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono font-bold text-xs text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-500/30">
                      {item.id}
                    </span>
                    <span className="font-bold text-[10px] text-slate-300 bg-slate-800 px-2 py-0.5 rounded uppercase">
                      {item.category} • {item.challengeType.replace(/_/g, ' ')}
                    </span>
                  </div>
                  {getStatusBadge(item.status)}
                </div>

                {/* Title */}
                <h3 className="font-heading font-bold text-base text-slate-100">
                  {item.title}
                </h3>

                {/* Matchup Faceoff (Challenger vs Opponent) */}
                <div className="flex items-center justify-between bg-[#040907] border border-slate-800/80 rounded-xl p-3 text-xs">
                  {/* Challenger */}
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-8 h-8 rounded-full bg-gradient-to-tr ${
                        item.challenger.avatarBg || 'from-orange-500 to-red-600'
                      } flex items-center justify-center font-bold text-[10px] text-white`}
                    >
                      {item.challenger.displayName.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-200 block truncate max-w-[90px]">
                        {item.challenger.displayName}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {item.challenger.freeFireUid}
                      </span>
                    </div>
                  </div>

                  <span className="font-black text-amber-400 text-sm italic px-2">VS</span>

                  {/* Opponent */}
                  <div className="flex items-center gap-2 text-right">
                    <div>
                      <span className="font-semibold text-slate-200 block truncate max-w-[90px]">
                        {item.opponent?.displayName || (item.isPublicOpen ? 'Open to Anyone' : 'Invited Player')}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {item.opponent?.freeFireUid ? `${item.opponent.freeFireUid}` : item.targetUid ? `${item.targetUid}` : 'Awaiting Match'}
                      </span>
                    </div>
                    <div
                      className={`w-8 h-8 rounded-full bg-gradient-to-tr ${
                        item.opponent?.avatarBg || 'from-slate-700 to-slate-800'
                      } flex items-center justify-center font-bold text-[10px] text-white`}
                    >
                      {item.opponent ? item.opponent.displayName.slice(0, 2).toUpperCase() : '?'}
                    </div>
                  </div>
                </div>

                {/* Rules & Stakes Row */}
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-[#050e0b] border border-slate-800 rounded-xl p-2">
                    <span className="text-[9px] uppercase font-bold text-slate-400 block">Stake</span>
                    <span className="font-bold text-slate-100 font-mono"><span className="rupee font-sans">₹</span>{item.entryFee}</span>
                  </div>
                  <div className="bg-[#050e0b] border border-slate-800 rounded-xl p-2">
                    <span className="text-[9px] uppercase font-bold text-slate-400 block">Prize Pool</span>
                    <span className="font-bold text-amber-400 font-mono"><span className="rupee font-sans">₹</span>{item.prizePool}</span>
                  </div>
                  <div className="bg-[#050e0b] border border-slate-800 rounded-xl p-2">
                    <span className="text-[9px] uppercase font-bold text-slate-400 block">Rules</span>
                    <span className="font-bold text-cyan-400 text-[10px] truncate block">
                      Ammo {item.rules.limitedAmmo} • {item.rules.rounds} Rnds
                    </span>
                  </div>
                </div>

                {/* Room ID quick alert if ONGOING and user is participant */}
                {item.status === 'ONGOING' && item.roomId && (
                  <div className="bg-emerald-950/70 border border-emerald-500/60 rounded-xl p-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10px] font-bold text-emerald-400 uppercase block">
                        🔑 Room Credentials Released
                      </span>
                      <span className="font-mono text-slate-100">
                        Room: <strong>{item.roomId}</strong> | Pass: <strong>{item.roomPassword}</strong>
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedChallengeId(item.id);
                        navigateTo('challenge_detail' as any);
                      }}
                      className="bg-[#10e5a5] text-slate-950 px-3 py-1 rounded-lg font-bold text-[10px] uppercase shrink-0"
                    >
                      Join Match →
                    </button>
                  </div>
                )}

                {/* Action Buttons based on status & role */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    onClick={() => {
                      setSelectedChallengeId(item.id);
                      navigateTo('challenge_detail' as any);
                    }}
                    className="flex-1 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Match Details</span>
                  </button>

                  {/* Accept button for OPEN or PENDING challenges */}
                  {item.status === 'OPEN' && !isChallenger && (
                    <button
                      onClick={() => handleAccept(item.id)}
                      className="py-2 px-5 rounded-xl bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold text-xs uppercase tracking-wider shadow-[0_0_12px_rgba(16,229,165,0.4)] active:scale-95"
                    >
                      Accept (₹{item.entryFee})
                    </button>
                  )}

                  {item.status === 'PENDING' && isTarget && (
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => handleAccept(item.id)}
                        className="py-2 px-4 rounded-xl bg-[#10e5a5] text-slate-950 font-bold text-xs uppercase active:scale-95"
                      >
                        Accept
                      </button>
                      <button
                        onClick={() => handleReject(item.id)}
                        className="py-2 px-3 rounded-xl bg-red-950/80 text-red-300 border border-red-500/40 font-bold text-xs active:scale-95"
                      >
                        Reject
                      </button>
                    </div>
                  )}

                  {/* Cancel button for challenger if not yet accepted */}
                  {['OPEN', 'PENDING'].includes(item.status) && isChallenger && (
                    <button
                      onClick={() => handleCancel(item.id)}
                      className="py-2 px-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-400 hover:text-red-400 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  )}

                  {/* Rematch button for completed matches */}
                  {item.status === 'COMPLETED' && (
                    <button
                      onClick={() => handleRematch(item.id)}
                      className="py-2 px-3 rounded-xl bg-orange-950 border border-orange-500/60 text-orange-400 font-bold text-xs flex items-center gap-1 active:scale-95"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Rematch</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Floating Create Challenge Button */}
      <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 max-w-md w-full px-4 select-none">
        <button
          onClick={() => setShowCreateModal(true)}
          className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-orange-500 via-amber-500 to-yellow-500 hover:brightness-110 text-slate-950 font-cyber font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(245,158,11,0.6)] active:scale-[0.98] transition-all"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
          <span>Create Free Fire Challenge</span>
        </button>
      </div>

      {/* Create Challenge Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border-2 border-orange-500/80 rounded-3xl p-5 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-orange-400">
                  New Free Fire Match
                </span>
                <h3 className="font-heading font-bold text-lg text-slate-100">
                  Create Challenge
                </h3>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-100 text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="flex-1 overflow-y-auto space-y-3.5 pr-1 text-xs">
              {/* Category selector (CS, BR, Lone Wolf) */}
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  1. SELECT GAME MODE
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['CS', 'BR', 'LONE_WOLF'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCreateCategory(cat);
                        if (cat === 'CS') setCreateType('CS_1V1');
                        if (cat === 'BR') setCreateType('BR_SOLO');
                        if (cat === 'LONE_WOLF') setCreateType('LONE_WOLF_1V1');
                      }}
                      className={`py-2 px-1 rounded-xl font-bold text-xs border text-center transition-all ${
                        createCategory === cat
                          ? 'border-orange-400 bg-orange-950/60 text-orange-300'
                          : 'border-slate-800 bg-[#050c0a] text-slate-400'
                      }`}
                    >
                      {cat === 'CS' ? 'Clash Squad' : cat === 'BR' ? 'Battle Royale' : 'Lone Wolf'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Match Type selector */}
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  2. MATCH TYPE
                </label>
                <select
                  value={createType}
                  onChange={(e) => setCreateType(e.target.value as any)}
                  className="w-full bg-[#050c0a] border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 font-semibold focus:outline-none"
                >
                  {categoryConfigs
                    .find((c) => c.id === createCategory)
                    ?.types.filter((t) => t.enabled)
                    .map((t) => (
                      <option key={t.type} value={t.type}>
                        {t.label}
                      </option>
                    ))}
                </select>
              </div>

              {/* Target Opponent / Public toggle */}
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  3. CHALLENGE TARGET
                </label>
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => setIsPublic(true)}
                    className={`py-2 rounded-xl font-bold border text-xs ${
                      isPublic
                        ? 'border-emerald-400 bg-emerald-950/60 text-emerald-300'
                        : 'border-slate-800 bg-[#050c0a] text-slate-400'
                    }`}
                  >
                    Public Open Lobby
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPublic(false)}
                    className={`py-2 rounded-xl font-bold border text-xs ${
                      !isPublic
                        ? 'border-cyan-400 bg-cyan-950/60 text-cyan-300'
                        : 'border-slate-800 bg-[#050c0a] text-slate-400'
                    }`}
                  >
                    Direct Challenge (Name)
                  </button>
                </div>

                {!isPublic && (
                  <div>
                    <input
                      type="text"
                      required
                      placeholder="Opponent's in-game name"
                      value={targetUid}
                      onChange={(e) => setTargetUid(e.target.value)}
                      className="w-full bg-[#050c0a] border border-cyan-500/60 rounded-xl px-3 py-2 text-slate-100 font-mono"
                    />
                  </div>
                )}
              </div>

              {/* Challenger UID */}
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  YOUR IN-GAME NAME
                </label>
                <input
                  type="text"
                  required
                  placeholder="Your in-game name"
                  value={challengerUid}
                  onChange={(e) => setChallengerUid(e.target.value)}
                  className="w-full bg-[#050c0a] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono"
                />
              </div>

              {/* Entry Stake & Prize Pool */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">
                    ENTRY STAKE PER PLAYER (₹)
                  </label>
                  <span className="text-[10px] text-amber-400 font-bold">
                    Winner Prize: ₹{Math.floor(entryFee * 1.8)}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {[20, 50, 100, 200].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setEntryFee(amt)}
                      className={`py-1.5 rounded-lg font-bold font-mono border ${
                        entryFee === amt
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                          : 'bg-[#050c0a] border-slate-800 text-slate-400'
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                </div>
                <NumInput
                  
                  min="10"
                  max="5000"
                  value={entryFee}
                  onChange={(e) => setEntryFee(Number(e.target.value))}
                  className="w-full bg-[#050c0a] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono font-bold"
                />
              </div>

              {/* Match Rules Details */}
              <div className="bg-[#050c0a] border border-slate-800 rounded-2xl p-3 space-y-2.5">
                <span className="text-[10px] font-bold text-emerald-400 uppercase block">
                  ⚙️ CUSTOM MATCH RULES
                </span>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[9px] text-slate-400 block mb-1">GUN ATTRIBUTES</label>
                    <div className="flex rounded-lg overflow-hidden border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setGunAttrs('OFF')}
                        className={`flex-1 py-1 text-[10px] font-bold ${
                          gunAttrs === 'OFF' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        OFF
                      </button>
                      <button
                        type="button"
                        onClick={() => setGunAttrs('ON')}
                        className={`flex-1 py-1 text-[10px] font-bold ${
                          gunAttrs === 'ON' ? 'bg-orange-500 text-slate-950' : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        ON
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[9px] text-slate-400 block mb-1">LIMITED AMMO</label>
                    <div className="flex rounded-lg overflow-hidden border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setLimitedAmmo('YES')}
                        className={`flex-1 py-1 text-[10px] font-bold ${
                          limitedAmmo === 'YES' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        YES
                      </button>
                      <button
                        type="button"
                        onClick={() => setLimitedAmmo('NO')}
                        className={`flex-1 py-1 text-[10px] font-bold ${
                          limitedAmmo === 'NO' ? 'bg-orange-500 text-slate-950' : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        NO
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[9px] text-slate-400 block mb-1">CHARACTER SKILL</label>
                    <div className="flex rounded-lg overflow-hidden border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setCharSkill('YES')}
                        className={`flex-1 py-1 text-[10px] font-bold ${
                          charSkill === 'YES' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        YES
                      </button>
                      <button
                        type="button"
                        onClick={() => setCharSkill('NO')}
                        className={`flex-1 py-1 text-[10px] font-bold ${
                          charSkill === 'NO' ? 'bg-orange-500 text-slate-950' : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        NO
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[9px] text-slate-400 block mb-1">HEADSHOT ONLY</label>
                    <button
                      type="button"
                      onClick={() => setHeadshotOnly(!headshotOnly)}
                      className={`w-full py-1 text-[10px] font-bold rounded-lg border ${
                        headshotOnly
                          ? 'border-red-500 bg-red-950/60 text-red-300'
                          : 'border-slate-800 bg-slate-900 text-slate-400'
                      }`}
                    >
                      {headshotOnly ? 'HEADSHOT ONLY 🎯' : 'NORMAL COMBAT'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[9px] text-slate-400 block mb-1">CUSTOM NOTES / RESTRICTIONS</label>
                  <input
                    type="text"
                    placeholder="e.g. No grenades, desert eagle & M1887 only"
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    className="w-full bg-[#030605] border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 text-xs"
                  />
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-cyber font-black py-3 rounded-xl text-xs uppercase tracking-wider shadow-[0_0_20px_rgba(16,229,165,0.4)] active:scale-95 transition-all"
                >
                  Pay ₹{entryFee} Stake & Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
