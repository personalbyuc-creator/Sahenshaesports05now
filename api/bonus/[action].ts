/**
 * Bonus wallet – Vercel serverless function (free money is only ever added here, by the server).
 *
 *   POST /api/bonus/signup            New account → one-time signup bonus (Admin → Settings → Bonus).
 *   POST /api/bonus/redeem { code }   GIFT code → Bonus wallet (code type "bonus") or Deposit wallet (type "cash").
 *                                     (promo % codes are refused here – they only work in Deposit / Withdraw)
 *   POST /api/bonus/promo-check   { code, use:'deposit'|'withdrawal', amount, baseFee? }  → preview of the promo benefit
 *   POST /api/bonus/promo-reserve { code, amount, baseFee, refId }  → withdrawal: uses one promo use up, returns fee / net
 *   POST /api/bonus/spin                                            → Spin to Win: the SERVER draws the result, takes 1 ticket, pays the prize into the Bonus wallet
 *   POST /api/bonus/roll-matches                                    → moves an upcoming match with 0 joined players to the next day (same time) 15 min after its start
 *   POST /api/bonus/promo-release { refId }                         → gives the use back if the withdrawal request failed
 *
 * Self-contained on purpose (no relative imports) – same reason as api/referral/[action].ts.
 * Needs the same Vercel environment variable: FIREBASE_SERVICE_ACCOUNT.
 */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { randomInt } from 'node:crypto';

const DEFAULT_DB_URL = 'https://sahenshaesports05-b3e70-default-rtdb.asia-southeast1.firebasedatabase.app';

const r2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const json = (res: any, status: number, body: object) => res.status(status).setHeader('Cache-Control', 'no-store').json(body);

/* ------------------------- promo codes (deposit / withdrawal) ------------------------- */
// Two different kinds of code, they can NEVER be used in each other's place:
//   promo = % code typed in Deposit / Withdraw  (discount or extra amount, admin sets the %)
//   gift  = fixed Coin reward code typed in Wallet → Redeem code (plain bonus / cash)
const PROMO_CODE_RE = /^[A-Z0-9_-]{3,30}$/;

function promoClassOf(rec: any): 'promo' | 'gift' | '' {
  if (!rec || typeof rec !== 'object') return '';
  if (rec.kind === 'gift') return num(rec.amount) > 0 ? 'gift' : '';
  if (num(rec.percent) > 0) return 'promo';
  return num(rec.amount) > 0 ? 'gift' : ''; // old fixed-amount codes (saved before the percent promo existed)
}

function promoQuote(rec: any, use: 'deposit' | 'withdrawal', amount: number, baseFee = 0) {
  const percent = Math.min(100, Math.max(0, num(rec.percent)));
  const cap = num(rec.maxBenefit); // Coin limit of the benefit (0 = no limit)
  const mode: 'discount' | 'extra' = rec.mode === 'extra' ? 'extra' : 'discount';
  const capped = (raw: number) => r2(cap > 0 ? Math.min(raw, cap) : raw);
  if (use === 'deposit') {
    if (mode === 'discount') {
      const benefit = Math.min(capped((amount * percent) / 100), r2(amount - 1));
      return { mode, percent, benefit, pay: r2(amount - benefit), credit: amount };
    }
    const benefit = capped((amount * percent) / 100);
    return { mode, percent, benefit, pay: amount, credit: r2(amount + benefit) };
  }
  if (mode === 'discount') {
    const benefit = capped((baseFee * percent) / 100); // % off the instant-withdrawal tax
    return { mode, percent, benefit, fee: r2(baseFee - benefit), net: r2(amount - baseFee + benefit) };
  }
  const benefit = capped((amount * percent) / 100); // % extra paid on top of the payout
  return { mode, percent, benefit, fee: baseFee, net: r2(amount - baseFee + benefit) };
}

type PromoEval =
  | { ok: false; message: string }
  | { ok: true; message?: undefined; code: string; rec: any; quote: ReturnType<typeof promoQuote> };

