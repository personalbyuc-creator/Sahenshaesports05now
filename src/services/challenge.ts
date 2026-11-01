/**
 * Challenge Mode (v2) – separate module. All data lives under `cm/` in Realtime Database.
 * No Firebase Storage is used: screenshots / recordings are submitted as image / video URLs.
 *
 *  cm/challenges/{id}        public listing + status
 *  cm/members/{id}/{uid}     true for the two players (used by rules for private data)
 *  cm/private/{id}/room      Room ID + Password (players only)
 *  cm/chats/{id}/{msgId}     private chat (players only)
 *  cm/results/{id}/{uid}     one result per player (cannot be submitted twice)
 *  cm/verifications/{id}     staff verification sent to admin
 *  cm/final/{id}             final declared result (written once)
 *  cm/disputes/{id}          dispute / report
 *  cm/logs/{pushId}          activity log
 */
import { ref, get, set, update, push, runTransaction, onValue } from 'firebase/database';
import { db } from '../config/firebase';

export type CmCategory = 'CS' | 'BR' | 'LW';
export const CM_CATEGORIES: { id: CmCategory; label: string }[] = [
  { id: 'CS', label: 'Clash Squad' },
  { id: 'BR', label: 'Battle Royale' },
  { id: 'LW', label: 'Lone Wolf' },
];
export const catLabel = (c: string) => CM_CATEGORIES.find((x) => x.id === c)?.label || c;

export type CmStatus =
  | 'open' | 'accepted' | 'waiting' | 'ready' | 'live'
  | 'result_submitted' | 'under_review' | 'completed' | 'disputed' | 'cancelled';

export const STATUS_LABEL: Record<CmStatus, string> = {
  open: 'Open', accepted: 'Accepted', waiting: 'Waiting', ready: 'Ready', live: 'Live',
  result_submitted: 'Result Submitted', under_review: 'Under Review', completed: 'Completed',
  disputed: 'Disputed', cancelled: 'Cancelled',
};
export const STATUS_COLOR: Record<CmStatus, string> = {
  open: 'text-cyan-300 border-cyan-500/50', accepted: 'text-indigo-300 border-indigo-400/50',
  waiting: 'text-yellow-300 border-yellow-500/50', ready: 'text-emerald-300 border-emerald-500/50',
  live: 'text-red-300 border-red-500/60', result_submitted: 'text-orange-300 border-orange-500/50',
  under_review: 'text-purple-300 border-purple-500/50', completed: 'text-emerald-300 border-emerald-500/60',
  disputed: 'text-red-300 border-red-500/60', cancelled: 'text-slate-400 border-slate-600',
};

export interface Challenge {
  id: string;
  challengeId: string; // human readable unique id, e.g. CH-7K2Q9X
  category: CmCategory;
  title: string;
  rules: string;
  creatorUid: string; creatorName: string; creatorIgn: string;
  opponentUid?: string; opponentName?: string; opponentIgn?: string;
  status: CmStatus;
  readyBy?: Record<string, boolean>;
  roomSet?: boolean;
  assignedStaff?: string; assignedStaffName?: string;
  verifiedBy?: string;
  winnerUid?: string;
  createdAt: number; updatedAt: number;
}
export interface CmResult { uid: string; name: string; outcome: 'win' | 'loss'; kills?: number; proofUrl: string; note?: string; createdAt: number; rejected?: string; }
export interface CmMessage { id: string; uid: string; name: string; text: string; createdAt: number; }
export interface CmDispute { id: string; challengeId: string; raisedBy: string; raisedByName: string; reason: string; proofUrl?: string; status: 'open' | 'resolved'; resolution?: string; source: 'player' | 'staff'; createdAt: number; }
export interface CmVerification { staffUid: string; staffName: string; winnerUid: string; note?: string; createdAt: number; }
export interface CmFinal { winnerUid: string; winnerName: string; by: string; byRole: string; note?: string; createdAt: number; }

export type Actor = { uid: string; name: string; role: 'player' | 'staff' | 'admin' };

const toList = <T,>(v: any): T[] => (v ? (Object.values(v) as T[]) : []);
const clean = (o: Record<string, any>) => JSON.parse(JSON.stringify(o)); // strips undefined (Firebase rejects it)
const now = () => Date.now();
const newId = () => push(ref(db, 'cm/challenges')).key as string;
const code = () => 'CH-' + Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

export const isHttpUrl = (u: string) => { try { const p = new URL(u.trim()); return p.protocol === 'https:' || p.protocol === 'http:'; } catch { return false; } };

