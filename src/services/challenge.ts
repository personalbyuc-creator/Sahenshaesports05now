/**
 * Challenge Mode (v3) – separate module, data under `cm/` in Realtime Database.
 * Money: entry fees are taken from the player's wallet (escrow, same ledger as the rest of the app).
 * Payout / refund / commission are done by the server (api/cm/[action].ts) – see settleOnServer().
 * No Firebase Storage: proof is an image / video URL (upload to imgbb.com and paste the link).
 *
 *  cm/challenges/{id}      listing + status        cm/members/{id}/{uid}   players (used by rules)
 *  cm/private/{id}/room    Room ID + password      cm/chats/{id}/{msg}     private chat (deleted when closed)
 *  cm/results/{id}/{uid}   one result per player   cm/verifications/{id}   staff finding
 *  cm/final/{id}           final decision          cm/disputes/{id}        dispute / report
 *  cm/presence/{uid}       online players          cm/logs/{pushId}        activity log
 *  config/cm, config/commission                    admin settings
 */
import { ref, get, set, update, push, remove, runTransaction, onValue, onDisconnect } from 'firebase/database';
import { auth, db } from '../config/firebase';
import { debitWallet } from './wallet';
import { r2 } from '../utils/format';

export type CmCategory = 'CS' | 'BR' | 'LW';
export const CM_CATEGORIES: { id: CmCategory; label: string; modes: string[] }[] = [
  { id: 'CS', label: 'Clash Squad', modes: ['1v1', '4v4'] },
  { id: 'BR', label: 'Battle Royale', modes: ['Solo', 'Duo', 'Squad'] },
  { id: 'LW', label: 'Lone Wolf', modes: ['1v1'] },
];
export const CM_MAPS = ['Bermuda', 'Kalahari', 'Purgatory'];
export const catLabel = (c: string) => CM_CATEGORIES.find((x) => x.id === c)?.label || c;

export type CmStatus =
  | 'open' | 'accepting' | 'accepted' | 'waiting' | 'ready' | 'live'
  | 'result_submitted' | 'under_review' | 'completed' | 'disputed' | 'cancelled';

export const STATUS_LABEL: Record<CmStatus, string> = {
  open: 'Pending', accepting: 'Accepting', accepted: 'Scheduled', waiting: 'Waiting for Room', ready: 'Room Ready',
  live: 'Live', result_submitted: 'Result Submitted', under_review: 'Under Review', completed: 'Completed',
  disputed: 'Disputed', cancelled: 'Cancelled',
};
export const STATUS_COLOR: Record<CmStatus, string> = {
  open: 'text-cyan-300 border-cyan-500/50', accepting: 'text-cyan-300 border-cyan-500/50', accepted: 'text-indigo-300 border-indigo-400/50',
  waiting: 'text-yellow-300 border-yellow-500/50', ready: 'text-emerald-300 border-emerald-500/50',
  live: 'text-red-300 border-red-500/60', result_submitted: 'text-orange-300 border-orange-500/50',
  under_review: 'text-purple-300 border-purple-500/50', completed: 'text-emerald-300 border-emerald-500/60',
  disputed: 'text-red-300 border-red-500/60', cancelled: 'text-slate-400 border-slate-600',
};
export const ROOM_WINDOW_MS = 10 * 60 * 1000;
export const ACTIVE_STATUSES: CmStatus[] = ['open', 'accepting', 'accepted', 'waiting', 'ready', 'live', 'result_submitted', 'under_review', 'disputed'];

