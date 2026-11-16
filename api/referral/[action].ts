/**
 * Referral rewards – Vercel serverless function (money is only ever moved here, by the server).
 *
 *   POST /api/referral/claim   { code }   New player joined with a friend's code → welcome bonus (Bonus wallet) at once.
 *   POST /api/referral/check              Pays the REFERRER once the friend has deposited the minimum AND joined the required matches.
 *
 * Rules (editable in Admin → Settings → Referral, stored in config/referral):
 *   welcomeAmount (default 5 Coins)  • referrerReward (default 10 Coins) • minDeposit (default 20 Coins) • minMatches (default 1)
 *
 * Self-contained on purpose (no relative imports) – same reason as api/zapupi/[action].ts.
 * Needs the same Vercel environment variable: FIREBASE_SERVICE_ACCOUNT.
 */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';

const DEFAULT_DB_URL = 'https://sahenshaesports05-b3e70-default-rtdb.asia-southeast1.firebasedatabase.app';
const DEFAULTS = { enabled: true, welcomeAmount: 5, referrerReward: 10, minDeposit: 20, minMatches: 1 };
const CLAIM_WINDOW_MS = 3 * 24 * 3600 * 1000; // a code can only be used within 3 days of creating the account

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

async function config() {
  const v = (await getDatabase().ref('config/referral').get()).val() || {};
  return {
    enabled: v.enabled !== false,
    welcomeAmount: v.welcomeAmount !== undefined ? num(v.welcomeAmount) : DEFAULTS.welcomeAmount,
    referrerReward: v.referrerReward !== undefined ? num(v.referrerReward) : DEFAULTS.referrerReward,
    minDeposit: v.minDeposit !== undefined ? num(v.minDeposit) : DEFAULTS.minDeposit,
    minMatches: v.minMatches !== undefined ? num(v.minMatches) : DEFAULTS.minMatches,
  };
}

const stamp = (ms: number) => {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }).formatToParts(new Date(ms));
  const g = (t: string) => p.find((x) => x.type === t)?.value || '';
  return `${g('day')} ${g('month')}, ${g('hour')}:${g('minute')} ${g('dayPeriod').toLowerCase()}`;
};

/** Adds free money to the BONUS wallet exactly once per ledger key. */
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

async function notify(uid: string, id: string, title: string, message: string) {
  const t = Date.now();
  await getDatabase().ref(`userNotifs/${uid}/${id}`).set({ id, title, message, type: 'reward', createdAt: t, time: stamp(t) });
}

async function logBonus(uid: string, id: string, source: string, title: string, amount: number) {
  await getDatabase().ref(`userBonus/${uid}/${id}`).set({ id, kind: 'credit', source, amount: r2(amount), title, createdAt: Date.now() });
}

async function logTx(uid: string, id: string, title: string, amount: number) {
  const t = Date.now();
  await getDatabase().ref(`userTx/${uid}/${id}`).set({ id, type: 'bonus', title, amount, isCredit: true, status: 'SUCCESS', referenceId: id, createdAt: t, timestamp: stamp(t) });
}

/* ----------------------------------- claim ----------------------------------- */
async function claim(uid: string, codeRaw: unknown) {
  const db = getDatabase();
  const cfg = await config();
  if (!cfg.enabled) return { status: 200, body: { ok: false, error: 'Referral rewards are switched off right now.' } };
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return { status: 400, body: { ok: false, error: 'Invalid referral code.' } };

  const referrer = (await db.ref(`inviteCodes/${code}`).get()).val();
  if (!referrer || typeof referrer !== 'string' || referrer === 'admin') return { status: 404, body: { ok: false, error: 'This referral code does not exist.' } };
  if (referrer === uid) return { status: 400, body: { ok: false, error: 'You cannot use your own code.' } };

  const user = await getAuth().getUser(uid);
  const created = new Date(user.metadata.creationTime).getTime();
  if (Date.now() - created > CLAIM_WINDOW_MS) return { status: 400, body: { ok: false, error: 'Referral codes can only be used when you create your account.' } };

  // one claim per account (atomic)
  const lock = await db.ref(`referrals/${uid}`).transaction((cur: any) => {
    if (cur) return;
    return { referrerUid: referrer, code, at: Date.now(), welcomeAmount: cfg.welcomeAmount, rewarded: false };
  });
  if (!lock.committed) return { status: 200, body: { ok: false, error: 'A referral code was already used on this account.' } };

  let credited = 0;
  if (cfg.welcomeAmount > 0) {
    const r = await creditBonus(uid, cfg.welcomeAmount, 'ref-welcome');
    if (r === 'ok') {
      credited = cfg.welcomeAmount;
      await logBonus(uid, 'BN-REF-WELCOME', 'referral_welcome', `Referral welcome bonus (code ${code})`, credited).catch(() => {});
      await logTx(uid, 'REF-WELCOME', `Referral welcome bonus (code ${code})`, credited).catch(() => {});
      await notify(uid, 'REF-WELCOME', 'Welcome bonus added 🎁', `${credited} Coins was added to your Bonus wallet for joining with a friend's code.`).catch(() => {});
    } else if (r === 'missing') {
      await db.ref(`referrals/${uid}`).remove(); // wallet not created yet – let the app retry
      return { status: 409, body: { ok: false, error: 'Your wallet is not ready yet. Please try again in a moment.' } };
    }
  }
  await db.ref(`referralStats/${referrer}/invited`).transaction((c: any) => num(c) + 1);
  await notify(referrer, `REF-JOIN-${uid.slice(0, 8)}`, 'A friend joined with your code 👥', cfg.referrerReward > 0 ? `You will get ${cfg.referrerReward} Coins when your friend deposits ${cfg.minDeposit} Coins+ and joins ${cfg.minMatches} match.` : 'Thanks for inviting friends!').catch(() => {});
  return { status: 200, body: { ok: true, welcome: credited, message: credited ? `${credited} Coins added to your Bonus wallet!` : 'Referral applied.' } };
}