/* ------------------------------ logs & notifications ------------------------------ */
export async function cmLog(challengeKey: string, actor: Actor, action: string, detail = '') {
  try { await set(push(ref(db, 'cm/logs')), clean({ challengeKey, uid: actor.uid, name: actor.name, role: actor.role, action, detail, createdAt: now() })); } catch { /* logging must never break the flow */ }
}
export async function cmNotify(cmId: string, uid: string | undefined, title: string, message: string) {
  if (!uid) return;
  try {
    const r = push(ref(db, `userNotifs/${uid}`));
    await set(r, { id: r.key, title, message, time: 'Just now', createdAt: now(), read: false, type: 'match', cmId });
  } catch { /* the other player's inbox may not be writable under your rules – ignore */ }
}

/* ------------------------------ live listeners ------------------------------ */
export const watchChallenges = (cb: (l: Challenge[]) => void) =>
  onValue(ref(db, 'cm/challenges'), (s) => cb(toList<Challenge>(s.val()).sort((a, b) => b.createdAt - a.createdAt)), () => cb([]));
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

/* ------------------------------ player actions ------------------------------ */
export async function createChallenge(actor: Actor, input: { category: CmCategory; title: string; rules: string; ign: string }) {
  const id = newId();
  const c: Challenge = {
    id, challengeId: code(), category: input.category,
    title: input.title.trim().slice(0, 60) || `${catLabel(input.category)} Challenge`,
    rules: input.rules.trim().slice(0, 400),
    creatorUid: actor.uid, creatorName: actor.name, creatorIgn: input.ign.trim().slice(0, 30),
    status: 'open', createdAt: now(), updatedAt: now(),
  };
  await update(ref(db), clean({ [`cm/challenges/${id}`]: c, [`cm/members/${id}/${actor.uid}`]: true }));
  await cmLog(id, actor, 'challenge.create', c.challengeId);
  await cmNotify(id, actor.uid, 'Challenge Created', `${c.challengeId} is live. Waiting for an opponent.`);
  return id;
}

/** Join is atomic: only one player can take an open challenge. */
export async function joinChallenge(actor: Actor, id: string, ign: string) {
  const res = await runTransaction(ref(db, `cm/challenges/${id}`), (c: Challenge | null) => {
    if (!c) return c;
    if (c.status !== 'open' || c.opponentUid || c.creatorUid === actor.uid) return; // abort
    return { ...c, opponentUid: actor.uid, opponentName: actor.name, opponentIgn: ign.trim().slice(0, 30), status: 'accepted', updatedAt: now() };
  });
  if (!res.committed) throw new Error('This challenge is no longer open.');
  const c = res.snapshot.val() as Challenge;
  if (c.opponentUid !== actor.uid) throw new Error('This challenge is no longer open.');
  await set(ref(db, `cm/members/${id}/${actor.uid}`), true);
  await cmLog(id, actor, 'challenge.join', c.challengeId);
  await cmNotify(id, c.creatorUid, 'Challenge Joined', `${actor.name} accepted ${c.challengeId}. Private chat is open.`);
  await cmNotify(id, actor.uid, 'Challenge Joined', `You joined ${c.challengeId}. Chat with your opponent now.`);
}

export async function cancelChallenge(actor: Actor, c: Challenge, reason = '') {
  if (['completed', 'cancelled'].includes(c.status)) throw new Error('Already closed.');
  if (actor.role === 'player' && !(c.creatorUid === actor.uid && c.status === 'open')) throw new Error('Only the creator can cancel, and only before someone joins.');
  await update(ref(db, `cm/challenges/${c.id}`), { status: 'cancelled', updatedAt: now() });
  await cmLog(c.id, actor, 'challenge.cancel', reason);
  await cmNotify(c.id, c.creatorUid, 'Challenge Cancelled', `${c.challengeId} was cancelled.`);
  await cmNotify(c.id, c.opponentUid, 'Challenge Cancelled', `${c.challengeId} was cancelled.`);
}

export async function sendMessage(actor: Actor, c: Challenge, text: string) {
  const t = text.trim().slice(0, 500);
  if (!t) return;
  if (actor.uid !== c.creatorUid && actor.uid !== c.opponentUid) throw new Error('Chat is private.');
  if (!c.opponentUid) throw new Error('Chat opens when an opponent joins.');
  const r = push(ref(db, `cm/chats/${c.id}`));
  await set(r, { id: r.key, uid: actor.uid, name: actor.name, text: t, createdAt: now() });
  await cmNotify(c.id, actor.uid === c.creatorUid ? c.opponentUid : c.creatorUid, 'New Private Message', `${actor.name}: ${t.slice(0, 60)}`);
}

