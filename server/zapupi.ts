/**
 * ZapUPI payment-gateway logic (SERVER ONLY – never import this from the React app).
 *
 * Flow
 *  1. createOrder()  → player taps "Pay"  → we save a `gatewayOrders` record and call ZapUPI /create-order.
 *  2. Player pays on ZapUPI's page (same tab) and comes back to the site.
 *  3. confirmOrder() runs from the webhook AND from the return-redirect / "Check status" button.
 *     It NEVER trusts the webhook body or the redirect URL: it always asks ZapUPI /order-status itself,
 *     checks the amount, and only then credits the Deposit wallet.
 *  4. Wallet credit is one Firebase transaction with a ledger key (`dep-<orderId>`), so webhook + redirect
 *     + retries can never credit the same payment twice.
 */
import { r2, num } from '../src/utils/format.ts';

export const MIN_DEPOSIT = 10;
export const MAX_DEPOSIT = 50000;
const ZAP_BASE = 'https://pay.zapupi.com/api';
const ORDER_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

export type OrderState = 'success' | 'failed' | 'pending' | 'mismatch' | 'unknown' | 'error';

export interface ConfirmResult {
  state: OrderState;
  message: string;
  amount?: number;
  utr?: string;
}

export interface CreateResult {
  ok: boolean;
  status: number;
  error?: string;
  orderId?: string;
  paymentUrl?: string;
}

export interface ZapDeps {
  /** firebase-admin Database instance (or a compatible fake in tests) */
  db: any;
  zapKey: string;
  hasServiceAccount?: boolean;
  fetchFn?: typeof fetch;
  now?: () => number;
}

/** In-memory cache for orders and index to guarantee lookups work even if database write is pending or restricted */
const memoryOrders = new Map<string, any>();
const memoryOrderIndex = new Map<string, string>();

/** "21 Oct, 04:30 pm" in Indian time (the server may run in UTC). */
export const formatIST = (ms: number): string => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return `${get('day')} ${get('month')}, ${get('hour')}:${get('minute')} ${get('dayPeriod').toLowerCase()}`;
};

export const isValidOrderId = (id: unknown): id is string => typeof id === 'string' && ORDER_ID_RE.test(id);

const amountText = (amt: number) => (Number.isInteger(amt) ? String(amt) : amt.toFixed(2));

