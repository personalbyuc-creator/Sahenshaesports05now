/**
 * VIP pass – Vercel serverless function.
 *
 *   POST /api/vip/buy { plan: "weekly" | "monthly", requestId }
 *
 * The price and the number of days come from the database (Admin → Settings → VIP pass), never from the browser.
 * The amount is cut from the Deposit wallet first, then the Winnings wallet (Bonus money cannot buy VIP) and the VIP
 * flag is set in ONE atomic step. Buying again while VIP is active ADDS the days to the end of the current pass.
 *
 * Self-contained on purpose (no relative imports). Needs the Vercel environment variable FIREBASE_SERVICE_ACCOUNT.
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

const DAY = 24 * 3600 * 1000;
const DEFAULTS = { enabled: true, weeklyPrice: 99, weeklyDays: 7, monthlyPrice: 349, monthlyDays: 30 };

async function buy(uid: string, body: any) {
  const db = getDatabase();
  const plan = body?.plan === 'monthly' ? 'monthly' : body?.plan === 'weekly' ? 'weekly' : '';
  const requestId = String(body?.requestId || '');
  if (!plan) return { status: 400, body: { ok: false, error: 'Select a plan first.' } };
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(requestId)) return { status: 400, body: { ok: false, error: 'Invalid request. Please try again.' } };

  const c = (await db.ref('config/vip').get()).val() || {};
  if (c.enabled === false) return { status: 200, body: { ok: false, error: 'VIP pass is not available right now.' } };
  const price = r2(plan === 'weekly' ? (c.weeklyPrice !== undefined ? num(c.weeklyPrice) : DEFAULTS.weeklyPrice) : c.monthlyPrice !== undefined ? num(c.monthlyPrice) : DEFAULTS.monthlyPrice);
  const days = Math.max(1, Math.floor(plan === 'weekly' ? (c.weeklyDays !== undefined ? num(c.weeklyDays) : DEFAULTS.weeklyDays) : c.monthlyDays !== undefined ? num(c.monthlyDays) : DEFAULTS.monthlyDays));
  if (!(price > 0)) return { status: 200, body: { ok: false, error: 'This plan is not available right now.' } };

  const key = `vip-${requestId}`;
  let failure = '';
  let already = false;
  let until = 0;
  let paidDeposit = 0;
  let paidWinnings = 0;
  const now = Date.now();

  const res = await db.ref(`users/${uid}`).transaction((node: any) => {
    failure = '';
    already = false;
    if (node === null || typeof node !== 'object') {
      failure = 'Wallet not found. Please try again.';
      return node;
    }
    if (node.ledger && node.ledger[key]) {
      already = true;
      until = num(node.profile?.vipUntil);
      return;
    }
    const dep = num(node.depositBalance);
    const win = num(node.winningsBalance);
    if (dep + win + 1e-9 < price) {
      failure = `Not enough balance. You need ${price} Coins in your Deposit / Winnings wallet (you have ${r2(dep + win)} Coins). Bonus money cannot buy VIP.`;
      return;
    }
    paidDeposit = Math.min(dep, price);
    paidWinnings = r2(price - paidDeposit);
    node.depositBalance = r2(dep - paidDeposit);
    node.winningsBalance = r2(win - paidWinnings);

    const profile = node.profile || {};
    const currentEnd = profile.isVip === true && num(profile.vipUntil) > now ? num(profile.vipUntil) : now;
    until = currentEnd + days * DAY;
    profile.isVip = true;
    profile.vipUntil = until;
    profile.vipDaysLeft = Math.max(1, Math.ceil((until - now) / DAY));
    node.profile = profile;
    node.ledger = { ...(node.ledger || {}), [key]: { bonus: 0, deposit: paidDeposit, winnings: paidWinnings, kind: 'debit', amount: price, at: now } };
    return node;
  });

  if (already) return { status: 200, body: { ok: true, already: true, vipUntil: until, message: 'VIP is already active.' } };
  if (!res.committed) return { status: 200, body: { ok: false, error: failure || 'Could not complete the purchase. Please try again.' } };

  const label = plan === 'weekly' ? 'Weekly' : 'Monthly';
  const id = `VIP-${requestId}`;
  await logTx(uid, id, `VIP Pass (${label} • ${days} days)`, price, 'match_fee', false).catch(() => {});
  await notify(uid, id, 'VIP activated 👑', `Your ${label} VIP pass is active until ${stamp(until)}. ${price} Coins was taken from your wallet.`).catch(() => {});
  await db.ref(`vipPurchases/${uid}/${id}`).set({ id, uid, plan, days, price, until, createdAt: now }).catch(() => {});
  await syncPublic(uid).catch(() => {});
  return { status: 200, body: { ok: true, vipUntil: until, days, price, message: `VIP activated for ${days} days!` } };
}

/** Copies the SAFE, public parts of a profile (photo + VIP state) to publicProfiles/{uid} so the leaderboard can show them to everyone. */
async function syncPublic(uid: string) {
  const db = getDatabase();
  const p = (await db.ref(`users/${uid}/profile`).get()).val() || {};
  const avatar = typeof p.avatarUrl === 'string' && p.avatarUrl.length > 0 && p.avatarUrl.length < 2000 ? p.avatarUrl : null;
  await db.ref(`publicProfiles/${uid}`).set({
    avatarUrl: avatar,
    isVip: p.isVip === true,
    vipDaysLeft: num(p.vipDaysLeft),
    vipUntil: num(p.vipUntil) || null,
  });
}

export default async function handler(req: any, res: any) {
  setup();
  if (!ready) return json(res, 503, { ok: false, error: `VIP service is not configured. ${setupError}` });
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST.' });
  const uid = await requireUid(req);
  if (!uid) return json(res, 401, { ok: false, error: 'Session expired. Please login again.' });
  const action = String(req.query?.action || '');
  try {
    if ((await getDatabase().ref(`bans/${uid}`).get()).exists()) return json(res, 403, { ok: false, error: 'Account restricted.' });
    if (action === 'sync') {
      await syncPublic(uid);
      return json(res, 200, { ok: true });
    }
    const r = action === 'buy' ? await buy(uid, readBody(req)) : { status: 404, body: { ok: false, error: 'Not found' } };
    return json(res, r.status, r.body);
  } catch (e: any) {
    console.error('[vip]', action, e);
    return json(res, 500, { ok: false, error: 'Could not complete the purchase right now. Please try again.' });
  }
}