export interface Challenge {
  id: string;
  challengeId: string;
  category: CmCategory;
  gameMode: string;
  map: string;
  limitedAmmo: 'YES' | 'NO';
  gunAttributes: 'ON' | 'OFF';
  characterSkills: 'YES' | 'NO';
  customRules: string;
  title: string;
  entryFee: number;
  commissionPct: number;
  scheduledAt: number; // 0 = starts as soon as someone accepts
  immediate: boolean;
  targetUid?: string; targetName?: string;
  creatorUid: string; creatorName: string; creatorIgn: string;
  opponentUid?: string; opponentName?: string; opponentIgn?: string;
  status: CmStatus;
  roomSet?: boolean;
  assignedStaff?: string; assignedStaffName?: string;
  verifiedBy?: string;
  winnerUid?: string;
  payout?: number; adminRevenue?: number; refunded?: boolean; cancelReason?: string;
  completedAt?: number;
  createdAt: number; updatedAt: number;
}
export interface CmResult { uid: string; name: string; outcome: 'win' | 'loss'; kills?: number; proofUrl: string; note?: string; createdAt: number; rejected?: string; }
export interface CmMessage { id: string; uid: string; name: string; role?: string; text: string; createdAt: number; }
export interface CmDispute { id: string; challengeId: string; raisedBy: string; raisedByName: string; reason: string; proofUrl?: string; status: 'open' | 'resolved'; resolution?: string; source: 'player' | 'staff' | 'system'; createdAt: number; }
export interface CmVerification { staffUid: string; staffName: string; winnerUid: string; note?: string; createdAt: number; }
export interface CmFinal { winnerUid?: string; winnerName?: string; refund?: boolean; by: string; byRole: string; note?: string; createdAt: number; }
export interface CmConfig { minFee: number; maxFee: number; maxDaily: number; maxSimultaneous: number; commission: number; }
export const DEFAULT_CM_CONFIG: CmConfig = { minFee: 0, maxFee: 5000, maxDaily: 10, maxSimultaneous: 1, commission: 20 };
export interface Presence { uid: string; name: string; ign: string; at: number; }

export type Actor = { uid: string; name: string; role: 'player' | 'staff' | 'admin' };

export const IMGBB_HELP = 'Upload button se seedha photo choose karo, ya image ka link paste karo.';

const toList = <T,>(v: any): T[] => (v ? (Object.values(v) as T[]) : []);
const clean = (o: Record<string, any>) => JSON.parse(JSON.stringify(o));
const now = () => Date.now();
const code = () => 'CH-' + Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
export const isHttpUrl = (u: string) => { try { const p = new URL(u.trim()); return p.protocol === 'https:' || p.protocol === 'http:'; } catch { return false; } };
const hasLink = (t: string) => /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|in|net|org|io|me|ly|gg|xyz|app|link)\b)/i.test(t);
export const isActive = (c: Challenge) => ACTIVE_STATUSES.includes(c.status);
export const startsAt = (c: Challenge) => c.scheduledAt || 0;
/** what the player should see: an accepted match whose time has come is "waiting for room" */
export const effStatus = (c: Challenge, t = now()): CmStatus => (c.status === 'accepted' && startsAt(c) && t >= startsAt(c) ? 'waiting' : c.status);

/* ------------------------------ server (money) ------------------------------ */
export async function settleOnServer(id: string): Promise<{ ok: boolean; state?: string; error?: string }> {
  try {
    const token = await auth.currentUser?.getIdToken();
    const res = await fetch('/api/cm/settle', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ id }) });
    return await res.json();
  } catch { return { ok: false, error: 'Network error' }; }
}

/** Anything the server must act on right now (reminder, timeout, cancelled → refund, agreed result, final decision). */
export function needsSettle(c: Challenge, t = now()): boolean {
  if (c.status === 'completed' || (c.status === 'cancelled' && c.refunded)) return false;
  if (c.status === 'cancelled') return true;
  // An OPEN challenge is never closed automatically – it stays in the lobby until the creator cancels it (or someone accepts).
  if (c.status === 'open') return false;
  if (['accepted', 'waiting'].includes(c.status) && c.scheduledAt) {
    if (t >= c.scheduledAt - 5 * 60 * 1000 && t < c.scheduledAt + ROOM_WINDOW_MS) return true; // reminder window (server de-duplicates)
  }
  return ['result_submitted', 'under_review', 'live', 'ready', 'disputed'].includes(c.status);
}

