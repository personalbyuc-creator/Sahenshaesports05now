/**
 * Challenge Mode – automatic money engine (Vercel serverless function).
 *
 *   POST /api/cm/settle  { id }   (Authorization: Bearer <Firebase ID token>)
 *
 * Safe to call any number of times: it looks at the challenge in the database and only does what the
 * current state demands (every wallet movement carries a ledger key, so nothing can be paid twice):
 *   • 5-minute reminder notification before the scheduled time
 *   • NO auto-cancel: an accepted challenge is never cancelled by time – only the creator / staff / admin can cancel it
 *   • refund when a challenge is cancelled or the final decision is "refund both"
 *   • payout when the final result is declared, or both players agree (one WON, one LOST)
 *       Admin_Revenue = (fee * 2) * commission / 100      -> treasury/ledger/<id>
 *       Winner_Payout = (fee * 2) - Admin_Revenue         -> winner's Winnings wallet
 *   • both players claim WON -> Disputed (money stays frozen until staff / admin decide)
 *   • chat + room credentials are deleted once the challenge is closed
 *
 * Needs the same Vercel environment variable as the other api routes: FIREBASE_SERVICE_ACCOUNT.
 * Self-contained on purpose (no relative imports).
 */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';

const DEFAULT_DB_URL = 'https://sahenshaesports05-b3e70-default-rtdb.asia-southeast1.firebasedatabase.app';
const ADMIN_EMAIL = 'sahenshaesports05@gmail.com';
const ROOM_WINDOW_MS = 10 * 60 * 1000;
const REMIND_BEFORE_MS = 5 * 60 * 1000;

const r2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const json = (res: any, status: number, body: object) => res.status(status).setHeader('Cache-Control', 'no-store').json(body);

let ready = false;
let setupError = '';
function setup() {
  if (ready) return;
  if (getApps().length) { ready = true; return; }
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) { setupError = 'FIREBASE_SERVICE_ACCOUNT is not set in Vercel environment variables.'; return; }
  try {
    const text = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const sa = JSON.parse(text);
    if (sa.private_key) sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
    initializeApp({ credential: cert(sa), databaseURL: (process.env.FIREBASE_DATABASE_URL || DEFAULT_DB_URL).trim() });
    ready = true;
  } catch (e: any) { setupError = `Firebase service account is invalid: ${e?.message || e}`; }
}

async function whoIs(req: any): Promise<{ uid: string; email: string } | null> {
  const m = /^Bearer (.+)$/.exec(String(req.headers.authorization || ''));
  if (!m) return null;
  try { const t = await getAuth().verifyIdToken(m[1]); return { uid: t.uid, email: String(t.email || '').toLowerCase() }; } catch { return null; }
}

const stamp = (ms: number) => {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }).formatToParts(new Date(ms));
  const g = (t: string) => p.find((x) => x.type === t)?.value || '';
  return `${g('day')} ${g('month')}, ${g('hour')}:${g('minute')} ${g('dayPeriod').toLowerCase()}`;
};
async function notify(uid: string | undefined, id: string, title: string, message: string, type = 'match') {
  if (!uid) return;
  const t = Date.now();
  await getDatabase().ref(`userNotifs/${uid}/${id}`).set({ id, title, message, type, createdAt: t, time: stamp(t) });
}
async function logTx(uid: string, id: string, title: string, amount: number, type: string, isCredit: boolean, ref: string) {
  const t = Date.now();
  await getDatabase().ref(`userTx/${uid}/${id}`).set({ id, type, title, amount, isCredit, status: 'SUCCESS', referenceId: ref, createdAt: t, timestamp: stamp(t) });
}

type Alloc = { deposit: number; winnings: number; bonus: number };
const readAlloc = (a: any): Alloc => ({ deposit: r2(num(a?.deposit)), winnings: r2(num(a?.winnings)), bonus: r2(num(a?.bonus)) });
const total = (a: Alloc) => r2(a.deposit + a.winnings + a.bonus);

