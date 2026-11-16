/**
 * ZapUPI payment gateway – Vercel serverless function.
 *
 *   POST /api/zapupi/create-order   (player is logged in)   → creates a gateway order, returns the payment page URL
 *   POST /api/zapupi/verify         (player is logged in)   → asks ZapUPI if the order was paid, credits the wallet once
 *   POST /api/zapupi/webhook        (ZapUPI → us)           → same check, the body is never trusted
 *   GET  /api/zapupi/health                                  → quick self-test (open it in the browser)
 *
 * Secrets live ONLY in Vercel → Project → Settings → Environment Variables (never in the browser / never in git):
 *   ZAPUPI_KEY                 your ZapUPI key
 *   FIREBASE_SERVICE_ACCOUNT   Firebase service-account JSON (one line) or its base64
 *   FIREBASE_DATABASE_URL      (optional) defaults to the project in src/config/firebase.ts
 *   APP_URL                    (optional) e.g. https://yoursite.vercel.app – defaults to the request host
 *
 * This file is intentionally self-contained (no relative imports) so Vercel can bundle it without any
 * module-resolution surprises. The same logic lives in server/zapupi.ts for the AI Studio preview server.
 */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';

const ZAP_BASE = 'https://pay.zapupi.com/api';
const MIN_DEPOSIT = 10;
const MAX_DEPOSIT = 50000;
const ORDER_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const DEFAULT_DB_URL = 'https://sahenshaesports05-b3e70-default-rtdb.asia-southeast1.firebasedatabase.app';

const r2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const amountText = (amt: number) => (Number.isInteger(amt) ? String(amt) : amt.toFixed(2));
const isValidOrderId = (id: unknown): id is string => typeof id === 'string' && ORDER_ID_RE.test(id);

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


const formatIST = (ms: number): string => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return `${get('day')} ${get('month')}, ${get('hour')}:${get('minute')} ${get('dayPeriod').toLowerCase()}`;
};

/* ------------------------------ setup (once per warm instance) ------------------------------ */
let setupError = '';
let ready = false;
function setup() {
  if (ready || setupError) return;
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) {
    setupError = 'FIREBASE_SERVICE_ACCOUNT is not set in Vercel environment variables.';
    return;
  }
  if (!(process.env.ZAPUPI_KEY || '').trim()) {
    setupError = 'ZAPUPI_KEY is not set in Vercel environment variables.';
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

/* ---------------------------------- helpers ---------------------------------- */
const json = (res: any, status: number, body: object) => {
  res.status(status).setHeader('Cache-Control', 'no-store').json(body);
};

function readBody(req: any): any {
  const b = req.body;
  if (b && typeof b === 'object') return b;
  if (typeof b === 'string') {
    try {
      return JSON.parse(b);
    } catch {
      try {
        return Object.fromEntries(new URLSearchParams(b));
      } catch {
        return {};
      }
    }
  }
  return {};
}

const appUrlFor = (req: any): string => {
  const fromEnv = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(fromEnv)) return fromEnv;
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0];
  return `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
};

async function callZap(endpoint: string, body: Record<string, unknown>) {
  const res = await fetch(`${ZAP_BASE}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let j: any = null;
  try {
    j = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { json: j, text };
}

/** Only a REAL, signature-checked Firebase login is accepted (no unsigned tokens). */
async function requireUid(req: any): Promise<string | null> {
  const m = /^Bearer (.+)$/.exec(String(req.headers.authorization || ''));
  if (!m) return null;
  try {
    const decoded = await getAuth().verifyIdToken(m[1]);
    return decoded.uid;
  } catch {
    return null;
  }
}