/* ------------------------------ config ------------------------------ */
export const watchConfig = (cb: (c: CmConfig) => void) => {
  let cm: any = {}, commission: any;
  const push2 = () => cb({
    minFee: cm.minFee != null && Number(cm.minFee) >= 0 ? Number(cm.minFee) : DEFAULT_CM_CONFIG.minFee,
    maxFee: Number(cm.maxFee) > 0 ? Number(cm.maxFee) : DEFAULT_CM_CONFIG.maxFee,
    maxDaily: Number(cm.maxDaily) > 0 ? Number(cm.maxDaily) : DEFAULT_CM_CONFIG.maxDaily,
    maxSimultaneous: Number(cm.maxSimultaneous) > 0 ? Number(cm.maxSimultaneous) : DEFAULT_CM_CONFIG.maxSimultaneous,
    commission: Number(commission) >= 0 && commission != null ? Number(commission) : DEFAULT_CM_CONFIG.commission,
  });
  const u1 = onValue(ref(db, 'config/cm'), (s) => { cm = s.val() || {}; push2(); }, () => push2());
  const u2 = onValue(ref(db, 'config/commission'), (s) => { commission = s.val(); push2(); }, () => push2());
  return () => { u1(); u2(); };
};
export async function saveConfig(actor: Actor, c: Omit<CmConfig, 'commission'>, commission: number) {
  if (actor.role !== 'admin') throw new Error('Only admin can change settings.');
  if (c.minFee < 0 || c.maxFee < 1 || c.maxFee < c.minFee) throw new Error('Min fee can be 0 (free). Max fee must be at least Min fee.');
  if (commission < 0 || commission > 50) throw new Error('Commission must be between 0 and 50%.');
  await set(ref(db, 'config/cm'), { minFee: c.minFee, maxFee: c.maxFee, maxDaily: c.maxDaily, maxSimultaneous: c.maxSimultaneous });
  await set(ref(db, 'config/commission'), commission);
  await cmLog('settings', actor, 'settings.update', `fee ${c.minFee}-${c.maxFee}, daily ${c.maxDaily}, simultaneous ${c.maxSimultaneous}, commission ${commission}%`);
}

/* ------------------------------ logs & notifications ------------------------------ */
export async function cmLog(challengeKey: string, actor: Actor, action: string, detail = '') {
  try { await set(push(ref(db, 'cm/logs')), clean({ challengeKey, uid: actor.uid, name: actor.name, role: actor.role, action, detail, createdAt: now() })); } catch { /* never break the flow */ }
}
export async function cmNotify(cmId: string, uid: string | undefined, title: string, message: string) {
  if (!uid) return;
  try {
    const r = push(ref(db, `userNotifs/${uid}`));
    await set(r, { id: r.key, title, message, time: 'Just now', createdAt: now(), read: false, type: 'match', cmId });
  } catch { /* recipient inbox may not be writable – ignore */ }
}

/* ------------------------------ live listeners ------------------------------ */
export const watchChallenges = (cb: (l: Challenge[]) => void) =>
  onValue(ref(db, 'cm/challenges'), (s) => cb(toList<Challenge>(s.val()).filter((c) => (c.status as string) !== 'creating').sort((a, b) => b.createdAt - a.createdAt)), () => cb([]));
export const watchChallenge = (id: string, cb: (c: Challenge | null) => void) =>
  onValue(ref(db, `cm/challenges/${id}`), (s) => cb((s.val() as Challenge) || null), () => cb(null));
export const watchChat = (id: string, cb: (m: CmMessage[]) => void) =>
  onValue(ref(db, `cm/chats/${id}`), (s) => cb(toList<CmMessage>(s.val()).sort((a, b) => a.createdAt - b.createdAt)), () => cb([]));
export const watchRoom = (id: string, cb: (r: { roomId: string; password: string } | null) => void) =>
  onValue(ref(db, `cm/private/${id}/room`), (s) => cb(s.val() || null), () => cb(null));
export const watchResults = (id: string, cb: (r: Record<string, CmResult>) => void) =>
  onValue(ref(db, `cm/results/${id}`), (s) => cb(s.val() || {}), () => cb({}));
export const watchFinal = (id: string, cb: (f: CmFinal | null) => void) =>
  onValue(ref(db, `cm/final/${id}`), (s) => cb(s.val() || null), () => cb(null));
export const watchVerification = (id: string, cb: (v: CmVerification | null) => void) =>
  onValue(ref(db, `cm/verifications/${id}`), (s) => cb(s.val() || null), () => cb(null));
export const watchDisputes = (cb: (d: CmDispute[]) => void) =>
  onValue(ref(db, 'cm/disputes'), (s) => cb(toList<CmDispute>(s.val()).sort((a, b) => b.createdAt - a.createdAt)), () => cb([]));
export const watchLogs = (cb: (l: any[]) => void) =>
  onValue(ref(db, 'cm/logs'), (s) => cb(toList<any>(s.val()).sort((a, b) => b.createdAt - a.createdAt).slice(0, 150)), () => cb([]));
