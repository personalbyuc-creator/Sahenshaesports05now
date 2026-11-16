/**
 * Match – SERVER-SIDE auto cancel when the Room ID & Password is not released in time.
 *
 *   GET|POST /api/match/autocancel    Vercel Cron (CRON_SECRET) or the admin
 *
 * RULE: a match (upcoming / ongoing) whose scheduled time + 20 minutes has passed and whose Room ID & Password
 *       was NEVER released, and which has players → the match is cancelled and EVERY player is refunded
 *       (exactly the wallets they paid from – deposit / winnings / bonus).
 *       • Room released at ANY moment up to the 20-minute mark (e.g. 12:19 for a 12:00 match) → nothing happens.
 *       • No players joined → nothing happens (the match is left as it is).
 *
 * Refund logic = same as the admin-panel "Cancel & Refund" (src/services/matches.ts → refundParticipant) and
 * uses the SAME ledger keys (`refund-<payKey>`), so a player can never be refunded twice (cron + manual cancel).
 *
 * Needs FIREBASE_SERVICE_ACCOUNT (and CRON_SECRET for the cron). Self-contained on purpose – see api/zapupi/[action].ts.
 */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';

const DEFAULT_DB_URL = 'https://sahenshaesports05-b3e70-default-rtdb.asia-southeast1.firebasedatabase.app';
const ADMIN_EMAIL = 'sahenshaesports05@gmail.com';
const ROOM_GRACE_MS = 20 * 60 * 1000;
const CLAIM_MS = 3 * 60 * 1000;
const REASON = 'Room ID & Password was not released within 20 minutes of the match time – match cancelled automatically and your entry fee refunded.';

const r2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const json = (res: any, status: number, body: object) => res.status(status).setHeader('Cache-Control', 'no-store').json(body);

let ready = false;
let setupError = '';
function setup() {
  if (ready) return;
  if (getApps().length) {
    ready = true;
    return;
  }
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) {
    setupError = 'FIREBASE_SERVICE_ACCOUNT is not set in Vercel environment variables.';
    return;
  }
  try {
    const text = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const sa = JSON.parse(text);
    if (sa.private_key) sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
    initializeApp({ credential: cert(sa), databaseURL: (process.env.FIREBASE_DATABASE_URL || DEFAULT_DB_URL).trim() });
    ready = true;
  } catch (e: any) {
    setupError = `Firebase service account is invalid: ${e?.message || e}`;
  }
}

const stamp = (ms: number) => {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }).formatToParts(new Date(ms));
  const g = (t: string) => p.find((x) => x.type === t)?.value || '';
  return `${g('day')} ${g('month')}, ${g('hour')}:${g('minute')} ${g('dayPeriod').toLowerCase()}`;
};

type Alloc = { bonus: number; deposit: number; winnings: number };
const readAlloc = (raw: any): Alloc => ({ bonus: r2(num(raw?.bonus)), deposit: r2(num(raw?.deposit)), winnings: r2(num(raw?.winnings)) });
const allocTotal = (a: Alloc) => r2(a.bonus + a.deposit + a.winnings);

/** which wallets paid this player's entry fee (same order of trust as the admin panel) */
async function resolvePaidAlloc(match: any, uid: string, p: any): Promise<Alloc | null> {
  const fee = r2(num(p.fee !== undefined && p.fee !== null ? p.fee : match.entryFee));
  if (p.payKey) {
    const led = (await getDatabase().ref(`users/${uid}/ledger/${p.payKey}`).get()).val();
    if (led) {
      const a = readAlloc(led);
      if (Math.abs(allocTotal(a) - fee) < 0.01) return a;
    }
  }
  if (p.paid) {
    const a = readAlloc(p.paid);
    if (Math.abs(allocTotal(a) - fee) < 0.01) return a;
  }
  if (p.status === 'joining') return null; // never paid
  return { bonus: 0, deposit: fee, winnings: 0 };
}

/** give the money back exactly once per ledger key */
async function credit(uid: string, add: Alloc, key: string): Promise<'ok' | 'already' | 'missing'> {
  let state = 'ok' as 'ok' | 'already' | 'missing';
  const res = await getDatabase().ref(`users/${uid}`).transaction((node: any) => {
    state = 'ok';
    if (node === null || typeof node !== 'object') {
      state = 'missing';
      return node;
    }
    if (node.ledger && node.ledger[key]) {
      state = 'already';
      return;
    }
    node.depositBalance = r2(num(node.depositBalance) + add.deposit);
    node.winningsBalance = r2(num(node.winningsBalance) + add.winnings);
    node.bonusBalance = r2(num(node.bonusBalance) + add.bonus);
    node.ledger = { ...(node.ledger || {}), [key]: { ...add, kind: 'credit', at: Date.now() } };
    return node;
  });
  if (state === 'missing') return 'missing';
  if (state === 'already' || !res.committed) return 'already';
  return 'ok';
}

