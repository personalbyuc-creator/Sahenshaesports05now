import React, { useState } from 'react';
import {
  ShieldAlert,
  Key,
  CheckCircle2,
  XCircle,
  Settings,
  Flame,
  Award,
  AlertTriangle,
  ArrowLeft,
  DollarSign,
  TrendingUp,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useChallenge } from '../context/ChallengeContext';
import { TopBar } from '../components/TopBar';
import { GameCategory, ChallengeType } from '../types/challenges';
import { Coin } from '../components/Coin';

export const ChallengeAdminView: React.FC = () => {
  const { navigateTo } = useApp();
  const {
    challenges,
    categoryConfigs,
    adminSetRoomCredentials,
    adminVerifyResult,
    adminResolveDispute,
    adminCancelChallenge,
    adminToggleTypeEnabled,
  } = useChallenge();

  const [activeAdminTab, setActiveAdminTab] = useState<'MATCHES' | 'DISPUTES' | 'CONFIGS'>('MATCHES');
  const [roomModalChallengeId, setRoomModalChallengeId] = useState<string | null>(null);
  const [roomIdInput, setRoomIdInput] = useState('');
  const [roomPassInput, setRoomPassInput] = useState('');

  const [disputeModalId, setDisputeModalId] = useState<string | null>(null);
  const [disputeRuling, setDisputeRuling] = useState<'challenger_won' | 'opponent_won' | 'refund_both' | 'cancelled'>('challenger_won');
  const [disputeNotes, setDisputeNotes] = useState('');

  const [adminToast, setAdminToast] = useState<string | null>(null);

  const disputedChallenges = challenges.filter((c) => c.status === 'DISPUTED');
  const awaitingRoomChallenges = challenges.filter((c) => c.status === 'ACCEPTED' && !c.roomId);

  const handleSetRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomModalChallengeId || !roomIdInput || !roomPassInput) return;
    const res = await adminSetRoomCredentials(roomModalChallengeId, roomIdInput, roomPassInput);
    setAdminToast(res.message);
    setRoomModalChallengeId(null);
    setRoomIdInput('');
    setRoomPassInput('');
    setTimeout(() => setAdminToast(null), 3500);
  };

  const handleResolveDisputeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeModalId) return;
    const res = await adminResolveDispute(disputeModalId, disputeRuling, disputeNotes);
    setAdminToast(res.message);
    setDisputeModalId(null);
    setTimeout(() => setAdminToast(null), 3500);
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#040807] pb-28 select-none">
      <TopBar
        title="CHALLENGE ADMIN PANEL"
        showBack
        onBack={() => navigateTo('challenge_mode' as any)}
      />

      {/* Admin Stats Overview Bar */}
      <div className="grid grid-cols-4 gap-1.5 p-3 bg-[#081512] border-b border-emerald-950/80 text-center">
        <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800">
          <span className="text-[9px] text-slate-400 uppercase font-bold block">Total</span>
          <span className="font-mono font-bold text-slate-100 text-sm">{challenges.length}</span>
        </div>
        <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800">
          <span className="text-[9px] text-emerald-400 uppercase font-bold block">Live</span>
          <span className="font-mono font-bold text-emerald-400 text-sm">
            {challenges.filter((c) => c.status === 'ONGOING').length}
          </span>
        </div>
        <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800">
          <span className="text-[9px] text-red-400 uppercase font-bold block">Disputes</span>
          <span className="font-mono font-bold text-red-400 text-sm">
            {disputedChallenges.length}
          </span>
        </div>
        <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800">
          <span className="text-[9px] text-amber-400 uppercase font-bold block">Need Room</span>
          <span className="font-mono font-bold text-amber-400 text-sm">
            {awaitingRoomChallenges.length}
          </span>
        </div>
      </div>

      {adminToast && (
        <div className="p-3">
          <div className="bg-emerald-950/90 border border-emerald-400 text-emerald-300 text-xs p-2.5 rounded-xl text-center font-bold">
            {adminToast}
          </div>
        </div>
      )}

      {/* Admin Tabs */}
      <div className="px-4 pt-3 pb-1">
        <div className="flex bg-[#071310] border border-slate-800 rounded-2xl p-1 gap-1">
          <button
            onClick={() => setActiveAdminTab('MATCHES')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
              activeAdminTab === 'MATCHES'
                ? 'bg-[#10e5a5] text-slate-950 shadow-[0_0_12px_rgba(16,229,165,0.4)]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All Challenges
          </button>
          <button
            onClick={() => setActiveAdminTab('DISPUTES')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all relative ${
              activeAdminTab === 'DISPUTES'
                ? 'bg-[#10e5a5] text-slate-950 shadow-[0_0_12px_rgba(16,229,165,0.4)]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Disputes Queue ({disputedChallenges.length})
          </button>
          <button
            onClick={() => setActiveAdminTab('CONFIGS')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
              activeAdminTab === 'CONFIGS'
                ? 'bg-[#10e5a5] text-slate-950 shadow-[0_0_12px_rgba(16,229,165,0.4)]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Modes Config
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 px-4 py-3 space-y-3 max-w-md mx-auto w-full">
        {/* Tab 1: All Challenges */}
        {activeAdminTab === 'MATCHES' && (
          <div className="space-y-3">
            {challenges.map((item) => (
              <div
                key={item.id}
                className="bg-[#081512] border border-slate-800 rounded-2xl p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-emerald-400">{item.id}</span>
                    <span className="bg-slate-800 px-2 py-0.5 rounded text-[10px] font-bold">
                      {item.category}
                    </span>
                  </div>
                  <span className="font-bold text-[10px] uppercase text-amber-400 font-mono">
                    {item.status}
                  </span>
                </div>

                <div className="flex justify-between items-center text-slate-200">
                  <span className="font-semibold">{item.challenger.displayName}</span>
                  <span className="text-amber-400 font-black italic">VS</span>
                  <span className="font-semibold">{item.opponent?.displayName || 'Open Lobby'}</span>
                </div>

                <div className="flex justify-between items-center text-slate-400 text-[11px] bg-[#050c0a] p-2 rounded-xl border border-slate-900">
                  <span>Stake: <Coin />{item.entryFee}</span>
                  <span>Prize: <Coin />{item.prizePool}</span>
                  <span>Room: {item.roomId ? `${item.roomId} / ${item.roomPassword}` : 'Not set'}</span>
                </div>

                {/* Admin Quick Action Buttons */}
                <div className="flex items-center gap-2 pt-1">
                  {!item.roomId && ['ACCEPTED', 'OPEN', 'PENDING'].includes(item.status) && (
                    <button
                      onClick={() => {
                        setRoomModalChallengeId(item.id);
                        setRoomIdInput(Math.floor(1000000 + Math.random() * 9000000).toString());
                        setRoomPassInput(Math.floor(100 + Math.random() * 900).toString());
                      }}
                      className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-1.5 rounded-lg text-[11px] uppercase flex items-center justify-center gap-1 active:scale-95"
                    >
                      <Key className="w-3.5 h-3.5" />
                      <span>Set Room ID & Pass</span>
                    </button>
                  )}

                  {['ONGOING', 'SUBMITTED'].includes(item.status) && (
                    <div className="flex-1 flex gap-1.5">
                      <button
                        onClick={() => adminVerifyResult(item.id, item.challenger.userId)}
                        className="flex-1 bg-emerald-950 text-emerald-300 border border-emerald-500/60 font-bold py-1 rounded text-[10px]"
                      >
                        Award Challenger
                      </button>
                      {item.opponent && (
                        <button
                          onClick={() => adminVerifyResult(item.id, item.opponent!.userId)}
                          className="flex-1 bg-cyan-950 text-cyan-300 border border-cyan-500/60 font-bold py-1 rounded text-[10px]"
                        >
                          Award Opponent
                        </button>
                      )}
                    </div>
                  )}

                  {item.status !== 'CANCELLED' && item.status !== 'COMPLETED' && (
                    <button
                      onClick={() => adminCancelChallenge(item.id, 'Cancelled by Admin')}
                      className="px-2.5 py-1.5 rounded-lg bg-red-950/60 border border-red-500/40 text-red-300 text-[11px] font-bold"
                    >
                      Cancel & Refund
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tab 2: Disputes Queue */}
        {activeAdminTab === 'DISPUTES' && (
          <div className="space-y-3">
            {disputedChallenges.length === 0 ? (
              <div className="py-16 text-center bg-[#07120f] border border-slate-800 rounded-2xl p-6">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-2" />
                <h3 className="font-heading font-bold text-slate-100 text-sm">Dispute Queue Empty</h3>
                <p className="text-xs text-slate-400 mt-1">All Free Fire challenges are verified with zero pending conflicts.</p>
              </div>
            ) : (
              disputedChallenges.map((item) => (
                <div
                  key={item.id}
                  className="bg-[#140808] border-2 border-red-500 rounded-2xl p-4 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-red-400 font-bold font-mono">
                      <ShieldAlert className="w-4 h-4" />
                      <span>{item.id} • {item.challengeType}</span>
                    </div>
                    <span className="bg-red-500 text-white font-black text-[9px] px-2 py-0.5 rounded-full">
                      DISPUTED
                    </span>
                  </div>

                  <p className="text-slate-300 text-[11px]">
                    <strong>Reason:</strong> {item.dispute?.reason || 'Both players claimed victory.'}
                  </p>

                  {/* Screenshots inspection */}
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="bg-black/60 p-2 rounded-xl border border-slate-800">
                      <span className="text-[10px] text-orange-400 font-bold block mb-1">
                        Challenger: {item.challenger.displayName}
                      </span>
                      <span className="text-[10px] text-slate-300 block mb-1">
                        Claim: {item.challengerResult?.claimedWinner} ({item.challengerResult?.scoreChallenger}-{item.challengerResult?.scoreOpponent})
                      </span>
                      {item.challengerResult?.screenshotUrl && (
                        <img
                          src={item.challengerResult.screenshotUrl}
                          alt="Challenger proof"
                          className="w-full h-20 object-cover rounded"
                        />
                      )}
                    </div>

                    <div className="bg-black/60 p-2 rounded-xl border border-slate-800">
                      <span className="text-[10px] text-cyan-400 font-bold block mb-1">
                        Opponent: {item.opponent?.displayName}
                      </span>
                      <span className="text-[10px] text-slate-300 block mb-1">
                        Claim: {item.opponentResult?.claimedWinner} ({item.opponentResult?.scoreChallenger}-{item.opponentResult?.scoreOpponent})
                      </span>
                      {item.opponentResult?.screenshotUrl && (
                        <img
                          src={item.opponentResult.screenshotUrl}
                          alt="Opponent proof"
                          className="w-full h-20 object-cover rounded"
                        />
                      )}
                    </div>
                  </div>

                  {/* Resolve Ruling Button */}
                  <button
                    onClick={() => {
                      setDisputeModalId(item.id);
                      setDisputeNotes('Admin verified in-game kill log and match screenshot.');
                    }}
                    className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold py-2.5 rounded-xl text-xs uppercase"
                  >
                    Resolve Dispute & Issue Ruling
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* Tab 3: Modes Config (Enable / Disable Challenge Types) */}
        {activeAdminTab === 'CONFIGS' && (
          <div className="space-y-4">
            {categoryConfigs.map((cat) => (
              <div
                key={cat.id}
                className="bg-[#081512] border border-slate-800 rounded-2xl p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <h3 className="font-heading font-black text-sm text-slate-100 uppercase tracking-wide">
                    {cat.name}
                  </h3>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {cat.types.filter((t) => t.enabled).length}/{cat.types.length} Active
                  </span>
                </div>

                <div className="space-y-2">
                  {cat.types.map((typeObj) => (
                    <div
                      key={typeObj.type}
                      className="flex items-center justify-between bg-[#040907] p-2.5 rounded-xl border border-slate-800/80"
                    >
                      <div>
                        <span className="font-bold text-slate-200 block">{typeObj.label}</span>
                        <span className="text-[10px] text-slate-400">
                          {typeObj.defaultMap} • {typeObj.defaultRounds} Rounds
                        </span>
                      </div>

                      <button
                        onClick={() => adminToggleTypeEnabled(cat.id, typeObj.type)}
                        className={`px-3 py-1.5 rounded-xl font-bold text-[10px] uppercase transition-all flex items-center gap-1.5 ${
                          typeObj.enabled
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/80'
                            : 'bg-red-500/20 text-red-300 border border-red-500/40'
                        }`}
                      >
                        {typeObj.enabled ? 'Enabled ✓' : 'Disabled ✕'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Set Room Modal */}
      {roomModalChallengeId && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border-2 border-emerald-500 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-heading font-bold text-lg text-slate-100">
                Release Room ID ({roomModalChallengeId})
              </h3>
              <button onClick={() => setRoomModalChallengeId(null)} className="text-slate-400 p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleSetRoomSubmit} className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">
                  CUSTOM ROOM ID
                </label>
                <input
                  type="text"
                  required
                  value={roomIdInput}
                  onChange={(e) => setRoomIdInput(e.target.value)}
                  className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono font-bold"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">
                  CUSTOM ROOM PASSWORD
                </label>
                <input
                  type="text"
                  required
                  value={roomPassInput}
                  onChange={(e) => setRoomPassInput(e.target.value)}
                  className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono font-bold"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-bold py-2.5 rounded-xl uppercase text-xs tracking-wider"
                >
                  Publish Room to Match Players
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resolve Dispute Modal */}
      {disputeModalId && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border-2 border-amber-500 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-heading font-bold text-lg text-slate-100">
                Dispute Ruling ({disputeModalId})
              </h3>
              <button onClick={() => setDisputeModalId(null)} className="text-slate-400 p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleResolveDisputeSubmit} className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">
                  FINAL RULING
                </label>
                <select
                  value={disputeRuling}
                  onChange={(e) => setDisputeRuling(e.target.value as any)}
                  className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 font-bold"
                >
                  <option value="challenger_won">Award Challenger (Challenger Won)</option>
                  <option value="opponent_won">Award Opponent (Opponent Won)</option>
                  <option value="refund_both">Refund Stakes to Both Players</option>
                  <option value="cancelled">Cancel Match Due to Violation</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">
                  ADMIN RESOLUTION NOTES
                </label>
                <textarea
                  rows={2}
                  value={disputeNotes}
                  onChange={(e) => setDisputeNotes(e.target.value)}
                  className="w-full bg-[#040907] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 text-xs"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold py-2.5 rounded-xl uppercase text-xs tracking-wider"
                >
                  Apply Ruling & Distribute Funds
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