export const watchPresence = (cb: (p: Presence[]) => void) =>
  onValue(ref(db, 'cm/presence'), (s) => cb(toList<Presence>(s.val()).filter((p) => now() - p.at < 3 * 60 * 1000)), () => cb([]));

/* ------------------------------ presence (online players) ------------------------------ */
export async function setPresence(actor: Actor, ign: string) {
  try {
    const r = ref(db, `cm/presence/${actor.uid}`);
    await set(r, { uid: actor.uid, name: actor.name, ign: ign.slice(0, 30), at: now() });
    onDisconnect(r).remove().catch(() => {});
  } catch { /* optional */ }
}
export async function clearPresence(uid: string) { try { await remove(ref(db, `cm/presence/${uid}`)); } catch { /* optional */ } }

/* ------------------------------ limits ------------------------------ */
const WINDOW_MS = 30 * 60 * 1000; // a match "occupies" 30 minutes from its start
function checkLimits(uid: string, mine: Challenge[], cfg: CmConfig, startMs: number) {
  const t = now();
  const created24 = mine.filter((c) => c.creatorUid === uid && c.createdAt > t - 24 * 3600 * 1000).length;
  if (created24 >= cfg.maxDaily) throw new Error(`Daily limit reached (${cfg.maxDaily} challenges per 24 hours).`);
  const s = startMs || t;
  const overlapping = mine.filter(isActive).filter((c) => Math.abs((c.scheduledAt || c.createdAt) - s) < WINDOW_MS).length;
  if (overlapping >= cfg.maxSimultaneous) throw new Error(`You already have ${cfg.maxSimultaneous} active match in this time slot. Finish or cancel it first.`);
}

/* ------------------------------ player actions ------------------------------ */
export interface CreateInput {
  category: CmCategory; gameMode: string; map: string; limitedAmmo: 'YES' | 'NO'; gunAttributes: 'ON' | 'OFF'; characterSkills: 'YES' | 'NO';
  customRules: string; entryFee: number; scheduledAt: number; ign: string; target?: Presence;
}
export async function createChallenge(actor: Actor, input: CreateInput, cfg: CmConfig, mine: Challenge[]) {
  const fee = Math.floor(Number(input.entryFee));
  if (!Number.isFinite(fee) || fee < cfg.minFee || fee > cfg.maxFee) throw new Error(`Entry fee must be between ${cfg.minFee} Coins and ${cfg.maxFee} Coins.`);
  if (input.ign.trim().length < 2) throw new Error('Enter your in-game name.');
  if (input.scheduledAt && input.scheduledAt < now() + 2 * 60 * 1000) throw new Error('Pick a time at least 2 minutes from now (or choose Now).');
  if (input.scheduledAt && input.scheduledAt > now() + 7 * 24 * 3600 * 1000) throw new Error('Schedule within the next 7 days.');
  checkLimits(actor.uid, mine, cfg, input.scheduledAt);

  const id = push(ref(db, 'cm/challenges')).key as string;
  const c: Challenge = {
    id, challengeId: code(), category: input.category, gameMode: input.gameMode, map: input.map,
    limitedAmmo: input.limitedAmmo, gunAttributes: input.gunAttributes, characterSkills: input.characterSkills,
    customRules: input.customRules.trim().slice(0, 300),
    title: `${catLabel(input.category)} ${input.gameMode} • ${fee > 0 ? `${fee} Coins` : 'FREE'}`,
    entryFee: fee, commissionPct: cfg.commission, scheduledAt: input.scheduledAt || 0, immediate: !input.scheduledAt,
    ...(input.target ? { targetUid: input.target.uid, targetName: input.target.name } : {}),
    creatorUid: actor.uid, creatorName: actor.name, creatorIgn: input.ign.trim().slice(0, 30),
    status: 'creating' as CmStatus, createdAt: now(), updatedAt: now(),
  };
  await update(ref(db), clean({ [`cm/challenges/${id}`]: c, [`cm/members/${id}/${actor.uid}`]: true }));
  // Free challenge (entry fee 0): nothing to debit.
  const paid = fee > 0 ? await debitWallet(actor.uid, fee, `cm-${id}-c`, { bonusPct: 0 }) : { ok: true as const };
  if (!paid.ok) {
    await remove(ref(db, `cm/challenges/${id}`)).catch(() => {});
    await remove(ref(db, `cm/members/${id}/${actor.uid}`)).catch(() => {});
    throw new Error((paid as any).error || 'Could not take the entry fee from your wallet.');
  }
  await update(ref(db, `cm/challenges/${id}`), { status: 'open', updatedAt: now() });
  await cmLog(id, actor, 'challenge.create', `${c.challengeId} ${fee} Coins`);
  await cmNotify(id, actor.uid, 'Challenge Created', fee > 0 ? `${c.challengeId}: ${fee} Coins locked. Waiting for an opponent.` : `${c.challengeId}: Free challenge. Waiting for an opponent.`);
  return id;
}

