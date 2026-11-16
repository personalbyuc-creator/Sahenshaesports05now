import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import {
  GameCategory,
  ChallengeType,
  ChallengeItem,
  ChallengeResult,
  ChallengeCategoryConfig,
  MatchRules,
} from '../types/challenges';
import {
  DEFAULT_CATEGORY_CONFIGS,
  DEFAULT_COMMISSION_PERCENT,
  calculateChallengePrizePool,
  validateChallengeCreation,
  evaluateMatchResults,
} from '../utils/challenges';
import { useApp } from './AppContext';
import { sound } from '../utils/sound';
import { db } from '../config/firebase';
import { ref, set, update, remove, onValue, runTransaction } from 'firebase/database';
import { debitWallet, friendlyError } from '../services/wallet';
import { settleChallenge, autoOutcome, Outcome } from '../services/challenges';
import { notifyUser } from '../services/notify';
import { makeId, toList } from '../utils/format';

type Res = { success: boolean; message: string };

interface ChallengeContextType {
  challenges: ChallengeItem[];
  categoryConfigs: ChallengeCategoryConfig[];
  selectedChallengeId: string | null;
  setSelectedChallengeId: (id: string | null) => void;
  /** true only for the verified admin – shows room credentials of every challenge */
  isAdminMode: boolean;
  /** uid of the logged-in player (replaces the old hard-coded 'current-user') */
  myId: string;

  createChallenge: (params: {
    category: GameCategory;
    challengeType: ChallengeType;
    isPublicOpen: boolean;
    targetUid?: string;
    challengerUid: string;
    entryFee: number;
    rules: MatchRules;
  }) => Promise<Res & { challengeId?: string }>;
  acceptChallenge: (challengeId: string, myFfUid: string) => Promise<Res>;
  rejectChallenge: (challengeId: string) => Promise<Res>;
  cancelChallenge: (challengeId: string) => Promise<Res>;
  submitResult: (
    challengeId: string,
    claimedWinner: 'challenger' | 'opponent',
    scoreChallenger: number,
    scoreOpponent: number,
    screenshotUrl: string,
    proofNote?: string
  ) => Promise<Res>;
  requestRematch: (challengeId: string) => Promise<Res>;

  adminSetRoomCredentials: (challengeId: string, roomId: string, password: string) => Promise<Res>;
  adminVerifyResult: (challengeId: string, winnerUserId: string) => Promise<Res>;
  adminResolveDispute: (
    challengeId: string,
    ruling: 'challenger_won' | 'opponent_won' | 'refund_both' | 'cancelled',
    notes: string
  ) => Promise<Res>;
  adminCancelChallenge: (challengeId: string, reason: string) => Promise<Res>;
  adminToggleTypeEnabled: (category: GameCategory, type: ChallengeType) => void;
  adminCommissionPercent: number;
  setAdminCommissionPercent: (percent: number) => void;
}

const ChallengeContext = createContext<ChallengeContextType | undefined>(undefined);

const isLegacyMock = (c: ChallengeItem) =>
  [c.challenger?.userId, c.opponent?.userId].some((u) => u === 'current-user' || (u || '').startsWith('usr-bot-'));