async function refundOne(match: any, uid: string, p: any): Promise<{ ok: boolean; amount: number; error?: string }> {
  const db = getDatabase();
  if (p.status === 'refunded') return { ok: true, amount: 0 };
  if (p.status === 'settled') return { ok: true, amount: 0 };
  const payKey = p.payKey || `join-${match.id}-${p.joinedAt}`;
  const alloc = await resolvePaidAlloc(match, uid, p);
  let amount = 0;
  if (alloc && allocTotal(alloc) > 0) {
    const r = await credit(uid, alloc, `refund-${payKey}`);
    if (r === 'missing') return { ok: false, amount: 0, error: 'wallet not found' };
    amount = allocTotal(alloc);
    const parts = [alloc.deposit > 0 ? `${alloc.deposit} Coins Deposit` : '', alloc.winnings > 0 ? `${alloc.winnings} Coins Winnings` : '', alloc.bonus > 0 ? `${alloc.bonus} Coins Bonus` : ''].filter(Boolean);
    const t = Date.now();
    await db.ref(`userTx/${uid}/REFUND-${payKey}`).set({ id: `REFUND-${payKey}`, type: 'match_refund', title: `Refund: ${match.title} (${parts.join(' + ')})`, amount, isCredit: true, referenceId: `REFUND-${match.id}`, status: 'SUCCESS', createdAt: t, timestamp: stamp(t) }).catch(() => {});
    if (alloc.bonus > 0) {
      await db.ref(`userBonus/${uid}/BN-REFUND-${payKey}`).set({ id: `BN-REFUND-${payKey}`, kind: 'refund', source: 'match_refund', amount: alloc.bonus, title: `Bonus returned: ${match.title}`, createdAt: t }).catch(() => {});
    }
  }
  const slots: number[] = Array.isArray(p.slots) && p.slots.length ? p.slots : p.slot ? [p.slot] : [];
  await db.ref().update({
    [`matchParticipants/${match.id}/${uid}/status`]: 'refunded',
    [`matchParticipants/${match.id}/${uid}/refundedAt`]: Date.now(),
    [`matchParticipants/${match.id}/${uid}/refundReason`]: REASON,
    [`userMatches/${uid}/${match.id}/status`]: 'refunded',
    [`matchMembers/${match.id}/${uid}`]: null,
    ...Object.fromEntries(slots.map((n) => [`matchSlots/${match.id}/${n}`, null])),
  });
  const t = Date.now();
  await db.ref(`userNotifs/${uid}/REFUND-${payKey}`).set({
    id: `REFUND-${payKey}`,
    title: amount > 0 ? `Refund Credited ${amount} Coins 💸` : 'Registration Removed',
    message: `${match.title}: ${REASON}${amount > 0 ? `\n${amount} Coins has been returned to the same wallet(s) you paid from.` : ''}`,
    type: 'match',
    createdAt: t,
    time: stamp(t),
  }).catch(() => {});
  return { ok: true, amount };
}