/** Join is atomic (one player gets the seat), then the fee is taken from the joiner's wallet. */
export async function joinChallenge(actor: Actor, c: Challenge, ign: string, cfg: CmConfig, mine: Challenge[]) {
  if (c.creatorUid === actor.uid) throw new Error('You cannot accept your own challenge.');
  if (c.targetUid && c.targetUid !== actor.uid) throw new Error('This challenge was sent to another player.');
  if (ign.trim().length < 2) throw new Error('Enter your in-game name.');
  // (a scheduled challenge whose time already passed can still be accepted – it simply starts right now)
  checkLimits(actor.uid, mine, cfg, c.scheduledAt && c.scheduledAt > now() ? c.scheduledAt : 0);

  const res = await runTransaction(ref(db, `cm/challenges/${c.id}`), (cur: Challenge | null) => {
    if (!cur) return cur;
    if (cur.status !== 'open' || cur.opponentUid || cur.creatorUid === actor.uid) return;
    return { ...cur, opponentUid: actor.uid, opponentName: actor.name, opponentIgn: ign.trim().slice(0, 30), status: 'accepting', updatedAt: now() };
  });
  const got = res.snapshot.val() as Challenge | null;
  if (!res.committed || !got || got.opponentUid !== actor.uid) throw new Error('Too late – this challenge was already taken or closed.');
  await set(ref(db, `cm/members/${c.id}/${actor.uid}`), true);

  const paid = c.entryFee > 0 ? await debitWallet(actor.uid, c.entryFee, `cm-${c.id}-o`, { bonusPct: 0 }) : { ok: true as const };
  if (!paid.ok) {
    await update(ref(db, `cm/challenges/${c.id}`), { status: 'open', opponentUid: null, opponentName: null, opponentIgn: null, updatedAt: now() }).catch(() => {});
    await remove(ref(db, `cm/members/${c.id}/${actor.uid}`)).catch(() => {});
    throw new Error((paid as any).error || 'Could not take the entry fee from your wallet.');
  }
  const patch: Record<string, any> = { status: 'accepted', acceptedAt: now(), updatedAt: now() };
  if (c.immediate || !c.scheduledAt || c.scheduledAt < now()) patch.scheduledAt = now();
  await update(ref(db, `cm/challenges/${c.id}`), patch);
  await cmLog(c.id, actor, 'challenge.join', c.challengeId);
  await cmNotify(c.id, c.creatorUid, 'Challenge Joined', `${actor.name} accepted ${c.challengeId}. Private chat is open.`);
  await cmNotify(c.id, actor.uid, 'Challenge Joined', c.entryFee > 0 ? `You joined ${c.challengeId}. ${c.entryFee} Coins locked. Chat with your opponent now.` : `You joined ${c.challengeId} (free). Chat with your opponent now.`);
}

/** Creator cancels before anyone joins → stake is refunded 100% by the server. */
export async function cancelChallenge(actor: Actor, c: Challenge, reason = '') {
  if (['completed', 'cancelled'].includes(c.status)) throw new Error('Already closed.');
  if (actor.role === 'player' && !(c.creatorUid === actor.uid && c.status === 'open')) throw new Error('Only the creator can cancel, and only before someone joins.');
  await update(ref(db, `cm/challenges/${c.id}`), { status: 'cancelled', cancelReason: reason || (actor.role === 'player' ? 'Cancelled by creator' : 'Cancelled by ' + actor.role), updatedAt: now() });
  await cmLog(c.id, actor, 'challenge.cancel', reason);
  await settleOnServer(c.id);
}