/* ------------------------------- create order ------------------------------- */
async function createOrder(uid: string, amountRaw: unknown, appUrl: string, promoRaw?: unknown) {
  const db = getDatabase();
  const amt = r2(Number(amountRaw));
  if (!Number.isFinite(amt) || amt < MIN_DEPOSIT || amt > MAX_DEPOSIT) {
    return { status: 400, body: { ok: false, error: `Deposit amount must be between ${MIN_DEPOSIT} Coins and ${MAX_DEPOSIT.toLocaleString('en-IN')} Coins.` } };
  }
  if ((await db.ref(`bans/${uid}`).get()).exists()) {
    return { status: 403, body: { ok: false, error: 'Your account is restricted. Contact support.' } };
  }
  // rate limit that works across serverless instances: max 6 new orders / 10 minutes / player
  const recent = (await db.ref(`gatewayOrders/${uid}`).orderByChild('createdAt').limitToLast(6).get()).val() || {};
  const t0 = Date.now();
  if (Object.values<any>(recent).filter((o) => t0 - num(o?.createdAt) < 10 * 60 * 1000).length >= 6) {
    return { status: 429, body: { ok: false, error: 'Too many attempts. Please wait a few minutes.' } };
  }

  // optional promo code: the player pays less (discount) or gets more (extra) – decided HERE on the server only
  let pay = amt;
  let credit = amt;
  let promo: { code: string; benefit: number; mode: string } | null = null;
  const promoText = String(promoRaw || '').trim();
  if (promoText) {
    const ev = await promoEvaluate(db, uid, promoText, 'deposit', amt);
    if (!ev.ok) return { status: 400, body: { ok: false, error: ev.message } };
    if (!(await promoReserve(db, uid, ev.code, ev.rec))) return { status: 400, body: { ok: false, error: 'This promo code has reached its limit.' } };
    const q: any = ev.quote;
    pay = q.pay;
    credit = q.credit;
    promo = { code: ev.code, benefit: q.benefit, mode: q.mode };
  }

  // VIP extra bonus on every deposit (percent set by the admin in Settings → VIP pass; added to the Deposit wallet)
  let vipBonus = 0;
  try {
    const prof = (await db.ref(`users/${uid}/profile`).get()).val() || {};
    const vipOn = prof.isVip === true && (!num(prof.vipUntil) || num(prof.vipUntil) > Date.now());
    if (vipOn) {
      const vc = (await db.ref('config/vip').get()).val() || {};
      const pct = Math.max(0, Math.min(100, vc.depositBonusPct !== undefined ? num(vc.depositBonusPct) : 5));
      vipBonus = r2((amt * pct) / 100);
      credit = r2(credit + vipBonus);
    }
  } catch {
    vipBonus = 0;
  }

  const createdAt = t0;
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0');
  const orderId = `ZP${createdAt.toString(36).toUpperCase()}${rand}`;
  const order: Record<string, unknown> = { id: orderId, uid, amount: amt, status: 'created', createdAt };
  if (promo) Object.assign(order, { promoCode: promo.code, promoMode: promo.mode, promoBenefit: promo.benefit, payAmount: pay });
  if (promo || vipBonus > 0) Object.assign(order, { creditAmount: credit, ...(vipBonus > 0 ? { vipBonus } : {}) });
  await db.ref().update({ [`gatewayOrders/${uid}/${orderId}`]: order, [`gatewayOrderIndex/${orderId}`]: uid });

  const base = appUrl.replace(/\/+$/, '');
  let resp;
  try {
    resp = await callZap('/create-order', {
      zap_key: (process.env.ZAPUPI_KEY || '').trim(),
      order_id: orderId,
      amount: amountText(pay),
      remark: `Wallet Deposit | ${uid}`,
      webhook_url: `${base}/api/zapupi/webhook`,
      success_url: `${base}/`,
      failed_url: `${base}/`,
      timeout_url: `${base}/`,
    });
  } catch {
    await db.ref(`gatewayOrders/${uid}/${orderId}`).update({ status: 'failed', note: 'Gateway unreachable' });
    if (promo) await promoRelease(db, uid, promo.code);
    return { status: 502, body: { ok: false, error: 'Payment gateway is not reachable right now. Please try again.' } };
  }
  const j = resp.json;
  if (j && j.status === 'success' && typeof j.payment_url === 'string' && j.payment_url.startsWith('https://')) {
    await db.ref(`gatewayOrders/${uid}/${orderId}`).update({ status: 'pending', paymentUrl: j.payment_url });
    return { status: 200, body: { ok: true, orderId, paymentUrl: j.payment_url, payAmount: pay, creditAmount: credit } };
  }
  const reason = String(j?.message || 'Could not create the payment order.');
  await db.ref(`gatewayOrders/${uid}/${orderId}`).update({ status: 'failed', note: reason.slice(0, 200) });
  if (promo) await promoRelease(db, uid, promo.code);
  return { status: 502, body: { ok: false, error: reason } };
}

