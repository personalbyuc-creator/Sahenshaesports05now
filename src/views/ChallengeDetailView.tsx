import React, { useState } from 'react';
import {
  ArrowLeft,
  Swords,
  Copy,
  Check,
  ShieldAlert,
  Clock,
  Award,
  Upload,
  AlertTriangle,
  RotateCcw,
  Key,
  Flame,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useChallenge } from '../context/ChallengeContext';
import { TopBar } from '../components/TopBar';
import { sound } from '../utils/sound';
import { NumInput } from '../components/NumInput';

export const ChallengeDetailView: React.FC = () => {
  const { navigateTo } = useApp();
  const {
    challenges,
    selectedChallengeId,
    submitResult,
    requestRematch,
    isAdminMode,
    myId,
  } = useChallenge();

  const challenge = challenges.find((c) => c.id === selectedChallengeId);

  // Result submission state
  const [claimedWinner, setClaimedWinner] = useState<'challenger' | 'opponent'>('challenger');
  const [scoreChallenger, setScoreChallenger] = useState<number>(7);
  const [scoreOpponent, setScoreOpponent] = useState<number>(4);
  const [screenshotUrl, setScreenshotUrl] = useState<string>(
    'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=600&q=80'
  );
  const [proofNote, setProofNote] = useState<string>('');
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; error?: boolean } | null>(null);

  if (!challenge) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none">
        <p className="text-slate-400 text-sm">Challenge not found or expired.</p>
        <button
          onClick={() => navigateTo('challenge_mode' as any)}
          className="mt-4 bg-[#10e5a5] text-slate-950 font-bold px-4 py-2 rounded-xl text-xs uppercase"
        >
          Return to Challenge Arena
        </button>
      </div>
    );
  }

  const isChallenger = challenge.challenger.userId === myId;
  const isOpponent = challenge.opponent?.userId === myId;
  const isParticipant = isChallenger || isOpponent || isAdminMode;

  const handleCopy = (text: string, keyName: string) => {
    sound.playTap();
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(keyName);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleResultSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await submitResult(
      challenge.id,
      claimedWinner,
      scoreChallenger,
      scoreOpponent,
      screenshotUrl,
      proofNote
    );
    setToastMsg({ text: res.message, error: !res.success });
    setShowSubmitModal(false);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleRematchClick = async () => {
    const res = await requestRematch(challenge.id);
    setToastMsg({ text: res.message, error: !res.success });
    setTimeout(() => setToastMsg(null), 4000);
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#040807] pb-28 select-none">
      <TopBar
        title={challenge.id}
        showBack
        onBack={() => navigateTo('challenge_mode' as any)}
      />

      {/* Subheader with Status */}
      <div className="px-4 py-2 bg-[#091512] border-b border-emerald-950/80 flex items-center justify-between text-xs">
        <span className="font-mono text-emerald-400 font-bold tracking-wider">
          {challenge.category} • {challenge.challengeType.replace(/_/g, ' ')}
        </span>
        <span className="font-bold text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase">
          {challenge.status}
        </span>
      </div>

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

      <div className="flex-1 px-4 py-3 space-y-4 max-w-md mx-auto w-full">
        {/* Title & Scheduled Time */}
        <div>
          <h1 className="font-heading font-black text-xl text-slate-100 tracking-wide">
            {challenge.title}
          </h1>
          <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>Scheduled: {challenge.scheduledTime}</span>
          </p>
        </div>

        {/* Faceoff Card (Requirement 3: Challenger and Opponent details) */}
        <div className="bg-[#081512] border border-emerald-950/80 rounded-2xl p-4 space-y-3">
          <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
            ⚔️ PLAYERS FACEOFF
          </span>

          <div className="grid grid-cols-2 gap-3 relative">
            {/* Center VS Badge */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center shadow-[0_0_12px_rgba(251,191,36,0.8)]">
              VS
            </div>

            {/* Challenger Card */}
            <div className="bg-[#050c0a] border border-slate-800 rounded-xl p-3 flex flex-col items-center text-center">
              <span className="text-[9px] uppercase font-bold text-orange-400 mb-1">
                Challenger (Host)
              </span>
              <div
                className={`w-12 h-12 rounded-full bg-gradient-to-tr ${
                  challenge.challenger.avatarBg || 'from-orange-500 to-red-600'
                } flex items-center justify-center font-bold text-sm text-white mb-2 shadow-md`}
              >
                {challenge.challenger.displayName.slice(0, 2).toUpperCase()}
              </div>
              <h4 className="font-bold text-slate-100 text-xs truncate w-full">
                {challenge.challenger.displayName}
              </h4>
              <span className="font-mono text-[10px] text-emerald-400 mt-0.5">
                FF UID: {challenge.challenger.freeFireUid}
              </span>
            </div>

            {/* Opponent Card */}
            <div className="bg-[#050c0a] border border-slate-800 rounded-xl p-3 flex flex-col items-center text-center">
              <span className="text-[9px] uppercase font-bold text-cyan-400 mb-1">
                Opponent
              </span>
              <div
                className={`w-12 h-12 rounded-full bg-gradient-to-tr ${
                  challenge.opponent?.avatarBg || 'from-slate-700 to-slate-800'
                } flex items-center justify-center font-bold text-sm text-white mb-2 shadow-md`}
              >
                {challenge.opponent ? challenge.opponent.displayName.slice(0, 2).toUpperCase() : '?'}
              </div>
              <h4 className="font-bold text-slate-100 text-xs truncate w-full">
                {challenge.opponent?.displayName || (challenge.isPublicOpen ? 'Awaiting Accept' : 'Invited Player')}
              </h4>
              <span className="font-mono text-[10px] text-cyan-400 mt-0.5">
                {challenge.opponent ? `FF UID: ${challenge.opponent.freeFireUid}` : challenge.targetUid ? `Target UID: ${challenge.targetUid}` : 'Open Lobby'}
              </span>
            </div>
          </div>
        </div>

        {/* Stakes & Prize Pool Card */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-[#081512] border border-slate-800 rounded-2xl p-3 text-center">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">
              Entry Stake
            </span>
            <span className="font-cyber font-bold text-lg text-slate-100">
              <span className="rupee font-sans">₹</span>{challenge.entryFee}
            </span>
            <span className="text-[9px] text-slate-500 block">Per player</span>
          </div>

          <div className="bg-[#081512] border border-amber-500/40 rounded-2xl p-3 text-center shadow-[0_0_15px_rgba(245,158,11,0.15)]">
            <span className="text-[10px] uppercase font-bold text-amber-400 block">
              Winner Prize
            </span>
            <span className="font-cyber font-black text-xl text-amber-400">
              <span className="rupee font-sans">₹</span>{challenge.prizePool}
            </span>
            <span className="text-[9px] text-emerald-400 block">10% Platform Commission</span>
          </div>
        </div>

        {/* Room ID & Password (Strictly visible to participants & admin) */}
        <div className="bg-[#081512] border border-emerald-500/60 rounded-2xl p-4 space-y-3 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Key className="w-4 h-4 text-emerald-400" />
              <h3 className="font-heading font-bold text-sm text-slate-100 uppercase tracking-wide">
                Custom Room Credentials
              </h3>
            </div>
            {challenge.roomId ? (
              <span className="bg-emerald-500 text-slate-950 font-bold text-[9px] px-2 py-0.5 rounded-full uppercase">
                Active Room
              </span>
            ) : (
              <span className="text-[10px] text-amber-400">Waiting For Admin</span>
            )}
          </div>

          {challenge.roomId && isParticipant ? (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-[#050c0a] border border-slate-800 rounded-xl p-2.5 flex items-center justify-between">
                <div>
                  <span className="text-[9px] text-slate-400 block uppercase font-bold">Room ID</span>
                  <span className="font-mono font-bold text-slate-100 text-sm">
                    {challenge.roomId}
                  </span>
                </div>
                <button
                  onClick={() => handleCopy(challenge.roomId!, 'room')}
                  className="p-1.5 text-slate-400 hover:text-emerald-400 transition-colors"
                  aria-label="Copy Room ID"
                >
                  {copiedKey === 'room' ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>

              <div className="bg-[#050c0a] border border-slate-800 rounded-xl p-2.5 flex items-center justify-between">
                <div>
                  <span className="text-[9px] text-slate-400 block uppercase font-bold">Password</span>
                  <span className="font-mono font-bold text-slate-100 text-sm">
                    {challenge.roomPassword}
                  </span>
                </div>
                <button
                  onClick={() => handleCopy(challenge.roomPassword!, 'pass')}
                  className="p-1.5 text-slate-400 hover:text-emerald-400 transition-colors"
                  aria-label="Copy Room Password"
                >
                  {copiedKey === 'pass' ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          ) : challenge.roomId && !isParticipant ? (
            <div className="bg-[#040807] border border-slate-800 p-3 rounded-xl text-center">
              <p className="text-xs text-slate-400">
                🔒 Room credentials are encrypted and only accessible by participating players.
              </p>
            </div>
          ) : (
            <div className="bg-[#040807] border border-slate-800 p-3 rounded-xl text-center">
              <p className="text-xs text-slate-400">
                Credentials will be released automatically once both players confirm readiness.
              </p>
            </div>
          )}
        </div>

        {/* Match Rules Sheet */}
        <div className="bg-[#081512] border border-slate-800 rounded-2xl p-4 space-y-2.5">
          <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
            📜 OFFICIAL MATCH RULES
          </span>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800/80 flex justify-between">
              <span className="text-slate-400">Map:</span>
              <span className="font-bold text-slate-200">{challenge.rules.mapName}</span>
            </div>
            <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800/80 flex justify-between">
              <span className="text-slate-400">Rounds:</span>
              <span className="font-bold text-slate-200">{challenge.rules.rounds} Rounds</span>
            </div>
            <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800/80 flex justify-between">
              <span className="text-slate-400">Gun Attrs:</span>
              <span className={`font-bold ${challenge.rules.gunAttributes === 'OFF' ? 'text-emerald-400' : 'text-orange-400'}`}>
                {challenge.rules.gunAttributes}
              </span>
            </div>
            <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800/80 flex justify-between">
              <span className="text-slate-400">Limited Ammo:</span>
              <span className={`font-bold ${challenge.rules.limitedAmmo === 'YES' ? 'text-emerald-400' : 'text-orange-400'}`}>
                {challenge.rules.limitedAmmo}
              </span>
            </div>
            <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800/80 flex justify-between">
              <span className="text-slate-400">Char Skill:</span>
              <span className="font-bold text-slate-200">{challenge.rules.characterSkill}</span>
            </div>
            <div className="bg-[#050c0a] p-2 rounded-xl border border-slate-800/80 flex justify-between">
              <span className="text-slate-400">Headshot Only:</span>
              <span className={`font-bold ${challenge.rules.headshotOnly ? 'text-red-400' : 'text-slate-300'}`}>
                {challenge.rules.headshotOnly ? 'YES 🎯' : 'NO'}
              </span>
            </div>
          </div>

          {challenge.rules.customNote && (
            <div className="bg-[#050c0a] p-2.5 rounded-xl border border-slate-800 text-[11px] text-slate-300">
              <strong className="text-amber-400">Note:</strong> {challenge.rules.customNote}
            </div>
          )}
        </div>

        {/* Dispute Box if Disputed */}
        {challenge.status === 'DISPUTED' && (
          <div className="bg-red-950/60 border-2 border-red-500 rounded-2xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-red-400">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <h3 className="font-heading font-black text-sm uppercase">
                Match In Dispute • Under Review
              </h3>
            </div>
            <p className="text-xs text-red-200">
              Both players have submitted conflicting match results. The Sahensha Esports Admin team is verifying the game logs and in-game kill screenshots.
            </p>
            {challenge.dispute?.reason && (
              <p className="text-[11px] text-red-300/80 font-mono bg-red-950 p-2 rounded-lg border border-red-500/40">
                Dispute Reason: {challenge.dispute.reason}
              </p>
            )}
          </div>
        )}

        {/* Winner Banner if Completed */}
        {challenge.status === 'COMPLETED' && (
          <div className="bg-emerald-950/60 border-2 border-emerald-400 rounded-2xl p-4 flex items-center justify-between shadow-[0_0_20px_rgba(16,229,165,0.3)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center text-emerald-400">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[9px] uppercase font-bold text-emerald-400 block">
                  Match Winner Declared
                </span>
                <h3 className="font-heading font-black text-base text-slate-100">
                  {challenge.verifiedWinnerId === challenge.challenger.userId
                    ? challenge.challenger.displayName
                    : challenge.opponent?.displayName || 'Winner'}
                </h3>
                <span className="text-xs text-amber-400 font-bold font-mono">
                  Prize Credited: ₹{challenge.prizePool}
                </span>
              </div>
            </div>

            <button
              onClick={handleRematchClick}
              className="py-2 px-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold text-xs uppercase flex items-center gap-1.5 active:scale-95 transition-all shadow-md"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Rematch</span>
            </button>
          </div>
        )}

        {/* Submit Match Result Button (Requirement 4) */}
        {['ACCEPTED', 'ONGOING'].includes(challenge.status) && isParticipant && (
          <div className="pt-2">
            <button
              onClick={() => setShowSubmitModal(true)}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 hover:brightness-110 text-slate-950 font-cyber font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(20,184,166,0.4)] active:scale-95 transition-all"
            >
              <Upload className="w-4 h-4 stroke-[2.5]" />
              <span>Submit Match Result & Screenshot</span>
            </button>
          </div>
        )}
      </div>

      {/* Result Submission Modal (Requirement 4) */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091512] border-2 border-emerald-500 rounded-3xl p-5 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-emerald-400">
                  Match Declaration
                </span>
                <h3 className="font-heading font-bold text-lg text-slate-100">
                  Submit Result ({challenge.id})
                </h3>
              </div>
              <button
                onClick={() => setShowSubmitModal(false)}
                className="text-slate-400 hover:text-slate-100 text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleResultSubmit} className="flex-1 overflow-y-auto space-y-3.5 pr-1 text-xs">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  1. WHO WON THE MATCH?
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setClaimedWinner('challenger')}
                    className={`py-2 px-3 rounded-xl font-bold border text-xs ${
                      claimedWinner === 'challenger'
                        ? 'border-emerald-400 bg-emerald-950/60 text-emerald-300'
                        : 'border-slate-800 bg-[#050c0a] text-slate-400'
                    }`}
                  >
                    {challenge.challenger.displayName} (Challenger)
                  </button>
                  <button
                    type="button"
                    onClick={() => setClaimedWinner('opponent')}
                    className={`py-2 px-3 rounded-xl font-bold border text-xs ${
                      claimedWinner === 'opponent'
                        ? 'border-cyan-400 bg-cyan-950/60 text-cyan-300'
                        : 'border-slate-800 bg-[#050c0a] text-slate-400'
                    }`}
                  >
                    {challenge.opponent?.displayName || 'Opponent'}
                  </button>
                </div>
              </div>

              {/* Final Round Score */}
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  2. FINAL ROUND SCORE (e.g. 7 - 4)
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-[9px] text-slate-400 block mb-0.5">
                      {challenge.challenger.displayName}
                    </span>
                    <NumInput
                      
                      min="0"
                      max="15"
                      value={scoreChallenger}
                      onChange={(e) => setScoreChallenger(Number(e.target.value))}
                      className="w-full bg-[#050c0a] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono font-bold text-center"
                    />
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400 block mb-0.5">
                      {challenge.opponent?.displayName || 'Opponent'}
                    </span>
                    <NumInput
                      
                      min="0"
                      max="15"
                      value={scoreOpponent}
                      onChange={(e) => setScoreOpponent(Number(e.target.value))}
                      className="w-full bg-[#050c0a] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono font-bold text-center"
                    />
                  </div>
                </div>
              </div>

              {/* Screenshot Proof */}
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  3. VICTORY SCREENSHOT PROOF URL
                </label>
                <input
                  type="url"
                  required
                  value={screenshotUrl}
                  onChange={(e) => setScreenshotUrl(e.target.value)}
                  className="w-full bg-[#050c0a] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 text-xs font-mono mb-2"
                />

                {/* Screenshot Preview */}
                <div className="w-full h-32 rounded-xl border border-slate-800 bg-slate-950 overflow-hidden relative">
                  <img
                    src={screenshotUrl}
                    alt="Match proof screenshot"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-1 right-2 text-[9px] bg-black/70 px-2 py-0.5 rounded text-slate-300">
                    Live Proof Preview
                  </span>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  OPTIONAL NOTES / DISPUTE EXPLANATION
                </label>
                <textarea
                  rows={2}
                  placeholder="Provide any match notes, disconnects or rules infractions..."
                  value={proofNote}
                  onChange={(e) => setProofNote(e.target.value)}
                  className="w-full bg-[#050c0a] border border-slate-700 rounded-xl px-3 py-2 text-slate-100 text-xs"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full bg-[#10e5a5] hover:bg-[#00f2fe] text-slate-950 font-cyber font-black py-3 rounded-xl text-xs uppercase tracking-wider shadow-[0_0_15px_rgba(16,229,165,0.4)] active:scale-95 transition-all"
                >
                  Verify & Declare Match Result
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