export async function saveRoom(actor: Actor, c: Challenge, roomId: string, password: string) {
  if (actor.uid !== c.creatorUid && actor.uid !== c.opponentUid) throw new Error('Only players can set room details.');
  if (!['accepted', 'waiting', 'ready'].includes(c.status)) throw new Error('Room details can no longer be changed.');
  if (!roomId.trim()) throw new Error('Enter the Room ID.');
  await set(ref(db, `cm/private/${c.id}/room`), { roomId: roomId.trim().slice(0, 30), password: password.trim().slice(0, 30), by: actor.uid, updatedAt: now() });
  await update(ref(db, `cm/challenges/${c.id}`), { roomSet: true, status: 'waiting', readyBy: null, updatedAt: now() });
  await cmLog(c.id, actor, 'room.update', 'room details updated');
  await cmNotify(c.id, actor.uid === c.creatorUid ? c.opponentUid : c.creatorUid, 'Match Details Updated', `Room details for ${c.challengeId} were updated. Open the challenge.`);
}

/** Both players tap Ready → status becomes Ready. */
export async function markReady(actor: Actor, c: Challenge) {
  if (c.status !== 'waiting' && c.status !== 'ready') throw new Error('Share the room details first.');
  await update(ref(db, `cm/challenges/${c.id}/readyBy`), { [actor.uid]: true });
  const snap = await get(ref(db, `cm/challenges/${c.id}/readyBy`));
  const rb = snap.val() || {};
  if (rb[c.creatorUid] && c.opponentUid && rb[c.opponentUid]) {
    await update(ref(db, `cm/challenges/${c.id}`), { status: 'ready', updatedAt: now() });
    await cmNotify(c.id, c.creatorUid, 'Match Ready', `Both players are ready in ${c.challengeId}.`);
    await cmNotify(c.id, c.opponentUid, 'Match Ready', `Both players are ready in ${c.challengeId}.`);
  }
  await cmLog(c.id, actor, 'player.ready');
}

export async function startMatch(actor: Actor, c: Challenge) {
  if (c.status !== 'ready') throw new Error('Both players must be Ready first.');
  await update(ref(db, `cm/challenges/${c.id}`), { status: 'live', updatedAt: now() });
  await cmLog(c.id, actor, 'match.live');
  await cmNotify(c.id, c.creatorUid === actor.uid ? c.opponentUid : c.creatorUid, 'Match Live', `${c.challengeId} is now Live.`);
}

/** One result per player – a second submit is refused (transaction on the player's own result node). */
export async function submitResult(actor: Actor, c: Challenge, input: { outcome: 'win' | 'loss'; kills?: number; proofUrl: string; note?: string }) {
  if (actor.uid !== c.creatorUid && actor.uid !== c.opponentUid) throw new Error('Only players can submit a result.');
  if (!['live', 'ready', 'waiting', 'result_submitted', 'under_review'].includes(c.status)) throw new Error('Result cannot be submitted now.');
  if (!isHttpUrl(input.proofUrl)) throw new Error('Paste a valid screenshot / recording link (https://…).');
  const entry: CmResult = clean({ uid: actor.uid, name: actor.name, outcome: input.outcome, kills: input.kills, proofUrl: input.proofUrl.trim(), note: (input.note || '').slice(0, 300), createdAt: now() });
  const tx = await runTransaction(ref(db, `cm/results/${c.id}/${actor.uid}`), (cur) => (cur && !cur.rejected ? undefined : entry));
  if (!tx.committed) throw new Error('You have already submitted a result for this challenge.');
  const all = (await get(ref(db, `cm/results/${c.id}`))).val() || {};
  const both = all[c.creatorUid] && c.opponentUid && all[c.opponentUid];
  await update(ref(db, `cm/challenges/${c.id}`), { status: both ? 'under_review' : 'result_submitted', updatedAt: now() });
  await cmLog(c.id, actor, 'result.submit', input.outcome);
  const other = actor.uid === c.creatorUid ? c.opponentUid : c.creatorUid;
  await cmNotify(c.id, other, 'Result Submitted', `${actor.name} submitted a result for ${c.challengeId}.`);
}