/* ------------------------------ confirm / credit ------------------------------ */
async function creditDeposit(uid: string, amt: number, key: string): Promise<{ ok: boolean; already: boolean; error?: string }> {
  const db = getDatabase();
  let already = false;
  let missing = false;
  const res = await db.ref(`users/${uid}`).transaction((node: any) => {
    already = false;
    missing = false;
    if (node === null || typeof node !== 'object') {
      missing = true;
      return node;
    }
    if (node.ledger && node.ledger[key]) {
      already = true;
      return; // abort – this payment was already credited
    }
    node.depositBalance = r2(num(node.depositBalance) + amt);
    node.ledger = { ...(node.ledger || {}), [key]: { bonus: 0, deposit: amt, winnings: 0, kind: 'credit', at: Date.now() } };
    return node;
  });
  if (already) return { ok: true, already: true };
  if (!res.committed || missing) return { ok: false, already: false, error: 'Player wallet not found.' };
  return { ok: true, already: false };
}

async function confirmOrder(orderId: string, expectedUid?: string) {
  const db = getDatabase();
  if (!isValidOrderId(orderId)) return { state: 'unknown', message: 'Invalid order.' };
  const uid = (await db.ref(`gatewayOrderIndex/${orderId}`).get()).val();
  if (!uid || typeof uid !== 'string') return { state: 'unknown', message: 'Order not found.' };
  if (expectedUid && uid !== expectedUid) return { state: 'unknown', message: 'Order not found.' };

  const orderRef = db.ref(`gatewayOrders/${uid}/${orderId}`);
  const order = (await orderRef.get()).val();
  if (!order) return { state: 'unknown', message: 'Order not found.' };
  const ourAmount = r2(num(order.payAmount ?? order.amount)); // what the player has to PAY
  const creditAmount = r2(num(order.creditAmount ?? order.amount)); // what lands in the Deposit wallet
  if (order.status === 'success') {
    return { state: 'success', message: `${creditAmount} Coins was added to your Deposit wallet.`, amount: creditAmount, utr: order.utr };
  }

  let resp;
  try {
    resp = await callZap('/order-status', { zap_key: (process.env.ZAPUPI_KEY || '').trim(), order_id: orderId });
  } catch {
    return { state: 'pending', message: 'Could not reach the payment gateway. Please check again in a minute.' };
  }
  const j = resp.json;
  if (!j || typeof j !== 'object') return { state: 'pending', message: 'Payment status is not available yet. Please check again shortly.' };
  const data: any = j.data && typeof j.data === 'object' ? j.data : j.utr || j.txn_id ? j : null;
  if (!data) return { state: 'pending', message: String(j.message || 'Payment not found yet. If you paid, it will be added automatically.') };
  if (data.order_id && String(data.order_id) !== orderId) return { state: 'error', message: 'Gateway returned a different order. Not credited.' };

  const pay = String(data.status || '').trim().toLowerCase();
  if (pay === 'failed' || pay === 'fail' || pay === 'timeout' || pay === 'expired') {
    if (order.status !== 'failed') {
      await orderRef.update({ status: 'failed', note: `Gateway status: ${pay}` });
      if (order.promoCode) await promoRelease(db, uid, String(order.promoCode)); // failed payment → promo use comes back
    }
    return { state: 'failed', message: 'Payment failed or expired. No money was deducted from your wallet.' };
  }
  if (pay !== 'success') return { state: 'pending', message: 'Payment is still pending. It will be added automatically once confirmed.' };

  const gAmount = data.amount !== undefined ? r2(num(data.amount)) : undefined;
  const gPay = data.pay_amount !== undefined ? r2(num(data.pay_amount)) : undefined;
  const okAmount =
    (gAmount === undefined && gPay === undefined) ||
    (gAmount !== undefined && Math.abs(gAmount - ourAmount) <= 0.01) ||
    (gPay !== undefined && Math.abs(gPay - ourAmount) <= 0.01);
  if (!okAmount) {
    const note = `Amount mismatch: asked ${ourAmount} Coins, gateway ${gAmount ?? '-'} Coins / ${gPay ?? '-'} Coins`;
    await orderRef.update({ status: 'mismatch', note });
    return { state: 'mismatch', message: `Payment amount did not match the order. Contact support with your order ID: ${orderId}` };
  }

  const credit = await creditDeposit(uid, creditAmount, `dep-${orderId}`);
  if (!credit.ok) throw new Error(credit.error || 'Credit failed');

  const utr = String(data.utr || '').trim().toUpperCase();
  const txnId = String(data.txn_id || '');
  const t = Date.now();
  const profile = (await db.ref(`users/${uid}/profile`).get()).val() || {};
  const updates: Record<string, unknown> = {
    [`gatewayOrders/${uid}/${orderId}/status`]: 'success',
    [`gatewayOrders/${uid}/${orderId}/utr`]: utr || null,
    [`gatewayOrders/${uid}/${orderId}/txnId`]: txnId || null,
    [`gatewayOrders/${uid}/${orderId}/paidAt`]: order.paidAt || t,
    [`depositRequests/${uid}/${orderId}`]: {
      id: orderId, uid, name: profile.name || 'Player', email: profile.email || '', amount: creditAmount, utr: utr || orderId,
      method: 'ZapUPI', promoCode: order.promoCode || null, paidAmount: ourAmount, status: 'approved', createdAt: order.createdAt || t, resolvedAt: t,
    },
    [`userTx/${uid}/DEP-${orderId}`]: {
      id: `DEP-${orderId}`, type: 'deposit', title: `Deposit via UPI${utr ? ` (UTR ${utr})` : ''}${order.promoCode ? ` • Promo ${order.promoCode}` : ''}`, amount: creditAmount, isCredit: true,
      status: 'SUCCESS', referenceId: utr || orderId, createdAt: t, timestamp: formatIST(t),
    },
  };
  if (utr && /^[A-Z0-9]{6,40}$/.test(utr)) {
    const taken = (await db.ref(`utrIndex/${utr}`).get()).exists();
    if (!taken) updates[`utrIndex/${utr}`] = uid;
  }
  if (!credit.already) {
    updates[`userNotifs/${uid}/ZAP-${orderId}`] = {
      id: `ZAP-${orderId}`, title: 'Deposit Added ✅', message: `${creditAmount} Coins has been added to your Deposit wallet.${num(order.vipBonus) > 0 ? ` (includes 👑 VIP bonus ${num(order.vipBonus)} Coins)` : ''}${order.promoCode ? ` (Promo ${order.promoCode} applied – you paid ${ourAmount} Coins)` : ''}`, type: 'reward', createdAt: t, time: formatIST(t),
    };
  }
  await db.ref().update(updates).catch((e: any) => console.warn('[zapupi] records update warning:', e?.message));
  return { state: 'success', message: `${creditAmount} Coins added to your Deposit wallet.`, amount: creditAmount, utr };
}