export const ChallengeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, user, isAdmin: isRealAdmin, can, showToast } = useApp();
  const isAdmin = isRealAdmin || can('duels'); // staff with the Duels permission can run room / dispute actions
  const myId = firebaseUser?.uid || '';
  const [raw, setRaw] = useState<ChallengeItem[]>([]);
  const [rooms, setRooms] = useState<Record<string, { roomId: string; roomPassword: string; releasedAt?: number }>>({});
  const [categoryConfigs, setCategoryConfigs] = useState<ChallengeCategoryConfig[]>(DEFAULT_CATEGORY_CONFIGS);
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null);
  const [commission, setCommission] = useState<number>(DEFAULT_COMMISSION_PERCENT);
  const [settlements, setSettlements] = useState<Record<string, any>>({});

  useEffect(() => {
    if (!myId) {
      setRaw([]);
      return;
    }
    const u1 = onValue(ref(db, 'challenges'), (s) => setRaw(toList<ChallengeItem>(s.val()).filter((c) => !isLegacyMock(c))), () => {});
    const u2 = onValue(ref(db, 'config/commission'), (s) => s.exists() && setCommission(Number(s.val()) || DEFAULT_COMMISSION_PERCENT), () => {});
    return () => {
      u1();
      u2();
    };
  }, [myId]);

  // Admin: read every room + every settlement. Players: only the rooms of challenges they are in.
  const mineKey = raw
    .filter((c) => c.challenger.userId === myId || c.opponent?.userId === myId)
    .map((c) => c.id)
    .join(',');
  useEffect(() => {
    if (!myId) return;
    const unsubs: (() => void)[] = [];
    if (isAdmin) {
      unsubs.push(onValue(ref(db, 'challengeRooms'), (s) => setRooms(s.val() || {}), () => {}));
      unsubs.push(onValue(ref(db, 'challengeSettlements'), (s) => setSettlements(s.val() || {}), () => {}));
    } else {
      mineKey.split(',').filter(Boolean).forEach((id) => {
        unsubs.push(onValue(ref(db, `challengeRooms/${id}`), (s) => setRooms((p) => ({ ...p, [id]: s.val() })), () => {}));
      });
    }
    return () => unsubs.forEach((u) => u());
  }, [myId, isAdmin, mineKey]);

  const challenges = useMemo(
    () =>
      raw
        .filter((c) => (c.status as string) !== 'creating')
        .map((c) => (rooms[c.id] ? { ...c, roomId: rooms[c.id].roomId, roomPassword: rooms[c.id].roomPassword, roomReleasedAt: rooms[c.id].releasedAt ? new Date(rooms[c.id].releasedAt!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : c.roomReleasedAt } : { ...c, roomId: undefined, roomPassword: undefined }))
        .sort((a, b) => ((b as any).createdAtMs || 0) - ((a as any).createdAtMs || 0)),
    [raw, rooms]
  );

  // Admin session automatically pays / refunds finished challenges exactly once.
  const inflight = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!isAdmin) return;
    raw.forEach((c) => {
      if (settlements[c.id]?.status === 'done' || settlements[c.id]?.status === 'review') return;
      const out = autoOutcome(c);
      if (!out || inflight.current.has(c.id)) return;
      if (out.type === 'refund' && !c.opponent && c.status !== 'CANCELLED' && c.status !== 'REJECTED') return;
      inflight.current.add(c.id);
      settleChallenge(c, out).finally(() => setTimeout(() => inflight.current.delete(c.id), 15000));
    });
  }, [raw, settlements, isAdmin]);

  const find = (id: string) => raw.find((c) => c.id === id);
  const fail = (e: unknown): Res => ({ success: false, message: friendlyError(e) });

  // Firebase rejects `undefined` anywhere in the object ("set failed: value argument contains undefined")
  const stripUndefined = <T,>(v: T): T => JSON.parse(JSON.stringify(v === undefined ? null : v));

  const createChallenge: ChallengeContextType['createChallenge'] = async (p) => {
    sound.playTap();
    if (!myId) return { success: false, message: 'Please login again.' };
    const v = validateChallengeCreation({ ...p, userBalance: 1e9 });
    if (!v.valid) return { success: false, message: v.error || 'Failed to create challenge.' };
    const id = makeId('CH');
    const typeConfig = categoryConfigs.flatMap((c) => c.types).find((t) => t.type === p.challengeType);
    const item: ChallengeItem & { createdAtMs: number } = {
      id,
      category: p.category,
      challengeType: p.challengeType,
      title: `${typeConfig?.label || p.challengeType} • ${p.entryFee} Coins Stake`,
      challenger: { userId: myId, displayName: user?.name || 'Player', freeFireUid: p.challengerUid, avatarBg: 'from-emerald-500 to-teal-600', isHost: true },
      isPublicOpen: p.isPublicOpen,
      ...(p.targetUid ? { targetUid: p.targetUid } : {}),
      entryFee: p.entryFee,
      prizePool: calculateChallengePrizePool(p.entryFee, commission),
      rules: { ...p.rules, customNote: p.rules.customNote || '' },
      scheduledTime: 'Within 15 mins of accept',
      status: p.isPublicOpen ? 'OPEN' : 'PENDING',
      createdAt: 'Just now',
      createdAtMs: Date.now(),
    };
    try {
      await set(ref(db, `challenges/${id}`), stripUndefined({ ...item, status: 'creating' }));
      const paid = await debitWallet(myId, p.entryFee, `chal-${id}-c`, { bonusPct: 0 });
      if (!paid.ok) {
        await remove(ref(db, `challenges/${id}`)).catch(() => {});
        return { success: false, message: paid.error || 'Failed to debit wallet' };
      }
      await update(ref(db, `challenges/${id}`), { status: item.status });
      sound.playCoin();
      return {
        success: true,
        challengeId: id,
        message: p.isPublicOpen
          ? `Open Challenge ${id} created! ${p.entryFee} Coins stake locked. Waiting for a player to accept.`
          : `Challenge ${id} sent to ${p.targetUid}! ${p.entryFee} Coins stake locked.`,
      };
    } catch (e) {
      return fail(e);
    }
  };

  const acceptChallenge: ChallengeContextType['acceptChallenge'] = async (id, myFfUid) => {
    sound.playTap();
    const c = find(id);
    if (!c || !myId) return { success: false, message: 'Challenge not found.' };
    if (c.challenger.userId === myId) return { success: false, message: 'You cannot accept your own challenge.' };
    if (c.targetUid && myFfUid.trim().toLowerCase() !== c.targetUid.trim().toLowerCase()) return { success: false, message: 'This challenge was sent to a different player name.' };
    try {
      // 1. claim the seat (only one player can win the race)
      const claim = await runTransaction(ref(db, `challenges/${id}`), (cur: any) => {
        if (!cur || !['OPEN', 'PENDING'].includes(cur.status) || cur.opponent) return;
        return {
          ...cur,
          status: 'ACCEPTING',
          opponent: { userId: myId, displayName: user?.name || 'Player', freeFireUid: myFfUid || '', avatarBg: 'from-emerald-500 to-teal-600' },
        };
      });
      if (!claim.committed) return { success: false, message: 'Too late – this challenge was already taken or closed.' };
      // 2. take the stake; give the seat back if the player cannot pay
      const paid = await debitWallet(myId, c.entryFee, `chal-${id}-o`, { bonusPct: 0 });
      if (!paid.ok) {
        await update(ref(db, `challenges/${id}`), { status: c.isPublicOpen ? 'OPEN' : 'PENDING', opponent: null }).catch(() => {});
        return { success: false, message: paid.error || 'Failed to debit wallet' };
      }
      await update(ref(db, `challenges/${id}`), { status: 'ACCEPTED', scheduledTime: 'Room releasing shortly' });
      await showToast('Challenge accepted', `Stake ${c.entryFee} Coins locked. Room credentials will appear shortly.`, 'match');
      sound.playJackpot();
      return { success: true, message: `Challenge ${id} accepted! ${c.entryFee} Coins stake locked. Room credentials will appear shortly.` };
    } catch (e) {
      return fail(e);
    }
  };

  const rejectChallenge: ChallengeContextType['rejectChallenge'] = async (id) => {
    sound.playTap();
    try {
      await update(ref(db, `challenges/${id}`), { status: 'REJECTED' });
      return { success: true, message: `Challenge ${id} rejected. The challenger's stake is refunded.` };
    } catch (e) {
      return fail(e);
    }
  };

  const cancelChallenge: ChallengeContextType['cancelChallenge'] = async (id) => {
    sound.playTap();
    const c = find(id);
    if (!c) return { success: false, message: 'Challenge not found.' };
    if (!['OPEN', 'PENDING'].includes(c.status)) return { success: false, message: 'Cannot cancel an accepted or ongoing match.' };
    try {
      await update(ref(db, `challenges/${id}`), { status: 'CANCELLED' });
      return { success: true, message: `Challenge ${id} cancelled. Your stake is returned to your wallet shortly.` };
    } catch (e) {
      return fail(e);
    }
  };

  const submitResult: ChallengeContextType['submitResult'] = async (id, claimedWinner, sc, so, shot, note) => {
    sound.playTap();
    const c = find(id);
    if (!c || !myId) return { success: false, message: 'Challenge not found.' };
    const isCh = c.challenger.userId === myId;
    if (!isCh && c.opponent?.userId !== myId) return { success: false, message: 'You are not a player in this challenge.' };
    const result: ChallengeResult = {
      submittedBy: myId,
      claimedWinner,
      scoreChallenger: sc,
      scoreOpponent: so,
      screenshotUrl: shot || '',
      proofNote: note || '',
      submittedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    const next: ChallengeItem = { ...c, [isCh ? 'challengerResult' : 'opponentResult']: result };
    const ev = evaluateMatchResults(next);
    const patch: Record<string, any> = { [isCh ? 'challengerResult' : 'opponentResult']: result };
    let message = 'Match result submitted! Awaiting opponent or admin verification.';
    if (ev.status === 'COMPLETED' && ev.winnerUserId) {
      patch.status = 'COMPLETED';
      patch.verifiedWinnerId = ev.winnerUserId;
      message = 'Both results match – the winner prize is credited as soon as the admin payout runs.';
      sound.playJackpot();
    } else if (ev.status === 'DISPUTED') {
      patch.status = 'DISPUTED';
      patch.dispute = { disputedBy: myId, reason: 'Both players claimed conflicting match winners.' };
      message = 'Dispute detected! Admin has been notified for review.';
    } else patch.status = 'SUBMITTED';
    try {
      await update(ref(db, `challenges/${id}`), patch);
      return { success: true, message };
    } catch (e) {
      return fail(e);
    }
  };

  const requestRematch: ChallengeContextType['requestRematch'] = async (id) => {
    const o = find(id);
    if (!o) return { success: false, message: 'Challenge not found.' };
    const iAmCh = o.challenger.userId === myId;
    const other = iAmCh ? o.opponent : o.challenger;
    const me = iAmCh ? o.challenger : o.opponent;
    if (!other || !me) return { success: false, message: 'No opponent to rematch.' };
    return createChallenge({
      category: o.category,
      challengeType: o.challengeType,
      isPublicOpen: false,
      targetUid: other.freeFireUid,
      challengerUid: me.freeFireUid,
      entryFee: o.entryFee,
      rules: o.rules,
    });
  };

  /* ------------------------------ admin ------------------------------ */
  const needAdmin = (): Res | null => (isAdmin ? null : { success: false, message: 'Admin only.' });

  const adminSetRoomCredentials: ChallengeContextType['adminSetRoomCredentials'] = async (id, roomId, password) => {
    const na = needAdmin();
    if (na) return na;
    const c = find(id);
    if (!c) return { success: false, message: 'Challenge not found.' };
    try {
      await set(ref(db, `challengeRooms/${id}`), { roomId: roomId.trim(), roomPassword: password.trim(), releasedAt: Date.now() });
      await update(ref(db, `challenges/${id}`), { status: 'ONGOING' });
      await Promise.all(
        [c.challenger.userId, c.opponent?.userId].filter(Boolean).map((u) =>
          notifyUser(u as string, 'Challenge Room Released 🔑', `${c.title}\nRoom ID: ${roomId}\nPassword: ${password}`, 'match', `CRM-${id}-${Date.now()}`)
        )
      );
      sound.playCoin();
      return { success: true, message: `Room ID and Password released to the 2 players of ${id}!` };
    } catch (e) {
      return fail(e);
    }
  };

  const doSettle = async (id: string, out: Outcome, notes: string, okMsg: string): Promise<Res> => {
    const na = needAdmin();
    if (na) return na;
    const c = find(id);
    if (!c) return { success: false, message: 'Challenge not found.' };
    const r = await settleChallenge(c, out, notes);
    if (!r.ok) return { success: false, message: r.error || 'Failed to settle challenge' };
    await update(ref(db, `challenges/${id}`), { dispute: { ...(c.dispute || { disputedBy: 'admin', reason: 'Admin decision' }), adminNotes: notes, resolvedAt: new Date().toLocaleTimeString() } }).catch(() => {});
    sound.playJackpot();
    return { success: true, message: okMsg };
  };

  const adminVerifyResult: ChallengeContextType['adminVerifyResult'] = (id, winner) =>
    doSettle(id, { type: 'winner', winnerId: winner }, 'Verified by admin', `Match ${id} verified and winner paid!`);

  const adminResolveDispute: ChallengeContextType['adminResolveDispute'] = (id, ruling, notes) => {
    const c = find(id);
    if (!c) return Promise.resolve({ success: false, message: 'Challenge not found.' });
    if (ruling === 'challenger_won') return doSettle(id, { type: 'winner', winnerId: c.challenger.userId }, notes, 'Challenger awarded the prize.');
    if (ruling === 'opponent_won' && c.opponent) return doSettle(id, { type: 'winner', winnerId: c.opponent.userId }, notes, 'Opponent awarded the prize.');
    return doSettle(id, { type: 'refund' }, notes, 'Both players refunded their stake.');
  };

  const adminCancelChallenge: ChallengeContextType['adminCancelChallenge'] = async (id, reason) => {
    const na = needAdmin();
    if (na) return na;
    const c = find(id);
    if (!c) return { success: false, message: 'Challenge not found.' };
    await update(ref(db, `challenges/${id}`), { status: 'CANCELLED', dispute: { disputedBy: 'admin', reason: `Cancelled by Admin: ${reason}`, adminRuling: 'cancelled' } }).catch(() => {});
    return doSettle(id, { type: 'refund' }, reason, `Challenge ${id} cancelled and stakes refunded.`);
  };

  const adminToggleTypeEnabled = (category: GameCategory, type: ChallengeType) => {
    sound.playTap();
    setCategoryConfigs((prev) =>
      prev.map((cat) => (cat.id === category ? { ...cat, types: cat.types.map((t) => (t.type === type ? { ...t, enabled: !t.enabled } : t)) } : cat))
    );
  };

  const setAdminCommissionPercent = (percent: number) => {
    if (!isRealAdmin) return;
    setCommission(percent);
    set(ref(db, 'config/commission'), percent).catch(() => {});
  };

  return (
    <ChallengeContext.Provider
      value={{
        challenges,
        categoryConfigs,
        selectedChallengeId,
        setSelectedChallengeId,
        isAdminMode: isAdmin,
        myId,
        createChallenge,
        acceptChallenge,
        rejectChallenge,
        cancelChallenge,
        submitResult,
        requestRematch,
        adminSetRoomCredentials,
        adminVerifyResult,
        adminResolveDispute,
        adminCancelChallenge,
        adminToggleTypeEnabled,
        adminCommissionPercent: commission,
        setAdminCommissionPercent,
      }}
    >
      {children}
    </ChallengeContext.Provider>
  );
};

export const useChallenge = () => {
  const ctx = useContext(ChallengeContext);
  if (!ctx) throw new Error('useChallenge must be used within ChallengeProvider');
  return ctx;
};