export async function sendMessage(actor: Actor, c: Challenge, text: string) {
  const t = text.trim().slice(0, 500);
  if (!t) return;
  const isPlayer = actor.uid === c.creatorUid || actor.uid === c.opponentUid;
  if (!isPlayer && actor.role === 'player') throw new Error('Chat is private.');
  if (!c.opponentUid) throw new Error('Chat opens when an opponent joins.');
  if (['completed', 'cancelled'].includes(c.status)) throw new Error('Chat is closed.');
  if (hasLink(t)) throw new Error('Links are not allowed in chat – text only.');
  const r = push(ref(db, `cm/chats/${c.id}`));
  await set(r, { id: r.key, uid: actor.uid, name: isPlayer ? actor.name : `${actor.role === 'admin' ? 'Admin' : 'Staff'} (Moderator)`, role: isPlayer ? 'player' : actor.role, text: t, createdAt: now() });
  if (isPlayer) await cmNotify(c.id, actor.uid === c.creatorUid ? c.opponentUid : c.creatorUid, 'New Private Message', `${actor.name}: ${t.slice(0, 60)}`);
}

/** Only the challenger enters the room, from the scheduled time until 10 minutes later. */
export async function saveRoom(actor: Actor, c: Challenge, roomId: string, password: string) {
  if (actor.uid !== c.creatorUid) throw new Error('Only the challenger creates the room.');
  if (!['accepted', 'waiting', 'ready'].includes(c.status)) throw new Error('Room details can no longer be changed.');
  if (c.scheduledAt && now() < c.scheduledAt) throw new Error('The room window opens at the scheduled time.');
  if (!roomId.trim()) throw new Error('Enter the Room ID.');
  await set(ref(db, `cm/private/${c.id}/room`), { roomId: roomId.trim().slice(0, 30), password: password.trim().slice(0, 30), by: actor.uid, updatedAt: now() });
  await update(ref(db, `cm/challenges/${c.id}`), { roomSet: true, status: 'ready', updatedAt: now() });
  await cmLog(c.id, actor, 'room.update', 'room details shared');
  await cmNotify(c.id, c.opponentUid, 'Match Details Updated', `Room ID & Password for ${c.challengeId} are ready. Open the challenge and tap to copy.`);
}

export async function startMatch(actor: Actor, c: Challenge) {
  if (c.status !== 'ready') throw new Error('Room details are not shared yet.');
  if (actor.uid !== c.creatorUid && actor.uid !== c.opponentUid) throw new Error('Not allowed.');
  await update(ref(db, `cm/challenges/${c.id}`), { status: 'live', updatedAt: now() });
  await cmLog(c.id, actor, 'match.live');
  await cmNotify(c.id, actor.uid === c.creatorUid ? c.opponentUid : c.creatorUid, 'Match Live', `${c.challengeId} is now Live.`);
}

/** One result per player. A second submit is refused (transaction on the player's own result node). */
export async function submitResult(actor: Actor, c: Challenge, input: { outcome: 'win' | 'loss'; kills?: number; proofUrl: string; note?: string }) {
  if (actor.uid !== c.creatorUid && actor.uid !== c.opponentUid) throw new Error('Only players can submit a result.');
  if (!['live', 'ready', 'result_submitted', 'under_review'].includes(c.status)) throw new Error('Result cannot be submitted now.');
  if (!isHttpUrl(input.proofUrl)) throw new Error('Paste a valid scoreboard screenshot link (https://…). ' + IMGBB_HELP);
  const entry: CmResult = clean({ uid: actor.uid, name: actor.name, outcome: input.outcome, kills: input.kills, proofUrl: input.proofUrl.trim(), note: (input.note || '').slice(0, 300), createdAt: now() });
  const tx = await runTransaction(ref(db, `cm/results/${c.id}/${actor.uid}`), (cur) => (cur && !cur.rejected ? undefined : entry));
  if (!tx.committed) throw new Error('You have already submitted a result for this challenge.');
  const all = (await get(ref(db, `cm/results/${c.id}`))).val() || {};
  const both = all[c.creatorUid] && c.opponentUid && all[c.opponentUid];
  await update(ref(db, `cm/challenges/${c.id}`), { status: both ? 'under_review' : 'result_submitted', updatedAt: now() });
  await cmLog(c.id, actor, 'result.submit', input.outcome);
  await cmNotify(c.id, actor.uid === c.creatorUid ? c.opponentUid : c.creatorUid, 'Result Submitted', `${actor.name} submitted a result for ${c.challengeId}.`);
  if (both) await settleOnServer(c.id); // agreed → automatic payout, conflict → Disputed + frozen
}