/* ---------------------------------- handler ---------------------------------- */
export default async function handler(req: any, res: any) {
  const action = String(req.query?.action || '');
  setup();

  if (action === 'health') {
    return json(res, 200, { ok: true, ready, problem: ready ? undefined : setupError, zapKeySet: !!(process.env.ZAPUPI_KEY || '').trim() });
  }
  if (!ready) return json(res, 503, { ok: false, error: `Payments are not configured. ${setupError}` });

  try {
    if (action === 'webhook') {
      // ZapUPI cannot login – the body is only a "go check" signal, we re-ask ZapUPI ourselves.
      if (req.method !== 'POST') return json(res, 405, { status: 'error' });
      const orderId = readBody(req).order_id;
      if (isValidOrderId(orderId)) await confirmOrder(orderId);
      return json(res, 200, { status: 'ok' });
    }

    if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST.' });
    const uid = await requireUid(req);
    if (!uid) return json(res, 401, { ok: false, error: 'Session expired. Please login again.' });
    const body = readBody(req);

    if (action === 'create-order') {
      const r = await createOrder(uid, body.amount, appUrlFor(req), body.promoCode);
      return json(res, r.status, r.body);
    }
    if (action === 'verify') {
      if (!isValidOrderId(body.orderId)) return json(res, 400, { ok: false, error: 'Invalid order.' });
      const r: any = await confirmOrder(body.orderId, uid); // a player may only check HIS OWN orders
      if (r.state === 'unknown' && r.message === 'Order not found.') return json(res, 404, { ok: false, error: 'Order not found.' });
      return json(res, 200, { ok: true, ...r });
    }
    return json(res, 404, { ok: false, error: 'Not found' });
  } catch (e: any) {
    console.error('[zapupi]', action, e);
    if (action === 'webhook') return json(res, 500, { status: 'error' }); // ask ZapUPI to retry
    return json(res, 500, { ok: false, error: action === 'create-order' ? 'Could not start the payment. Please try again.' : 'Could not check the payment right now. Please try again.' });
  }
}
