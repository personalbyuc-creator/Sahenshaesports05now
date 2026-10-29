/**
 * Bonus wallet – Vercel serverless function (free money is only ever added here, by the server).
 *
 *   POST /api/bonus/signup            New account → one-time signup bonus (Admin → Settings → Bonus).
 *   POST /api/bonus/redeem { code }   Promo / gift code → Bonus wallet (code type "bonus") or Deposit wallet (type "cash").
 *
 * Self-contained on purpose (no relative imports) – same reason as api/referral/[action].ts.
 * Needs the same Vercel environment variable: FIREBASE_SERVICE_ACCOUNT.
 */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';

const DEFAULT_DB_URL = 'https://sahenshaesports05-b3e70-default-rtdb.asia-southeast1.firebasedatabase.app';

const r2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const json = (res: any, status: number, body: object) => res.status(status).setHeader('Cache-Control', 'no-store').json(body);

let setupError = '';
let ready = false;
function setup() {
  if (ready || setupError) return;
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) {
    setupError = 'FIREBASE_SERVICE_ACCOUNT is not set in Vercel environment variables.';
    return;
  }
  try {
    if (!getApps().length) {
      const text = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
      const sa = JSON.parse(text);
      if (sa.private_key) sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
      initializeApp({ credential: cert(sa), databaseURL: (process.env.FIREBASE_DATABASE_URL || DEFAULT_DB_URL).trim() });
    }
    ready = true;
  } catch (e: any) {
    setupError = `Firebase service account is invalid: ${e?.message || e}`;
  }
}

function readBody(req: any): any {
  const b = req.body;
  if (b && typeof b === 'object') return b;
  if (typeof b === 'string') {
    try {
      return JSON.parse(b);
    } catch {
      return {};
    }
  }
  return {};
}

async function requireUid(req: any): Promise<string | null> {
  const m = /^Bearer (.+)$/.exec(String(req.headers.authorization || ''));
  if (!m) return null;
  try {
    return (await getAuth().verifyIdToken(m[1])).uid;
  } catch {
    return null;
  }
}

const stamp = (ms: number) => {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }).formatToParts(new Date(ms));
  const g = (t: string) => p.find((x) => x.type === t)?.value || '';
  return `${g('day')} ${g('month')}, ${g('hour')}:${g('minute')} ${g('dayPeriod').toLowerCase()}`;
};

async function notify(uid: string, id: string, title: string, message: string) {
  const t = Date.now();
  await getDatabase().ref(`userNotifs/${uid}/${id}`).set({ id, title, message, type: 'reward', createdAt: t, time: stamp(t) });
}

async function logTx(uid: string, id: string, title: string, amount: number, type: string, isCredit: boolean) {
  const t = Date.now();
  await getDatabase().ref(`userTx/${uid}/${id}`).set({ id, type, title, amount, isCredit, status: 'SUCCESS', referenceId: id, createdAt: t, timestamp: stamp(t) });
}

/** Adds free money to the BONUS wallet exactly once per ledger key (safe against retries / double taps). */
async function creditBonus(uid: string, amount: number, key: string): Promise<'ok' | 'already' | 'missing'> {
  const db = getDatabase();
  let state = 'ok' as 'ok' | 'already' | 'missing';
  const res = await db.ref(`users/${uid}`).transaction((node: any) => {
    state = 'ok';
    if (node === null || typeof node !== 'object') {
      state = 'missing';
      return node;
    }
    if (node.ledger && node.ledger[key]) {
      state = 'already';
      return;
    }
    node.bonusBalance = r2(num(node.bonusBalance) + amount);
    node.ledger = { ...(node.ledger || {}), [key]: { bonus: amount, deposit: 0, winnings: 0, kind: 'reward', at: Date.now() } };
    return node;
  });
  if (state === 'missing') return 'missing';
  if (state === 'already' || !res.committed) return 'already';
  return 'ok';
}

async function logBonus(uid: string, id: string, source: string, title: string, amount: number) {
  await getDatabase().ref(`userBonus/${uid}/${id}`).set({ id, kind: 'credit', source, amount: r2(amount), title, createdAt: Date.now() });
}

const SIGNUP_WINDOW_MS = 3 * 24 * 3600 * 1000; // only brand-new accounts get the signup bonus

/* ---------------------------------- signup ---------------------------------- */
async function signup(uid: string) {
  const db = getDatabase();
  const cfg = (await db.ref('config/bonus').get()).val() || {};
  const amount = cfg.signupAmount !== undefined ? Math.max(0, Math.min(1000, num(cfg.signupAmount))) : 10;
  if (!(amount > 0)) return { status: 200, body: { ok: true, state: 'off' } };

  const user = await getAuth().getUser(uid);
  const created = new Date(user.metadata.creationTime).getTime();
  if (Date.now() - created > SIGNUP_WINDOW_MS) return { status: 200, body: { ok: true, state: 'expired' } };

  const r = await creditBonus(uid, amount, 'signup-bonus');
  if (r === 'missing') return { status: 409, body: { ok: false, error: 'Your wallet is not ready yet. Please try again in a moment.' } };
  if (r === 'already') return { status: 200, body: { ok: true, state: 'already' } };

  await logBonus(uid, 'BN-SIGNUP', 'signup', 'Signup bonus', amount).catch(() => {});
  await logTx(uid, 'BN-SIGNUP', 'Signup bonus (Bonus wallet)', amount, 'bonus', true).catch(() => {});
  await notify(uid, 'BN-SIGNUP', 'Signup bonus added 🎁', `₹${amount} free bonus was added to your Bonus wallet. It can pay part of your tournament entry fees.`).catch(() => {});
  return { status: 200, body: { ok: true, state: 'credited', amount, message: `₹${amount} signup bonus added to your Bonus wallet!` } };
}