async function readLedger(uid: string, key: string): Promise<Alloc | null> {
  const s = await getDatabase().ref(`users/${uid}/ledger/${key}`).get();
  return s.exists() ? readAlloc(s.val()) : null;
}
/** credits exactly once per ledger key */
async function credit(uid: string, add: Alloc, key: string): Promise<'ok' | 'already' | 'missing'> {
  let already = false, missing = false;
  const res = await getDatabase().ref(`users/${uid}`).transaction((node: any) => {
    already = false; missing = false;
    if (node === null || typeof node !== 'object') { missing = true; return node; }
    if (node.ledger && node.ledger[key]) { already = true; return; }
    node.depositBalance = r2(num(node.depositBalance) + add.deposit);
    node.winningsBalance = r2(num(node.winningsBalance) + add.winnings);
    node.bonusBalance = r2(num(node.bonusBalance) + add.bonus);
    node.ledger = { ...(node.ledger || {}), [key]: { ...add, kind: 'credit', at: Date.now() } };
    return node;
  });
  if (already) return 'already';
  if (!res.committed || missing) return 'missing';
  return 'ok';
}

async function isStaff(uid: string): Promise<boolean> {
  const s = await getDatabase().ref(`staff/${uid}`).get();
  const v = s.val();
  return !!v && v.active === true && v.perms?.duels === true;
}

async function closeRooms(id: string) {
  const db = getDatabase();
  await Promise.all([db.ref(`cm/chats/${id}`).remove(), db.ref(`cm/private/${id}`).remove()]);
}

async function refundBoth(id: string, c: any, why: string): Promise<boolean> {
  const db = getDatabase();
  let complete = true;
  for (const [uid, tag] of [[c.creatorUid, 'c'], [c.opponentUid, 'o']] as [string | undefined, string][]) {
    if (!uid) continue;
    const paid = await readLedger(uid, `cm-${id}-${tag}`);
    if (!paid || total(paid) <= 0) continue;
    const r = await credit(uid, paid, `cm-refund-${id}-${tag}`);
    if (r === 'missing') { complete = false; continue; }
    if (r === 'ok') {
      await logTx(uid, `CMR-${id}-${tag}`, `Challenge refund: ${c.title || id}`, total(paid), 'refund', true, id);
      await notify(uid, `CMR-${id}-${tag}`, 'Challenge Refund 💸', `${c.challengeId}: ${total(paid)} Coins returned to your wallet. (${why})`, 'reward');
    }
  }
  if (complete) {
    await db.ref(`cm/challenges/${id}`).update({ status: 'cancelled', refunded: true, cancelReason: why, updatedAt: Date.now() });
    await closeRooms(id);
  }
  return complete;
}