/** Checks a promo code for one deposit / withdrawal. Does not use it up. */
async function promoEvaluate(db: any, uid: string, codeRaw: unknown, use: 'deposit' | 'withdrawal', amount: number, baseFee = 0): Promise<PromoEval> {
  const bad = (message: string): PromoEval => ({ ok: false, message });
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!code) return bad('Please enter a promo code.');
  if (!PROMO_CODE_RE.test(code)) return bad('Invalid or expired promo code.');
  const rec = (await db.ref(`promoCodes/${code}`).get()).val();
  const cls = promoClassOf(rec);
  if (!cls) return bad('Invalid or expired promo code.');
  if (cls === 'gift') return bad('This is a gift code. Redeem it in Wallet → Redeem Gift Code.');
  if (rec.active === false) return bad('This promo code is not active.');
  const on = rec.applyOn === 'withdrawal' ? 'withdrawal' : rec.applyOn === 'both' ? 'both' : 'deposit';
  if (on !== 'both' && on !== use) return bad(`This promo code works only on ${on === 'deposit' ? 'Deposit' : 'Withdrawal'}.`);
  if (num(rec.expiresAt) > 0 && Date.now() > num(rec.expiresAt)) return bad('This promo code has expired.');
  if (num(rec.minAmount) > 0 && amount < num(rec.minAmount)) return bad(`Minimum amount for this promo code is ${num(rec.minAmount)} Coins.`);
  const maxUses = num(rec.maxUses);
  if (maxUses > 0 && num(rec.used) >= maxUses) return bad('This promo code has reached its usage limit.');
  const per = Math.max(1, Math.floor(num(rec.perUserLimit)) || 1);
  if (num((await db.ref(`promoUsage/${uid}/${code}`).get()).val()) >= per) return bad('You have already used this promo code.');
  const quote = promoQuote(rec, use, amount, baseFee);
  if (!(quote.benefit > 0)) {
    return bad(use === 'withdrawal' && quote.mode === 'discount' ? 'This withdrawal has no tax, so this code gives no discount. Use it on an Instant withdrawal.' : 'This promo code gives no benefit on this amount.');
  }
  return { ok: true, code, rec, quote };
}

/** Uses up one promo use (atomic: the total limit and the per-player limit can never be exceeded). */
async function promoReserve(db: any, uid: string, code: string, rec: any): Promise<boolean> {
  const maxUses = num(rec.maxUses);
  const per = Math.max(1, Math.floor(num(rec.perUserLimit)) || 1);
  const g = await db.ref(`promoCodes/${code}/used`).transaction((c: any) => {
    const u = num(c);
    if (maxUses > 0 && u >= maxUses) return;
    return u + 1;
  });
  if (!g.committed) return false;
  const p = await db.ref(`promoUsage/${uid}/${code}`).transaction((c: any) => {
    const u = num(c);
    if (u >= per) return;
    return u + 1;
  });
  if (!p.committed) {
    await db.ref(`promoCodes/${code}/used`).transaction((c: any) => (num(c) > 0 ? num(c) - 1 : c)).catch(() => {});
    return false;
  }
  return true;
}

/** Gives one promo use back (payment failed / request could not be created). */
async function promoRelease(db: any, uid: string, code: string) {
  const dec = (c: any) => (num(c) > 0 ? num(c) - 1 : c);
  await db.ref(`promoCodes/${code}/used`).transaction(dec).catch(() => {});
  await db.ref(`promoUsage/${uid}/${code}`).transaction(dec).catch(() => {});
}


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
  await notify(uid, 'BN-SIGNUP', 'Signup bonus added 🎁', `${amount} Coins free bonus was added to your Bonus wallet. It can pay part of your tournament entry fees.`).catch(() => {});
  return { status: 200, body: { ok: true, state: 'credited', amount, message: `${amount} Coins signup bonus added to your Bonus wallet!` } };
}

/* ---------------------------------- redeem ---------------------------------- */
async function redeem(uid: string, codeRaw: unknown) {
  const db = getDatabase();
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!code) return { status: 200, body: { ok: false, message: 'Please enter a code.' } };
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return { status: 200, body: { ok: false, message: 'Invalid or expired code. Please verify.' } };

  const rec = (await db.ref(`promoCodes/${code}`).get()).val();
  const cls = promoClassOf(rec);
  // a promo (%) code can never be redeemed here – it only works in Deposit / Withdraw
  if (cls === 'promo') return { status: 200, body: { ok: false, message: 'This is a promo code. Use it while you Deposit or Withdraw, not in Redeem.' } };
  const amount = r2(num(rec?.amount));
  const type = rec?.type === 'cash' ? 'cash' : rec?.type === 'bonus' ? 'bonus' : '';
  if (cls !== 'gift' || rec.active === false || !type || !(amount > 0)) return { status: 200, body: { ok: false, message: 'Invalid or expired code. Please verify.' } };
  if (num(rec.expiresAt) > 0 && Date.now() > num(rec.expiresAt)) return { status: 200, body: { ok: false, message: 'This code has expired.' } };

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
  try {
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
  } catch (e) {
    await release(); // never burn a use when something crashed
    throw e;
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
    body: { ok: true, type, amount, message: type === 'bonus' ? `${amount} Coins bonus added to your Bonus wallet!` : `${amount} Coins added to your Deposit wallet!` },
  };
}