/* ---------------------------------- redeem ---------------------------------- */
async function redeem(uid: string, codeRaw: unknown) {
  const db = getDatabase();
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!code) return { status: 200, body: { ok: false, message: 'Please enter a code.' } };
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return { status: 200, body: { ok: false, message: 'Invalid or expired code. Please verify.' } };

  const rec = (await db.ref(`promoCodes/${code}`).get()).val();
  const amount = r2(num(rec?.amount));
  const type = rec?.type === 'cash' ? 'cash' : rec?.type === 'bonus' ? 'bonus' : '';
  if (!rec || rec.active === false || !type || !(amount > 0)) return { status: 200, body: { ok: false, message: 'Invalid or expired code. Please verify.' } };

  if ((await db.ref(`redeemedCodes/${uid}/${code}`).get()).val() === 'done') return { status: 200, body: { ok: false, message: 'Code has already been redeemed.' } };

  // 1) reserve one use (atomic – the usage limit can never be exceeded)
  const maxUses = num(rec.maxUses);
  const reserve = await db.ref(`promoCodes/${code}/used`).transaction((c: any) => {
    const used = num(c);
    if (maxUses > 0 && used >= maxUses) return;
    return used + 1;
  });
  if (!reserve.committed) return { status: 200, body: { ok: false, message: 'This code has reached its usage limit.' } };
  const release = () => db.ref(`promoCodes/${code}/used`).transaction((c: any) => (num(c) > 0 ? num(c) - 1 : c)).catch(() => {});

  // 2) credit the right wallet once per player (ledger key makes a second try a no-op)
  const key = `code-${code}`;
  let state: 'ok' | 'already' | 'missing' = 'ok';
  if (type === 'bonus') state = await creditBonus(uid, amount, key);
  else {
    const res = await db.ref(`users/${uid}`).transaction((node: any) => {
      state = 'ok';
      if (node === null || typeof node !== 'object') {
        state = 'missing';
        return node;
      }
      if (node.ledger && node.ledger[key]) {
        state = 'already';
        return;
      }
      node.depositBalance = r2(num(node.depositBalance) + amount);
      node.ledger = { ...(node.ledger || {}), [key]: { bonus: 0, deposit: amount, winnings: 0, kind: 'reward', at: Date.now() } };
      return node;
    });
    if (!res.committed && state === 'ok') state = 'already';
  }
  if (state !== 'ok') {
    await release();
    return state === 'missing'
      ? { status: 409, body: { ok: false, message: 'Your wallet is not ready yet. Please try again.' } }
      : { status: 200, body: { ok: false, message: 'Code has already been redeemed.' } };
  }

  // 3) lock the code for this player and write history
  await db.ref(`redeemedCodes/${uid}/${code}`).set('done');
  if (type === 'bonus') {
    await logBonus(uid, `BN-CODE-${code}`, 'code', `Code ${code}`, amount).catch(() => {});
    await logTx(uid, `CODE-${code}`, `Redeemed Code: ${code} (Bonus wallet)`, amount, 'bonus', true).catch(() => {});
  } else {
    await logTx(uid, `CODE-${code}`, `Redeemed Code: ${code}`, amount, 'deposit', true).catch(() => {});
  }
  return {
    status: 200,
    body: { ok: true, type, amount, message: type === 'bonus' ? `₹${amount} bonus added to your Bonus wallet!` : `₹${amount} added to your Deposit wallet!` },
  };
}

/* ---------------------------------- handler ---------------------------------- */
export default async function handler(req: any, res: any) {
  setup();
  if (!ready) return json(res, 503, { ok: false, error: `Bonus service is not configured. ${setupError}` });
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST.' });
  const uid = await requireUid(req);
  if (!uid) return json(res, 401, { ok: false, error: 'Session expired. Please login again.' });
  const action = String(req.query?.action || '');
  try {
    if ((await getDatabase().ref(`bans/${uid}`).get()).exists()) return json(res, 403, { ok: false, error: 'Account restricted.' });
    const r = action === 'signup' ? await signup(uid) : action === 'redeem' ? await redeem(uid, readBody(req).code) : { status: 404, body: { ok: false, error: 'Not found' } };
    return json(res, r.status, r.body);
  } catch (e: any) {
    console.error('[bonus]', action, e);
    return json(res, 500, { ok: false, error: 'Could not process this right now.', message: 'Could not process this right now. Please try again.' });
  }
}