async function payout(id: string, c: any, winnerUid: string, byRole: string): Promise<boolean> {
  const db = getDatabase();
  if (winnerUid !== c.creatorUid && winnerUid !== c.opponentUid) return false;
  const cPaid = await readLedger(c.creatorUid, `cm-${id}-c`);
  const oPaid = c.opponentUid ? await readLedger(c.opponentUid, `cm-${id}-o`) : null;
  const free = num(c.entryFee) === 0; // free challenge: no stakes were taken, so nothing to pay out
  if (!free && (!cPaid || !oPaid)) {
    await db.ref(`cm/settlements/${id}`).update({ status: 'review', reason: 'A stake is missing – check manually.', at: Date.now() });
    return false;
  }
  const pot = free ? 0 : r2(Math.min(total(cPaid!), total(oPaid!)) * 2);
  const pct = Math.min(100, Math.max(0, num(c.commissionPct)));
  const adminRevenue = r2((pot * pct) / 100);
  const winnerPayout = r2(pot - adminRevenue);
  const r = free ? 'already' : await credit(winnerUid, { deposit: 0, bonus: 0, winnings: winnerPayout }, `cm-win-${id}`);
  if (r === 'missing') return false;
  if (free) {
    const loser = winnerUid === c.creatorUid ? c.opponentUid : c.creatorUid;
    await notify(winnerUid, `CMW-${id}`, 'Challenge Won! 🏆', `${c.challengeId}: you won the free challenge.`, 'reward');
    await notify(loser, `CML-${id}`, 'Final Result Declared', `${c.challengeId}: opponent was declared the winner.`);
  }
  if (r === 'ok') {
    await logTx(winnerUid, `CMW-${id}`, `Challenge won: ${c.title || c.challengeId}`, winnerPayout, 'match_win', true, id);
    await notify(winnerUid, `CMW-${id}`, 'Challenge Won! 🏆', `${c.challengeId}: ${winnerPayout} Coins added to your Winnings wallet.`, 'reward');
    const loser = winnerUid === c.creatorUid ? c.opponentUid : c.creatorUid;
    await notify(loser, `CML-${id}`, 'Final Result Declared', `${c.challengeId}: opponent was declared the winner.`);
  }
  if (!free) await db.ref(`treasury/ledger/cm-${id}`).set({ id: `cm-${id}`, challengeId: c.challengeId, amount: adminRevenue, pot, commissionPct: pct, at: Date.now() });
  await db.ref(`cm/challenges/${id}`).update({ status: 'completed', winnerUid, payout: winnerPayout, adminRevenue, completedAt: Date.now(), updatedAt: Date.now(), settledBy: byRole });
  await closeRooms(id);
  return true;
}