export async function raiseDispute(actor: Actor, c: Challenge, reason: string, proofUrl: string, source: 'player' | 'staff' = 'player') {
  if (!reason.trim()) throw new Error('Write the reason.');
  if (proofUrl.trim() && !isHttpUrl(proofUrl)) throw new Error('Proof link must start with https://');
  const open = (await get(ref(db, `cm/disputes/${c.id}`))).val();
  if (open && open.status === 'open') throw new Error('A dispute is already open for this challenge.');
  const d: CmDispute = clean({ id: c.id, challengeId: c.challengeId, raisedBy: actor.uid, raisedByName: actor.name, reason: reason.trim().slice(0, 400), proofUrl: proofUrl.trim(), status: 'open', source, createdAt: now() });
  await set(ref(db, `cm/disputes/${c.id}`), d);
  await update(ref(db, `cm/challenges/${c.id}`), { status: 'disputed', updatedAt: now() });
  await cmLog(c.id, actor, 'dispute.raise', reason.slice(0, 120));
  await cmNotify(c.id, c.creatorUid, 'Dispute Updated', `A dispute was raised on ${c.challengeId}.`);
  await cmNotify(c.id, c.opponentUid, 'Dispute Updated', `A dispute was raised on ${c.challengeId}.`);
}

/* ------------------------------ admin / staff actions ------------------------------ */
export async function assignStaff(actor: Actor, c: Challenge, staffUid: string, staffName: string) {
  await update(ref(db, `cm/challenges/${c.id}`), { assignedStaff: staffUid.trim(), assignedStaffName: staffName.trim() || 'Staff', updatedAt: now() });
  await cmLog(c.id, actor, 'staff.assign', staffUid);
}
export async function claimChallenge(actor: Actor, c: Challenge) {
  await update(ref(db, `cm/challenges/${c.id}`), { assignedStaff: actor.uid, assignedStaffName: actor.name, updatedAt: now() });
  await cmLog(c.id, actor, 'staff.claim');
}

/** Staff verifies the evidence and submits their finding to admin (does NOT finish the challenge). */
export async function submitVerification(actor: Actor, c: Challenge, winnerUid: string, note: string) {
  if (actor.role !== 'staff' && actor.role !== 'admin') throw new Error('Not allowed.');
  if (winnerUid !== c.creatorUid && winnerUid !== c.opponentUid) throw new Error('Pick one of the two players.');
  const tx = await runTransaction(ref(db, `cm/verifications/${c.id}`), (cur) => (cur ? undefined : { staffUid: actor.uid, staffName: actor.name, winnerUid, note: note.slice(0, 300), createdAt: now() }));
  if (!tx.committed) throw new Error('This challenge is already verified.');
  await update(ref(db, `cm/challenges/${c.id}`), { verifiedBy: actor.uid, status: 'under_review', updatedAt: now() });
  await cmLog(c.id, actor, 'result.verify', winnerUid);
  await cmNotify(c.id, c.creatorUid, 'Result Verified', `Your result for ${c.challengeId} was verified. Final decision soon.`);
  await cmNotify(c.id, c.opponentUid, 'Result Verified', `Your result for ${c.challengeId} was verified. Final decision soon.`);
}

/** Admin only, written once (transaction). */
export async function declareFinal(actor: Actor, c: Challenge, winnerUid: string, note: string) {
  if (actor.role !== 'admin') throw new Error('Only admin can declare the final result.');
  const winnerName = winnerUid === c.creatorUid ? c.creatorName : c.opponentName || 'Player';
  const tx = await runTransaction(ref(db, `cm/final/${c.id}`), (cur) => (cur ? undefined : { winnerUid, winnerName, by: actor.uid, byRole: actor.role, note: note.slice(0, 300), createdAt: now() }));
  if (!tx.committed) throw new Error('Final result is already declared.');
  await update(ref(db, `cm/challenges/${c.id}`), { status: 'completed', winnerUid, updatedAt: now() });
  const d = (await get(ref(db, `cm/disputes/${c.id}`))).val();
  if (d && d.status === 'open') await update(ref(db, `cm/disputes/${c.id}`), { status: 'resolved', resolution: 'Final result declared' });
  await cmLog(c.id, actor, 'result.final', winnerName);
  await cmNotify(c.id, c.creatorUid, 'Final Result Declared', `${c.challengeId}: winner is ${winnerName}.`);
  await cmNotify(c.id, c.opponentUid, 'Final Result Declared', `${c.challengeId}: winner is ${winnerName}.`);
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
  if (actor.role !== 'admin') throw new Error('Only admin can resolve disputes.');
  await update(ref(db, `cm/disputes/${c.id}`), { status: 'resolved', resolution: resolution.slice(0, 300) });
  if (c.status === 'disputed') await update(ref(db, `cm/challenges/${c.id}`), { status: 'under_review', updatedAt: now() });
  await cmLog(c.id, actor, 'dispute.resolve', resolution);
  await cmNotify(c.id, c.creatorUid, 'Dispute Updated', `Dispute on ${c.challengeId}: ${resolution}`);
  await cmNotify(c.id, c.opponentUid, 'Dispute Updated', `Dispute on ${c.challengeId}: ${resolution}`);
}