export async function raiseDispute(actor: Actor, c: Challenge, reason: string, proofUrl: string, source: 'player' | 'staff' = 'player') {
  if (!reason.trim()) throw new Error('Write the reason.');
  if (proofUrl.trim() && !isHttpUrl(proofUrl)) throw new Error('Proof link must start with https://');
  if (['completed', 'cancelled'].includes(c.status)) throw new Error('This challenge is already closed.');
  const open = (await get(ref(db, `cm/disputes/${c.id}`))).val();
  if (open && open.status === 'open') throw new Error('A dispute is already open for this challenge.');
  const d: CmDispute = clean({ id: c.id, challengeId: c.challengeId, raisedBy: actor.uid, raisedByName: actor.name, reason: reason.trim().slice(0, 400), proofUrl: proofUrl.trim(), status: 'open', source, createdAt: now() });
  await set(ref(db, `cm/disputes/${c.id}`), d);
  await update(ref(db, `cm/challenges/${c.id}`), { status: 'disputed', updatedAt: now() });
  await cmLog(c.id, actor, 'dispute.raise', reason.slice(0, 120));
  await cmNotify(c.id, c.creatorUid, 'Dispute Updated', `A dispute was raised on ${c.challengeId}. Stake stays frozen.`);
  await cmNotify(c.id, c.opponentUid, 'Dispute Updated', `A dispute was raised on ${c.challengeId}. Stake stays frozen.`);
}

/* ------------------------------ admin / staff actions ------------------------------ */
export async function assignStaff(actor: Actor, c: Challenge, staffUid: string, staffName: string) {
  if (actor.role !== 'admin') throw new Error('Only admin can assign.');
  await update(ref(db, `cm/challenges/${c.id}`), { assignedStaff: staffUid.trim(), assignedStaffName: staffName.trim() || 'Staff', updatedAt: now() });
  await cmLog(c.id, actor, 'staff.assign', staffUid);
}
export async function claimChallenge(actor: Actor, c: Challenge) {
  await update(ref(db, `cm/challenges/${c.id}`), { assignedStaff: actor.uid, assignedStaffName: actor.name, updatedAt: now() });
  await cmLog(c.id, actor, 'staff.claim');
}

/** Staff verifies the evidence and sends the finding to admin (does not close the challenge). */
export async function submitVerification(actor: Actor, c: Challenge, winnerUid: string, note: string) {
  if (actor.role === 'player') throw new Error('Not allowed.');
  if (winnerUid !== c.creatorUid && winnerUid !== c.opponentUid) throw new Error('Pick one of the two players.');
  const tx = await runTransaction(ref(db, `cm/verifications/${c.id}`), (cur) => (cur ? undefined : { staffUid: actor.uid, staffName: actor.name, winnerUid, note: note.slice(0, 300), createdAt: now() }));
  if (!tx.committed) throw new Error('This challenge is already verified.');
  await update(ref(db, `cm/challenges/${c.id}`), { verifiedBy: actor.uid, status: c.status === 'disputed' ? 'disputed' : 'under_review', updatedAt: now() });
  await cmLog(c.id, actor, 'result.verify', winnerUid);
  await cmNotify(c.id, c.creatorUid, 'Result Verified', `Your result for ${c.challengeId} was verified. Final decision soon.`);
  await cmNotify(c.id, c.opponentUid, 'Result Verified', `Your result for ${c.challengeId} was verified. Final decision soon.`);
}