/* ------------------------------ promo (deposit / withdrawal) ------------------------------ */
function readUse(v: unknown): 'deposit' | 'withdrawal' | '' {
  return v === 'deposit' || v === 'withdrawal' ? v : '';
}

async function promoCheck(uid: string, body: any) {
  const use = readUse(body.use);
  const amount = r2(num(body.amount));
  if (!use || !(amount > 0)) return { status: 200, body: { ok: false, message: 'Enter the amount first, then apply the promo code.' } };
  const baseFee = use === 'withdrawal' ? Math.max(0, Math.min(r2(num(body.baseFee)), amount)) : 0;
  const ev = await promoEvaluate(getDatabase(), uid, body.code, use, amount, baseFee);
  if (!ev.ok) return { status: 200, body: { ok: false, message: ev.message } };
  return { status: 200, body: { ok: true, code: ev.code, use, ...ev.quote } };
}

async function promoReserveWithdrawal(uid: string, body: any) {
  const db = getDatabase();
  const refId = String(body.refId || '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(refId)) return { status: 400, body: { ok: false, message: 'Invalid request.' } };
  const amount = r2(num(body.amount));
  const baseFee = Math.max(0, Math.min(r2(num(body.baseFee)), amount));
  const ev = await promoEvaluate(db, uid, body.code, 'withdrawal', amount, baseFee);
  if (!ev.ok) return { status: 200, body: { ok: false, message: ev.message } };
  if (!(await promoReserve(db, uid, ev.code, ev.rec))) return { status: 200, body: { ok: false, message: 'This promo code has reached its limit.' } };
  await db.ref(`promoHolds/${uid}/${refId}`).set({ code: ev.code, at: Date.now() });
  return { status: 200, body: { ok: true, code: ev.code, use: 'withdrawal', ...ev.quote } };
}

async function promoReleaseWithdrawal(uid: string, body: any) {
  const db = getDatabase();
  const refId = String(body.refId || '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(refId)) return { status: 200, body: { ok: true } };
  // only possible when the withdrawal request does not exist (it failed) – a real request can never give its use back
  if ((await db.ref(`withdrawals/${uid}/${refId}`).get()).exists()) return { status: 200, body: { ok: true, kept: true } };
  const hold = (await db.ref(`promoHolds/${uid}/${refId}`).get()).val();
  if (hold?.code) {
    await db.ref(`promoHolds/${uid}/${refId}`).remove();
    await promoRelease(db, uid, String(hold.code));
  }
  return { status: 200, body: { ok: true } };
}


/* ----------------------------------- spin to win ----------------------------------- */
// Keep identical to WHEEL_SEGMENTS in src/utils/rewards.ts (weights add up to 100 = percent chance).
//   No Luck 50% | Rs1 22% | Rs2 15% | Rs3 8% | Rs4 4% | Mega Jackpot Rs7 1%
const SPIN_SEGMENTS: { id: string; value: number; weight: number; jackpot?: boolean }[] = [
  { id: 'nl1', value: 0, weight: 17 },
  { id: 'r1', value: 1, weight: 22 },
  { id: 'nl2', value: 0, weight: 17 },
  { id: 'r2', value: 2, weight: 15 },
  { id: 'nl3', value: 0, weight: 16 },
  { id: 'r3', value: 3, weight: 8 },
  { id: 'r4', value: 4, weight: 4 },
  { id: 'mega', value: 7, weight: 1, jackpot: true },
];

async function spin(uid: string) {
  const db = getDatabase();
  const total = SPIN_SEGMENTS.reduce((a, x) => a + x.weight, 0);
  let t = randomInt(0, total); // cryptographically secure draw, made on the server
  let seg = SPIN_SEGMENTS[0];
  for (const x of SPIN_SEGMENTS) {
    if (t < x.weight) {
      seg = x;
      break;
    }
    t -= x.weight;
  }
  const key = `spin-${Date.now()}-${randomInt(100000, 999999)}`;
  let failure = '';
  const res = await db.ref(`users/${uid}`).transaction((node: any) => {
    failure = '';
    if (node === null || typeof node !== 'object') {
      failure = 'Your wallet is not ready yet. Please try again in a moment.';
      return node;
    }
    if (num(node.spinTickets) < 1) {
      failure = 'No spin tickets available.';
      return; // abort
    }
    node.spinTickets = num(node.spinTickets) - 1;
    if (seg.value > 0) node.bonusBalance = r2(num(node.bonusBalance) + seg.value);
    node.ledger = { ...(node.ledger || {}), [key]: { bonus: seg.value, deposit: 0, winnings: 0, kind: 'reward', at: Date.now() } };
    return node;
  });
  if (!res.committed) return { status: 200, body: { ok: false, message: failure || 'Spin could not be completed. Please try again.' } };
  if (seg.value > 0) {
    const id = key.toUpperCase();
    const title = seg.jackpot ? `MEGA JACKPOT! Spin to Win: Won \u20b9${seg.value} (Bonus)` : `Spin to Win: Won \u20b9${seg.value} (Bonus)`;
    await logTx(uid, id, title, seg.value, 'spin_win', true).catch(() => {});
    await logBonus(uid, `BN-${id}`, 'spin', seg.jackpot ? 'Spin to Win MEGA JACKPOT' : 'Spin to Win prize', seg.value).catch(() => {});
  }
  return { status: 200, body: { ok: true, id: seg.id, value: seg.value } };
}

/* ------------------------------ empty matches -> next day ------------------------------ */
const DAY_MS = 24 * 3600 * 1000;
const ROLL_GRACE_MS = 15 * 60 * 1000; // 15 minutes after the start time
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Same text the app creates ("8 Nov, 12:00 pm"), in Indian time. */
function scheduleText(ms: number): string {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(new Date(ms));
  const g = (k: string) => p.find((x) => x.type === k)?.value || '';
  return `${g('day')} ${MON[Number(g('month')) - 1] || ''}, ${g('hour').padStart(2, '0')}:${g('minute')} ${g('dayPeriod').toLowerCase()}`;
}

/**
 * A match that is still 'upcoming', has 0 joined players (no participant record at all) and whose start time + 15 min
 * has passed is moved to the same time on the next day (repeats every day until someone joins).
 * If even ONE player has joined (or the match is live / finished / cancelled) nothing is touched.
 */
async function rollEmptyMatches() {
  const db = getDatabase();
  const now = Date.now();
  // at most one sweep per minute, whoever asks
  const gate = await db.ref('system/matchRollAt').transaction((c: any) => (now - num(c) < 60_000 ? undefined : now));
  if (!gate.committed) return { status: 200, body: { ok: true, moved: 0, skipped: true } };

  const all = (await db.ref('matches').get()).val() || {};
  let moved = 0;
  for (const [id, m] of Object.entries<any>(all)) {
    if (!m || m.status !== 'upcoming') continue;
    const startAt = num(m.startAt);
    if (!(startAt > 0) || num(m.filledSlots) > 0) continue;
    if (now < startAt + ROLL_GRACE_MS) continue;
    // someone may be in the middle of joining: any participant record means "do not move"
    const parts = (await db.ref(`matchParticipants/${id}`).get()).val() || {};
    if (Object.values<any>(parts).some((p) => p && p.status !== 'refunded')) continue;
    let next = startAt;
    while (next + ROLL_GRACE_MS <= now) next += DAY_MS;
    const r = await db.ref(`matches/${id}`).transaction((cur: any) => {
      if (!cur || cur.status !== 'upcoming' || num(cur.filledSlots) > 0 || num(cur.startAt) !== startAt) return; // changed meanwhile -> abort
      cur.startAt = next;
      cur.scheduleTime = scheduleText(next);
      cur.rolledCount = num(cur.rolledCount) + 1;
      return cur;
    });
    if (r.committed) {
      moved++;
      await db.ref(`matchSlots/${id}`).remove().catch(() => {}); // new day = all seats free again
    }
  }
  return { status: 200, body: { ok: true, moved } };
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
    const body = readBody(req);
    const r =
      action === 'signup' ? await signup(uid)
      : action === 'redeem' ? await redeem(uid, body.code)
      : action === 'spin' ? await spin(uid)
      : action === 'roll-matches' ? await rollEmptyMatches()
      : action === 'promo-check' ? await promoCheck(uid, body)
      : action === 'promo-reserve' ? await promoReserveWithdrawal(uid, body)
      : action === 'promo-release' ? await promoReleaseWithdrawal(uid, body)
      : { status: 404, body: { ok: false, error: 'Not found' } };
    return json(res, r.status, r.body);
  } catch (e: any) {
    console.error('[bonus]', action, e);
    return json(res, 500, { ok: false, error: 'Could not process this right now.', message: 'Could not process this right now. Please try again.' });
  }
}