async function settle(id: string, caller: { uid: string; email: string }) {
  const db = getDatabase();
  const snap = await db.ref(`cm/challenges/${id}`).get();
  if (!snap.exists()) return { status: 404, body: { ok: false, error: 'Challenge not found.' } };
  let c = snap.val();
  const admin = caller.email === ADMIN_EMAIL;
  if (!admin && caller.uid !== c.creatorUid && caller.uid !== c.opponentUid && !(await isStaff(caller.uid))) {
    return { status: 403, body: { ok: false, error: 'Not allowed.' } };
  }
  const now = Date.now();

  // 5-minute reminder (once)
  if (['accepted', 'waiting'].includes(c.status) && c.scheduledAt && !c.remind5 && now >= c.scheduledAt - REMIND_BEFORE_MS && now < c.scheduledAt + ROOM_WINDOW_MS) {
    const tx = await db.ref(`cm/challenges/${id}/remind5`).transaction((v: any) => (v ? undefined : true));
    if (tx.committed) {
      const left = Math.max(0, Math.ceil((c.scheduledAt - now) / 60000));
      const msg = left > 0 ? `${c.challengeId} starts in ${left} min. Be ready!` : `${c.challengeId} is starting now. Challenger: enter Room ID & Password within 10 minutes.`;
      await notify(c.creatorUid, `CMT-${id}-c`, '⏰ Match starting soon', msg);
      await notify(c.opponentUid, `CMT-${id}-o`, '⏰ Match starting soon', msg);
    }
  }

  // already finished?
  const lock = await db.ref(`cm/settlements/${id}`).transaction((cur: any) => {
    if (cur && cur.status === 'done') return;
    if (cur && cur.status === 'settling' && now - num(cur.at) < 60_000) return;
    return { ...(cur || {}), status: 'settling', at: now };
  });

  // decide what the state demands
  let action: { type: 'none' } | { type: 'refund'; why: string } | { type: 'pay'; winner: string; by: string } = { type: 'none' };
  const finalSnap = await db.ref(`cm/final/${id}`).get();
  const fin = finalSnap.val();

  if (c.status === 'completed' || (c.status === 'cancelled' && c.refunded)) {
    if (lock.committed) await db.ref(`cm/settlements/${id}`).update({ status: 'done', doneAt: now });
    return { status: 200, body: { ok: true, state: c.status } };
  }
  if (!lock.committed) return { status: 200, body: { ok: true, state: 'busy' } };

  if (fin?.refund) action = { type: 'refund', why: fin.note || 'Refunded by staff decision' };
  else if (fin?.winnerUid) action = { type: 'pay', winner: fin.winnerUid, by: fin.byRole || 'staff' };
  else if (c.status === 'cancelled') action = { type: 'refund', why: c.cancelReason || 'Cancelled' };
  // NOTE: an OPEN challenge is never auto-cancelled any more – only its creator (or staff) can cancel it.
  // NOTE: an ACCEPTED challenge is never auto-cancelled by time either (no 10 minute rule) – it waits until the room is shared or someone cancels it.
  else if (c.opponentUid && ['result_submitted', 'under_review', 'live', 'ready'].includes(c.status)) {
    const rs = (await db.ref(`cm/results/${id}`).get()).val() || {};
    const a = rs[c.creatorUid], b = rs[c.opponentUid];
    if (a && b && !a.rejected && !b.rejected) {
      if (a.outcome === 'win' && b.outcome === 'loss') action = { type: 'pay', winner: c.creatorUid, by: 'system' };
      else if (a.outcome === 'loss' && b.outcome === 'win') action = { type: 'pay', winner: c.opponentUid, by: 'system' };
      else {
        await db.ref(`cm/challenges/${id}`).update({ status: 'disputed', updatedAt: now });
        const d = await db.ref(`cm/disputes/${id}`).get();
        if (!d.exists()) {
          await db.ref(`cm/disputes/${id}`).set({ id, challengeId: c.challengeId, raisedBy: 'system', raisedByName: 'System', reason: a.outcome === 'win' ? 'Both players claimed WON.' : 'Both players claimed LOST.', status: 'open', source: 'system', createdAt: now });
          await notify(c.creatorUid, `CMD-${id}-c`, 'Dispute Updated', `${c.challengeId}: results conflict. Stake is frozen – staff will review the screenshots.`);
          await notify(c.opponentUid, `CMD-${id}-o`, 'Dispute Updated', `${c.challengeId}: results conflict. Stake is frozen – staff will review the screenshots.`);
        }
      }
    }
  }

  let done = true;
  if (action.type === 'refund') done = await refundBoth(id, c, action.why);
  else if (action.type === 'pay') done = await payout(id, c, action.winner, action.by);
  else done = false;

  if (action.type !== 'none' && done) {
    await db.ref(`cm/settlements/${id}`).update({ status: 'done', doneAt: Date.now(), outcome: action.type });
    const d = await db.ref(`cm/disputes/${id}`).get();
    if (d.exists() && d.val().status === 'open') await db.ref(`cm/disputes/${id}`).update({ status: 'resolved', resolution: action.type === 'refund' ? 'Refunded' : 'Final result declared' });
  } else {
    await db.ref(`cm/settlements/${id}`).update({ status: 'idle', at: 0 });
  }
  return { status: 200, body: { ok: true, state: action.type, done } };
}

export default async function handler(req: any, res: any) {
  setup();
  if (!ready) return json(res, 503, { ok: false, error: `Challenge service is not configured. ${setupError}` });
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST.' });
  const who = await whoIs(req);
  if (!who) return json(res, 401, { ok: false, error: 'Session expired. Please login again.' });
  const action = String(req.query?.action || '');
  try {
    if (action !== 'settle') return json(res, 404, { ok: false, error: 'Not found' });
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
    const id = String(body?.id || '');
    if (!/^[-A-Za-z0-9_]{6,40}$/.test(id)) return json(res, 400, { ok: false, error: 'Bad challenge id.' });
    const r = await settle(id, who);
    return json(res, r.status, r.body);
  } catch (e: any) {
    console.error('[cm]', action, e);
    return json(res, 500, { ok: false, error: 'Could not process this right now. Please try again.' });
  }
}