/** Final decision (written once): winner gets the payout, or "refund" gives both stakes back. Money moves on the server. */
export async function declareFinal(actor: Actor, c: Challenge, decision: { winnerUid?: string; refund?: boolean }, note: string) {
  if (actor.role === 'player') throw new Error('Not allowed.');
  if (actor.role === 'staff' && !['disputed', 'under_review'].includes(c.status)) throw new Error('Staff can decide disputed / under-review challenges only.');
  if (!decision.refund && decision.winnerUid !== c.creatorUid && decision.winnerUid !== c.opponentUid) throw new Error('Pick one of the two players.');
  if (decision.refund && actor.role !== 'admin' && actor.role !== 'staff') throw new Error('Not allowed.');
  const winnerName = decision.winnerUid === c.creatorUid ? c.creatorName : c.opponentName || 'Player';
  const tx = await runTransaction(ref(db, `cm/final/${c.id}`), (cur) => (cur ? undefined : clean({ winnerUid: decision.winnerUid, winnerName: decision.refund ? undefined : winnerName, refund: decision.refund || undefined, by: actor.uid, byRole: actor.role, note: note.slice(0, 300), createdAt: now() })));
  if (!tx.committed) throw new Error('A final decision is already recorded.');
  await cmLog(c.id, actor, decision.refund ? 'result.refund' : 'result.final', decision.refund ? 'refund both' : winnerName);
  await cmNotify(c.id, c.creatorUid, 'Final Result Declared', decision.refund ? `${c.challengeId}: refunded.` : `${c.challengeId}: winner is ${winnerName}.`);
  await cmNotify(c.id, c.opponentUid, 'Final Result Declared', decision.refund ? `${c.challengeId}: refunded.` : `${c.challengeId}: winner is ${winnerName}.`);
  const r = await settleOnServer(c.id);
  if (!r.ok) throw new Error(r.error || 'Decision saved, but the payout could not run yet. Open the challenge again to retry.');
}

/** Reject invalid evidence: that player's result is flagged so they can submit again. */
export async function rejectEvidence(actor: Actor, c: Challenge, playerUid: string, reason: string) {
  if (actor.role === 'player') throw new Error('Not allowed.');
  await update(ref(db, `cm/results/${c.id}/${playerUid}`), { rejected: (reason || 'Invalid evidence').slice(0, 200) });
  await update(ref(db, `cm/challenges/${c.id}`), { status: 'result_submitted', updatedAt: now() });
  await cmLog(c.id, actor, 'evidence.reject', reason);
  await cmNotify(c.id, playerUid, 'Dispute Updated', `Your proof for ${c.challengeId} was rejected: ${reason || 'invalid evidence'}. Submit again.`);
}

export async function resolveDispute(actor: Actor, c: Challenge, resolution: string) {
  if (actor.role === 'player') throw new Error('Not allowed.');
  await update(ref(db, `cm/disputes/${c.id}`), { status: 'resolved', resolution: resolution.slice(0, 300) });
  if (c.status === 'disputed') await update(ref(db, `cm/challenges/${c.id}`), { status: 'under_review', updatedAt: now() });
  await cmLog(c.id, actor, 'dispute.resolve', resolution);
  await cmNotify(c.id, c.creatorUid, 'Dispute Updated', `Dispute on ${c.challengeId}: ${resolution}`);
  await cmNotify(c.id, c.opponentUid, 'Dispute Updated', `Dispute on ${c.challengeId}: ${resolution}`);
}

/* ------------------------------ leaderboard ------------------------------ */
export interface BoardRow { uid: string; name: string; played: number; wins: number; winRate: number; streak: number; }
export function buildLeaderboard(list: Challenge[], period: 'daily' | 'weekly' | 'all'): BoardRow[] {
  const t = now();
  const from = period === 'daily' ? t - 24 * 3600 * 1000 : period === 'weekly' ? t - 7 * 24 * 3600 * 1000 : 0;
  const done = list.filter((c) => c.status === 'completed' && c.winnerUid && (c.completedAt || c.updatedAt) >= from).sort((a, b) => (a.completedAt || a.updatedAt) - (b.completedAt || b.updatedAt));
  const m = new Map<string, BoardRow>();
  const row = (uid: string, name: string) => { if (!m.has(uid)) m.set(uid, { uid, name, played: 0, wins: 0, winRate: 0, streak: 0 }); return m.get(uid)!; };
  for (const c of done) {
    for (const [uid, name] of [[c.creatorUid, c.creatorName], [c.opponentUid, c.opponentName]] as [string | undefined, string | undefined][]) {
      if (!uid) continue;
      const r = row(uid, name || 'Player'); r.played++;
      if (c.winnerUid === uid) { r.wins++; r.streak++; } else r.streak = 0;
    }
  }
  return [...m.values()].map((r) => ({ ...r, winRate: r.played ? Math.round((r.wins / r.played) * 100) : 0 })).sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || b.streak - a.streak).slice(0, 50);
}
export const prizeFor = (fee: number, pct: number) => { const pot = r2(fee * 2); const admin = r2((pot * pct) / 100); return { pot, admin, winner: r2(pot - admin) }; };