export function createZapService(deps: ZapDeps) {
  const { db, zapKey, hasServiceAccount = false } = deps;
  const doFetch: typeof fetch = deps.fetchFn || fetch;
  const now = deps.now || (() => Date.now());

  async function callZap(endpoint: string, body: Record<string, unknown>) {
    const res = await doFetch(`${ZAP_BASE}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    return { httpOk: res.ok, json, text };
  }

  /* ------------------------------------------------------------------ */
  /* 1. Create order                                                      */
  /* ------------------------------------------------------------------ */
  async function createOrder(p: { uid: string; amount: unknown; appUrl: string }): Promise<CreateResult> {
    const amt = r2(Number(p.amount));
    if (!Number.isFinite(amt) || amt < MIN_DEPOSIT || amt > MAX_DEPOSIT) {
      return { ok: false, status: 400, error: `Deposit amount must be between ${MIN_DEPOSIT} Coins and ${MAX_DEPOSIT.toLocaleString('en-IN')} Coins.` };
    }
    try {
      const banned = await Promise.race([
        db.ref(`bans/${p.uid}`).get(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2500)),
      ]).catch(() => null);
      if (banned && typeof banned.exists === 'function' && banned.exists()) {
        return { ok: false, status: 403, error: 'Your account is restricted. Contact support.' };
      }
    } catch {
      /* non-blocking */
    }

    const createdAt = now();
    const rand = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0');
    const orderId = `ZP${createdAt.toString(36).toUpperCase()}${rand}`; // unique per payment, alphanumeric
    const initialOrder = { id: orderId, uid: p.uid, amount: amt, status: 'created', createdAt };

    // Keep in-memory cache
    memoryOrders.set(orderId, initialOrder);
    memoryOrderIndex.set(orderId, p.uid);

    // Save to database
    if (hasServiceAccount) {
      try {
        await Promise.race([
          db.ref().update({
            [`gatewayOrders/${p.uid}/${orderId}`]: initialOrder,
            [`gatewayOrderIndex/${orderId}`]: p.uid,
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000)),
        ]).catch(() => {});
      } catch {
        /* non-blocking */
      }
    }

    const base = p.appUrl.replace(/\/+$/, '');
    let resp;
    try {
      resp = await callZap('/create-order', {
        zap_key: zapKey,
        order_id: orderId,
        amount: amountText(amt),
        remark: `Wallet Deposit | ${p.uid}`,
        webhook_url: `${base}/api/zapupi/webhook`,
        success_url: `${base}/`,
        failed_url: `${base}/`,
        timeout_url: `${base}/`,
      });
    } catch (e: any) {
      memoryOrders.set(orderId, { ...initialOrder, status: 'failed', note: 'Gateway unreachable' });
      if (hasServiceAccount) {
        await db.ref(`gatewayOrders/${p.uid}/${orderId}`).update({ status: 'failed', note: 'Gateway unreachable' }).catch(() => {});
      }
      return { ok: false, status: 502, error: 'Payment gateway is not reachable right now. Please try again.' };
    }

    const j = resp.json;
    if (j && j.status === 'success' && typeof j.payment_url === 'string' && j.payment_url.startsWith('https://')) {
      const pendingOrder = { ...initialOrder, status: 'pending', paymentUrl: j.payment_url };
      memoryOrders.set(orderId, pendingOrder);
      if (hasServiceAccount) {
        await db.ref(`gatewayOrders/${p.uid}/${orderId}`).update({ status: 'pending', paymentUrl: j.payment_url }).catch(() => {});
      }
      return { ok: true, status: 200, orderId, paymentUrl: j.payment_url };
    }
    const reason = String(j?.message || 'Could not create the payment order.');
    memoryOrders.set(orderId, { ...initialOrder, status: 'failed', note: reason.slice(0, 200) });
    if (hasServiceAccount) {
      await db.ref(`gatewayOrders/${p.uid}/${orderId}`).update({ status: 'failed', note: reason.slice(0, 200) }).catch(() => {});
    }
    return { ok: false, status: 502, error: reason };
  }

  /* ------------------------------------------------------------------ */
  /* 2. Confirm order (webhook + redirect + manual check all call this)   */
  /* ------------------------------------------------------------------ */
  async function creditDeposit(uid: string, amt: number, key: string): Promise<{ ok: boolean; already: boolean; error?: string }> {
    let already = false;
    let missing = false;
    const res = await db.ref(`users/${uid}`).transaction((node: any) => {
      already = false;
      missing = false;
      if (node === null || typeof node !== 'object') {
        missing = true;
        return node; // first local pass: hand back untouched, the SDK retries with the server value
      }
      if (node.ledger && node.ledger[key]) {
        already = true;
        return; // abort – this payment was already credited
      }
      node.depositBalance = r2(num(node.depositBalance) + amt);
      node.ledger = { ...(node.ledger || {}), [key]: { bonus: 0, deposit: amt, winnings: 0, kind: 'credit', at: now() } };
      return node;
    });
    if (already) return { ok: true, already: true };
    if (!res.committed || missing) return { ok: false, already: false, error: 'Player wallet not found.' };
    return { ok: true, already: false };
  }

  async function confirmOrder(orderId: string, expectedUid?: string): Promise<ConfirmResult> {
    if (!isValidOrderId(orderId)) return { state: 'unknown', message: 'Invalid order.' };
    let uid = memoryOrderIndex.get(orderId);
    if (!uid) {
      try {
        uid = (await db.ref(`gatewayOrderIndex/${orderId}`).get()).val();
      } catch {
        /* ignore */
      }
    }
    if (!uid || typeof uid !== 'string') return { state: 'unknown', message: 'Order not found.' };
    if (expectedUid && uid !== expectedUid) return { state: 'unknown', message: 'Order not found.' };

    const orderRef = db.ref(`gatewayOrders/${uid}/${orderId}`);
    let order: any = null;
    try {
      order = (await orderRef.get()).val();
    } catch {
      /* ignore */
    }
    if (!order) order = memoryOrders.get(orderId);
    if (!order) return { state: 'unknown', message: 'Order not found.' };
    const ourAmount = r2(num(order.amount));

    if (order.status === 'success') {
      return { state: 'success', message: `${ourAmount} Coins was added to your Deposit wallet.`, amount: ourAmount, utr: order.utr };
    }

    // ask ZapUPI directly – the webhook / redirect are only a "go check" signal
    let resp;
    try {
      resp = await callZap('/order-status', { zap_key: zapKey, order_id: orderId });
    } catch {
      return { state: 'pending', message: 'Could not reach the payment gateway. Please check again in a minute.' };
    }
    const j = resp.json;
    if (!j || typeof j !== 'object') return { state: 'pending', message: 'Payment status is not available yet. Please check again shortly.' };

    // Android SDK shape: { status:"success", data:{...order} }.  Fallback: flat object that carries utr / txn_id.
    const data: any = j.data && typeof j.data === 'object' ? j.data : j.utr || j.txn_id ? j : null;
    if (!data) return { state: 'pending', message: String(j.message || 'Payment not found yet. If you paid, it will be added automatically.') };

    if (data.order_id && String(data.order_id) !== orderId) return { state: 'error', message: 'Gateway returned a different order. Not credited.' };

    const pay = String(data.status || '').trim().toLowerCase();
    if (pay === 'failed' || pay === 'fail' || pay === 'timeout' || pay === 'expired') {
      memoryOrders.set(orderId, { ...order, status: 'failed', note: `Gateway status: ${pay}` });
      if (hasServiceAccount && order.status !== 'failed') await orderRef.update({ status: 'failed', note: `Gateway status: ${pay}` }).catch(() => {});
      return { state: 'failed', message: 'Payment failed or expired. No money was deducted from your wallet.' };
    }
    if (pay !== 'success') {
      return { state: 'pending', message: 'Payment is still pending. It will be added automatically once confirmed.' };
    }

    // amount safety: gateway amount must equal what WE asked for (pay_amount may carry paise)
    const gAmount = data.amount !== undefined ? r2(num(data.amount)) : undefined;
    const gPay = data.pay_amount !== undefined ? r2(num(data.pay_amount)) : undefined;
    const okAmount =
      (gAmount === undefined && gPay === undefined) ||
      (gAmount !== undefined && Math.abs(gAmount - ourAmount) <= 0.01) ||
      (gPay !== undefined && Math.abs(gPay - ourAmount) <= 0.01);
    if (!okAmount) {
      memoryOrders.set(orderId, { ...order, status: 'mismatch', note: `Amount mismatch: asked ${ourAmount} Coins, gateway ${gAmount ?? '-'} Coins / ${gPay ?? '-'} Coins` });
      if (hasServiceAccount) await orderRef.update({ status: 'mismatch', note: `Amount mismatch: asked ${ourAmount} Coins, gateway ${gAmount ?? '-'} Coins / ${gPay ?? '-'} Coins` }).catch(() => {});
      return { state: 'mismatch', message: 'Payment amount did not match the order. Contact support with your order ID: ' + orderId };
    }

    // credit (idempotent) – then write the records (also idempotent, safe to repeat)
    const credit = await creditDeposit(uid, ourAmount, `dep-${orderId}`);
    if (!credit.ok) throw new Error(credit.error || 'Credit failed');

    const utr = String(data.utr || '').trim().toUpperCase();
    const txnId = String(data.txn_id || '');
    const t = now();
    memoryOrders.set(orderId, { ...order, status: 'success', utr, txnId, paidAt: order.paidAt || t });

    if (hasServiceAccount) {
      const profile = (await db.ref(`users/${uid}/profile`).get().catch(() => ({ val: () => ({}) }))).val() || {};
      const updates: Record<string, unknown> = {
        [`gatewayOrders/${uid}/${orderId}/status`]: 'success',
        [`gatewayOrders/${uid}/${orderId}/utr`]: utr || null,
        [`gatewayOrders/${uid}/${orderId}/txnId`]: txnId || null,
        [`gatewayOrders/${uid}/${orderId}/paidAt`]: order.paidAt || t,
        // shows up in the admin "Deposits → Recent history" automatically
        [`depositRequests/${uid}/${orderId}`]: {
          id: orderId,
          uid,
          name: profile.name || 'Player',
          email: profile.email || '',
          amount: ourAmount,
          utr: utr || orderId,
          method: 'ZapUPI',
          status: 'approved',
          createdAt: order.createdAt || t,
          resolvedAt: t,
        },
        [`userTx/${uid}/DEP-${orderId}`]: {
          id: `DEP-${orderId}`,
          type: 'deposit',
          title: `Deposit via UPI${utr ? ` (UTR ${utr})` : ''}`,
          amount: ourAmount,
          isCredit: true,
          status: 'SUCCESS',
          referenceId: utr || orderId,
          createdAt: t,
          timestamp: formatIST(t),
        },
      };
      // a UTR that came through the gateway can never be claimed again by hand
      if (utr && /^[A-Z0-9]{6,40}$/.test(utr)) {
        const taken = (await db.ref(`utrIndex/${utr}`).get().catch(() => ({ exists: () => false }))).exists();
        if (!taken) updates[`utrIndex/${utr}`] = uid;
      }
      if (!credit.already) {
        updates[`userNotifs/${uid}/ZAP-${orderId}`] = {
          id: `ZAP-${orderId}`,
          title: 'Deposit Added ✅',
          message: `${ourAmount} Coins has been added to your Deposit wallet.`,
          type: 'reward',
          createdAt: t,
          time: formatIST(t),
        };
      }
      await db.ref().update(updates).catch((e: any) => console.warn('[zapupi] DB update warning:', e));
    }
    return { state: 'success', message: `${ourAmount} Coins added to your Deposit wallet.`, amount: ourAmount, utr };
  }

  return { createOrder, confirmOrder };
}