/* ----------------------------------- check ----------------------------------- */
async function check(uid: string) {
  const db = getDatabase();
  const cfg = await config();
  const ref = (await db.ref(`referrals/${uid}`).get()).val();
  if (!ref || ref.rewarded) return { status: 200, body: { ok: true, state: ref ? 'rewarded' : 'none' } };
  if (!cfg.enabled || !(cfg.referrerReward > 0)) return { status: 200, body: { ok: true, state: 'off' } };

  // real deposits only: server-written gateway orders (+ admin approved manual deposits)
  const orders = (await db.ref(`gatewayOrders/${uid}`).get()).val() || {};
  let deposited = Object.values<any>(orders).filter((o) => o?.status === 'success').reduce((s, o) => s + num(o.amount), 0);
  const reqs = (await db.ref(`depositRequests/${uid}`).get()).val() || {};
  deposited += Object.values<any>(reqs).filter((r) => r?.status === 'approved' && r?.method !== 'ZapUPI').reduce((s, r) => s + num(r.amount), 0);

  const mine = (await db.ref(`userMatches/${uid}`).get()).val() || {};
  const matches = Object.values<any>(mine).filter((m) => (m?.status === 'joined' || m?.status === 'settled') && num(m?.fee) > 0).length;

  if (deposited + 0.001 < cfg.minDeposit || matches < cfg.minMatches) {
    return { status: 200, body: { ok: true, state: 'waiting', deposited: r2(deposited), matches, needDeposit: cfg.minDeposit, needMatches: cfg.minMatches } };
  }

  // pay the referrer exactly once
  const lock = await db.ref(`referrals/${uid}/rewarded`).transaction((c: any) => (c === true ? undefined : true));
  if (!lock.committed) return { status: 200, body: { ok: true, state: 'rewarded' } };
  const r = await creditBonus(ref.referrerUid, cfg.referrerReward, `refreward-${uid}`);
  if (r === 'missing') {
    await db.ref(`referrals/${uid}/rewarded`).set(false); // referrer wallet missing – retry later
    return { status: 200, body: { ok: true, state: 'waiting' } };
  }
  if (r === 'ok') {
    await db.ref(`referralStats/${ref.referrerUid}`).transaction((c: any) => ({ invited: num(c?.invited), rewarded: num(c?.rewarded) + 1, earned: r2(num(c?.earned) + cfg.referrerReward) }));
    await logBonus(ref.referrerUid, `BN-REF-REWARD-${uid.slice(0, 8)}`, 'referral_reward', 'Referral reward – your friend deposited and played', cfg.referrerReward).catch(() => {});
    await logTx(ref.referrerUid, `REF-REWARD-${uid.slice(0, 8)}`, 'Referral reward – your friend deposited and played', cfg.referrerReward).catch(() => {});
    await notify(ref.referrerUid, `REF-REWARD-${uid.slice(0, 8)}`, 'Referral reward received 🎉', `${cfg.referrerReward} Coins added to your Bonus wallet because your friend deposited ${cfg.minDeposit} Coins+ and played a match.`).catch(() => {});
  }
  return { status: 200, body: { ok: true, state: 'rewarded' } };
}

/* ---------------------------------- handler ---------------------------------- */
export default async function handler(req: any, res: any) {
  setup();
  if (!ready) return json(res, 503, { ok: false, error: `Referral is not configured. ${setupError}` });
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST.' });
  const uid = await requireUid(req);
  if (!uid) return json(res, 401, { ok: false, error: 'Session expired. Please login again.' });
  const action = String(req.query?.action || '');
  try {
    if ((await getDatabase().ref(`bans/${uid}`).get()).exists()) return json(res, 403, { ok: false, error: 'Account restricted.' });
    const r = action === 'claim' ? await claim(uid, readBody(req).code) : action === 'check' ? await check(uid) : { status: 404, body: { ok: false, error: 'Not found' } };
    return json(res, r.status, r.body);
  } catch (e: any) {
    console.error('[referral]', action, e);
    return json(res, 500, { ok: false, error: 'Could not process the referral right now.' });
  }
}