async function cancelOne(m: any): Promise<{ id: string; title: string; status: string; refunded?: number; amount?: number; error?: string }> {
  const db = getDatabase();
  const base = { id: String(m.id), title: String(m.title || '') };
  const now = Date.now();

  // claim – cron runs / a manual cancel never work on the same match at the same moment
  const claim = await db.ref(`matches/${m.id}/autoCancelClaimAt`).transaction((cur: any) => (cur && now - num(cur) < CLAIM_MS ? undefined : now));
  if (!claim.committed) return { ...base, status: 'busy' };

  // re-check with fresh data: the admin may have released the room a second ago
  const fresh = (await db.ref(`matches/${m.id}`).get()).val();
  const room = (await db.ref(`matchRooms/${m.id}`).get()).exists();
  const released = !fresh || fresh.roomReleased === true || num(fresh.roomReleasedAt) > 0 || room;
  if (!fresh || (fresh.status !== 'upcoming' && fresh.status !== 'ongoing') || released) {
    await db.ref(`matches/${m.id}/autoCancelClaimAt`).remove().catch(() => {});
    return { ...base, status: 'skipped' };
  }
  const match = { ...fresh, id: m.id };

  const parts = (await db.ref(`matchParticipants/${m.id}`).get()).val() || {};
  const players = Object.entries<any>(parts).filter(([, p]) => p && (p.status === 'joined' || p.status === 'joining'));
  if (players.filter(([, p]) => p.status === 'joined').length === 0) {
    await db.ref(`matches/${m.id}/autoCancelClaimAt`).remove().catch(() => {});
    return { ...base, status: 'no-players' };
  }

  // players can no longer join while the refunds run
  await db.ref(`matches/${m.id}`).update({ cancelling: true, cancelReason: REASON });

  let refunded = 0;
  let amount = 0;
  const errors: string[] = [];
  const done = new Set<string>();
  for (let pass = 0; pass < 2; pass++) {
    const cur = pass === 0 ? players : Object.entries<any>((await db.ref(`matchParticipants/${m.id}`).get()).val() || {}).filter(([, p]) => p && (p.status === 'joined' || p.status === 'joining'));
    const todo = cur.filter(([uid]) => !done.has(uid));
    if (!todo.length) break;
    for (const [uid, p] of todo) {
      done.add(uid);
      try {
        const r = await refundOne(match, uid, p);
        if (r.ok) {
          refunded += 1;
          amount = r2(amount + r.amount);
        } else errors.push(`${p.inGameName || p.name || uid}: ${r.error}`);
      } catch (e: any) {
        errors.push(`${p.inGameName || p.name || uid}: ${String(e?.message || e).slice(0, 80)}`);
      }
    }
  }

  if (errors.length) {
    // leave "cancelling" on – the next cron run (or the admin's Cancel & Refund) finishes the rest; refunds are idempotent
    await db.ref(`matches/${m.id}/autoCancelClaimAt`).remove().catch(() => {});
    return { ...base, status: 'partial', refunded, amount, error: errors.join(' | ') };
  }

  await db.ref(`matches/${m.id}`).update({
    status: 'cancelled',
    cancelledAt: Date.now(),
    cancelReason: REASON,
    cancelling: null,
    roomReleased: false,
    autoCancelled: true,
    autoCancelClaimAt: null,
  });
  await db.ref(`matchRooms/${m.id}`).remove().catch(() => {});
  const id = `LOG-AUTO-${m.id}`;
  await db.ref(`auditLogs/${id}`).set({ id, action: 'match.autocancel', detail: `${match.title}: no Room ID/Password within 20 min – ${refunded} players refunded ${amount} Coins`, actorUid: 'system', actorName: 'Auto (server)', role: 'admin', createdAt: Date.now(), time: stamp(Date.now()) }).catch(() => {});
  return { ...base, status: 'cancelled', refunded, amount };
}

async function run() {
  const all = (await getDatabase().ref('matches').get()).val() || {};
  const now = Date.now();
  const due = Object.entries<any>(all)
    .map(([k, m]) => ({ ...m, id: m?.id ?? k }))
    .filter(
      (m) =>
        m &&
        (m.status === 'upcoming' || m.status === 'ongoing') &&
        num(m.startAt) > 0 &&
        num(m.startAt) + ROOM_GRACE_MS <= now &&
        m.roomReleased !== true &&
        !(num(m.roomReleasedAt) > 0) &&
        (num(m.filledSlots) > 0 || m.cancelling === true)
    );
  const results = [];
  for (const m of due) {
    try {
      results.push(await cancelOne(m));
    } catch (e: any) {
      results.push({ id: String(m.id), title: String(m.title || ''), status: 'failed', error: String(e?.message || e).slice(0, 200) });
    }
  }
  return { checked: Object.keys(all).length, due: due.length, results };
}

async function isAdmin(req: any): Promise<boolean> {
  const m = /^Bearer (.+)$/.exec(String(req.headers.authorization || ''));
  if (!m) return false;
  try {
    const t = await getAuth().verifyIdToken(m[1]);
    return String(t.email || '').toLowerCase() === ADMIN_EMAIL;
  } catch {
    return false;
  }
}

export default async function handler(req: any, res: any) {
  setup();
  if (!ready) return json(res, 503, { ok: false, error: `Match service is not configured. ${setupError}` });
  const action = String(req.query?.action || '');
  try {
    if (action === 'autocancel') {
      const secret = (process.env.CRON_SECRET || '').trim();
      const authz = String(req.headers.authorization || '');
      const allowed = (!!secret && authz === `Bearer ${secret}`) || (await isAdmin(req));
      if (!allowed) return json(res, 401, { ok: false, error: 'Not allowed.' });
      return json(res, 200, { ok: true, ...(await run()) });
    }
    return json(res, 404, { ok: false, error: 'Not found' });
  } catch (e: any) {
    console.error('[match]', action, e);
    return json(res, 500, { ok: false, error: 'Could not process this right now.' });
  }
}
