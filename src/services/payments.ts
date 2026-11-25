/**
 * Deposits, withdrawals, promo codes, store orders and lucky draw.
 *
 * Because there is no payment-gateway server, money flows are "request → admin approves":
 *  - Deposit:    player pays by UPI and submits the UTR → admin verifies → deposit wallet credited.
 *  - Withdrawal: winnings are locked immediately → admin pays → marks Paid (or Rejects = auto refund).
 */
import { ref, get, set, update, remove, runTransaction } from 'firebase/database';
import { db } from '../config/firebase';
import {
  debitWallet,
  debitWinnings,
  creditAlloc,
  creditWallet,
  readLedgerAlloc,
  applyReward,
  logTx,
  allocTotal,
  friendlyError,
  OpResult,
} from './wallet';
import { notifyUser } from './notify';
import { logAudit } from './audit';
import { calculateWithdrawalFee, validateWithdrawal, dailyWithdrawLimitFor, startOfToday, WITHDRAW_LIMIT_VIP } from '../utils/rewards';
import { redeemCodeOnServer, reservePromoForWithdrawal, releasePromoForWithdrawal } from './bonus';
import { r2, num, makeId, toList, safeExternalUrl, formatTs } from '../utils/format';
import type {
  DepositRequest,
  WithdrawalRequest,
  ProductItem,
  ProductOrder,
  LuckyDrawItem,
  PromoCode,
  WalletAlloc,
} from '../types';

interface Who {
  uid: string;
  name: string;
  email: string;
}

/* ------------------------------------------------------------------ */
/* Deposits                                                             */
/* ------------------------------------------------------------------ */

export async function submitDepositRequest(who: Who, amount: number, utr: string, method: string): Promise<OpResult<{ id: string }>> {
  const amt = r2(amount);
  const ref12 = utr.trim().toUpperCase();
  if (!(amt >= 10) || amt > 50000) return { ok: false, error: 'Deposit amount must be between 10 Coins and 50,000. Coins' };
  if (!/^[A-Z0-9]{8,30}$/.test(ref12)) return { ok: false, error: 'Enter the correct UTR / UPI transaction ID (8-30 letters or digits).' };
  const id = makeId('DEP');
  try {
    // the UTR index makes sure one payment reference can never be submitted twice
    await set(ref(db, `utrIndex/${ref12}`), who.uid).catch(() => {
      throw new Error('This UTR was already submitted. Each payment can be claimed only once.');
    });
    const req: DepositRequest = {
      id,
      uid: who.uid,
      name: who.name,
      email: who.email,
      amount: amt,
      utr: ref12,
      method,
      status: 'pending',
      createdAt: Date.now(),
    };
    await set(ref(db, `depositRequests/${who.uid}/${id}`), req);
    return { ok: true, id };
  } catch (e: any) {
    return { ok: false, error: e?.message?.startsWith('This UTR') ? e.message : friendlyError(e) };
  }
}

export async function adminApproveDeposit(req: DepositRequest, amount?: number): Promise<OpResult> {
  if (req.status !== 'pending') return { ok: false, error: 'Request already processed.' };
  const amt = r2(amount ?? req.amount);
  if (!(amt > 0)) return { ok: false, error: 'Invalid amount.' };
  const credit = await creditWallet(req.uid, 'deposit', amt, `dep-${req.id}`);
  if (!credit.ok) return credit;
  try {
    await update(ref(db, `depositRequests/${req.uid}/${req.id}`), { status: 'approved', resolvedAt: Date.now(), amount: amt });
    await logTx(req.uid, {
      id: `DEP-${req.id}`,
      type: 'deposit',
      title: `Deposit via UPI (UTR ${req.utr})`,
      amount: amt,
      isCredit: true,
      referenceId: req.utr,
    });
    void logAudit('deposit.approve', `${req.name} ${amt} Coins (UTR ${req.utr})`);
    await notifyUser(req.uid, 'Deposit Added ✅', `${amt} Coins has been added to your Deposit wallet.`, 'reward', `DEP-${req.id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminRejectDeposit(req: DepositRequest, note: string): Promise<OpResult> {
  if (req.status !== 'pending') return { ok: false, error: 'Request already processed.' };
  try {
    await update(ref(db, `depositRequests/${req.uid}/${req.id}`), { status: 'rejected', resolvedAt: Date.now(), adminNote: note || 'Payment not received' });
    void logAudit('deposit.reject', `${req.name} ${req.amount} Coins (UTR ${req.utr}) – ${note || 'no note'}`);
    await notifyUser(req.uid, 'Deposit Rejected ❌', `${req.amount} Coins (UTR ${req.utr}): ${note || 'payment not received'}. Contact support if you paid.`, 'system', `DEPX-${req.id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/* ------------------------------------------------------------------ */
/* Withdrawals                                                          */
/* ------------------------------------------------------------------ */

export async function submitWithdrawal(
  who: Who,
  amount: number,
  method: 'upi' | 'bank' | 'redeem',
  address: string,
  isInstant: boolean,
  winningsBalance: number,
  isVip = false,
  ifsc = '',
  promoCode = '',
  taxPercent?: number,
  vipTaxDiscountPct = 100,
  contact: { whatsapp?: string; telegram?: string } = {}
): Promise<OpResult<{ id: string; message: string }>> {
  const v = validateWithdrawal(amount, winningsBalance, method, address, isVip, ifsc, contact);
  if (!v.valid) return { ok: false, error: v.error || 'Invalid withdrawal request.' };
  // daily limit: normal players 1 withdrawal per day, VIP players 3 (rejected requests do not count)
  try {
    const snap = await get(ref(db, `withdrawals/${who.uid}`));
    const since = startOfToday();
    const todayCount = Object.values((snap.val() || {}) as Record<string, any>).filter(
      (w: any) => w && w.status !== 'rejected' && Number(w.createdAt) >= since
    ).length;
    const limit = dailyWithdrawLimitFor(isVip);
    if (todayCount >= limit) {
      return {
        ok: false,
        error: isVip
          ? `Daily limit reached: VIP players can withdraw ${limit} times per day. Try again tomorrow.`
          : `Daily limit reached: you can withdraw ${limit} time per day. Buy VIP to withdraw ${WITHDRAW_LIMIT_VIP} times per day.`,
      };
    }
  } catch {
    /* if the history cannot be read the request still goes through; the admin checks every payout */
  }
  const calc = calculateWithdrawalFee(amount, isInstant, isVip, taxPercent, vipTaxDiscountPct);
  let fee = { ...calc };
  const id = makeId('WD');
  const base = ref(db, `withdrawals/${who.uid}/${id}`);
  // optional promo code: the SERVER decides the discount / extra and uses one promo use up for this request
  let promo: { code: string; mode: 'discount' | 'extra'; benefit: number } | null = null;
  const promoText = promoCode.trim();
  if (promoText) {
    const q = await reservePromoForWithdrawal(promoText, r2(amount), calc.fee, id);
    if (!q.ok) return { ok: false, error: q.message || 'Could not apply the promo code.' };
    fee = { ...calc, fee: r2(q.fee ?? calc.fee), netAmount: r2(q.net ?? calc.netAmount) };
    promo = { code: q.code || promoText.toUpperCase(), mode: q.mode === 'extra' ? 'extra' : 'discount', benefit: r2(q.benefit ?? 0) };
  }
  try {
    // 1. create request in "creating" state, 2. lock winnings, 3. publish as "pending"
    const req: WithdrawalRequest & { stage?: string } = {
      id,
      uid: who.uid,
      name: who.name,
      email: who.email,
      amount: r2(amount),
      fee: fee.fee,
      netAmount: fee.netAmount,
      method,
      address: address.trim(),
      ...(method === 'bank' ? { ifsc: ifsc.trim().toUpperCase() } : {}),
      ...(method === 'redeem' ? { whatsapp: String(contact.whatsapp || '').replace(/[\s+-]/g, ''), ...(String(contact.telegram || '').trim() ? { telegram: '@' + String(contact.telegram).trim().replace(/^@/, '') } : {}) } : {}),
      isInstant,
      status: 'pending',
      createdAt: Date.now(),
      ...(promo ? { promoCode: promo.code, promoMode: promo.mode, promoBenefit: promo.benefit } : {}),
    };
    await set(base, { ...req, status: 'creating' });
    const taken = await debitWinnings(who.uid, amount, `wd-${id}`);
    if (!taken.ok) {
      await remove(base).catch(() => {});
      if (promo) await releasePromoForWithdrawal(id);
      return { ok: false, error: taken.error };
    }
    await update(base, { status: 'pending' });
    await logTx(who.uid, {
      id: `WD-${id}`,
      type: 'withdrawal',
      title: `${isInstant ? '⚡ Instant' : 'Standard'} Withdrawal to ${method === 'redeem' ? 'REDEEM CODE' : method.toUpperCase()} (${address.trim()}${method === 'bank' ? ` • ${ifsc.trim().toUpperCase()}` : ''})${fee.fee ? ` • Tax ${fee.fee} Coins` : ''}${promo ? ` • Promo ${promo.code}` : ''} – Pending`,
      amount: r2(amount),
      isCredit: false,
      status: 'PENDING',
      referenceId: id,
    });
    return {
      ok: true,
      id,
      message: isInstant
        ? fee.fee > 0
          ? `⚡ Withdrawal of ${amount} Coins requested. ${fee.netAmount} Coins will be paid within 1-2 hours (tax ${fee.fee} Coins${promo ? `, promo ${promo.code} applied` : ''}).`
          : `⚡ Withdrawal of ${amount} Coins requested. Full ${fee.netAmount} Coins will be paid within 1-2 hours (${promo ? `promo ${promo.code} applied` : 'VIP – no tax'}).`
        : `Withdrawal of ${amount} Coins requested. ${fee.netAmount} Coins will be paid in 4-6 hours (never later than 24 hours), zero tax${promo ? ` (promo ${promo.code} applied)` : ''}.`,
    };
  } catch (e) {
    // the request was never created → give the promo use back
    if (promo) await releasePromoForWithdrawal(id).catch(() => {});
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminMarkWithdrawalPaid(req: WithdrawalRequest, payoutRef: string): Promise<OpResult> {
  if (req.status !== 'pending') return { ok: false, error: 'Request already processed.' };
  const locked = await readLedgerAlloc(req.uid, `wd-${req.id}`);
  if (!locked) return { ok: false, error: 'Safety check failed: the winnings were NOT locked for this request. Do not pay.' };
  try {
    await update(ref(db, `withdrawals/${req.uid}/${req.id}`), { status: 'paid', resolvedAt: Date.now(), payoutRef: payoutRef.trim() || null });
    await update(ref(db, `userTx/${req.uid}/WD-${req.id}`), { status: 'SUCCESS', title: `Withdrawal paid to ${req.method === 'redeem' ? 'REDEEM CODE' : req.method.toUpperCase()} (${req.address})` });
    void logAudit('withdraw.paid', `${req.name} ${req.netAmount} Coins → ${req.address}`);
    await notifyUser(req.uid, 'Withdrawal Paid 💸', req.method === 'redeem' ? `Your redeem code for ${req.netAmount} Coins has been sent to ${req.address}${(req as any).whatsapp ? ' / WhatsApp ' + (req as any).whatsapp : ''}.` : `${req.netAmount} Coins sent to ${req.address}${payoutRef ? ` (Ref ${payoutRef})` : ''}.`, 'reward', `WDP-${req.id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminRejectWithdrawal(req: WithdrawalRequest, note: string): Promise<OpResult> {
  if (req.status !== 'pending') return { ok: false, error: 'Request already processed.' };
  const credit = await creditWallet(req.uid, 'winnings', req.amount, `wd-refund-${req.id}`);
  if (!credit.ok) return credit;
  try {
    await update(ref(db, `withdrawals/${req.uid}/${req.id}`), { status: 'rejected', resolvedAt: Date.now(), adminNote: note || 'Rejected by admin' });
    await update(ref(db, `userTx/${req.uid}/WD-${req.id}`), { status: 'FAILED', title: `Withdrawal rejected – refunded to Winnings` });
    await logTx(req.uid, {
      id: `WDR-${req.id}`,
      type: 'refund',
      title: `Withdrawal refund (${note || 'rejected'})`,
      amount: req.amount,
      isCredit: true,
      referenceId: req.id,
    });
    void logAudit('withdraw.reject', `${req.name} ${req.amount} Coins – ${note || 'no note'}`);
    await notifyUser(req.uid, 'Withdrawal Rejected', `${req.amount} Coins returned to your Winnings wallet. Reason: ${note || 'rejected by admin'}.`, 'system', `WDX-${req.id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/* ------------------------------------------------------------------ */
/* Promo codes                                                          */
/* ------------------------------------------------------------------ */

/** Codes are redeemed on the server (it adds the money to the Bonus wallet – or the Deposit wallet for "cash" codes – exactly once). */
export async function redeemPromoCode(_uid: string, rawCode: string): Promise<{ success: boolean; message: string }> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { success: false, message: 'Please enter a code.' };
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return { success: false, message: 'Invalid or expired code. Please verify.' };
  return redeemCodeOnServer(code);
}

/** Random, easy-to-read code (no 0/O/1/I). Codes are ALWAYS generated – never typed by hand. */
function randomCode(prefix: string, len = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint32Array(len);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
  return `${prefix}${out}`;
}

export type PromoInput = Omit<PromoCode, 'used' | 'createdAt' | 'code'> & { code?: string; used?: number };

/**
 * Creates (no code given → a fresh random code is generated) or edits (code given) a promo / gift code.
 * Returns the code that was saved.
 */
export async function adminSavePromo(p: PromoInput): Promise<OpResult<{ code: string }>> {
  const kind = p.kind === 'gift' ? 'gift' : 'promo';
  try {
    let code = (p.code || '').trim().toUpperCase();
    let existing: any = null;
    if (code) {
      if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return { ok: false, error: 'Invalid code.' };
      const snap = await get(ref(db, `promoCodes/${code}`));
      existing = snap.exists() ? snap.val() : null;
    } else {
      // brand-new code: GF = gift, PR = promo – retry if the random code already exists
      for (let i = 0; i < 5 && !code; i++) {
        const c = randomCode(kind === 'gift' ? 'GF' : 'PR');
        if (!(await get(ref(db, `promoCodes/${c}`))).exists()) code = c;
      }
      if (!code) return { ok: false, error: 'Could not generate a free code. Try again.' };
    }
    const common = {
      code,
      kind,
      maxUses: Math.max(0, Math.floor(num(p.maxUses))),
      used: existing ? num(existing.used) : 0,
      active: p.active,
      expiresAt: Math.max(0, num(p.expiresAt)),
      createdAt: existing ? existing.createdAt || Date.now() : Date.now(),
    };
    if (kind === 'gift') {
      if (!(num(p.amount) > 0)) return { ok: false, error: 'Enter a reward amount greater than 0.' };
      await set(ref(db, `promoCodes/${code}`), { ...common, type: p.type === 'cash' ? 'cash' : 'bonus', amount: r2(num(p.amount)) });
    } else {
      const percent = num(p.percent);
      if (!(percent > 0) || percent > 100) return { ok: false, error: 'Percent must be between 1 and 100.' };
      await set(ref(db, `promoCodes/${code}`), {
        ...common,
        type: 'bonus',
        amount: 0,
        percent: r2(percent),
        mode: p.mode === 'extra' ? 'extra' : 'discount',
        applyOn: p.applyOn === 'withdrawal' ? 'withdrawal' : p.applyOn === 'both' ? 'both' : 'deposit',
        maxBenefit: Math.max(0, r2(num(p.maxBenefit))),
        minAmount: Math.max(0, r2(num(p.minAmount))),
        perUserLimit: Math.max(1, Math.floor(num(p.perUserLimit)) || 1),
      });
    }
    return { ok: true, code };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminDeletePromo(code: string): Promise<OpResult> {
  try {
    await remove(ref(db, `promoCodes/${code}`));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/* ------------------------------------------------------------------ */
/* Store orders                                                         */
/* ------------------------------------------------------------------ */

export async function placeStoreOrder(
  who: Who,
  product: ProductItem,
  data: { playerUid: string; inGameName: string; whatsappNumber: string; deliveryAddress: string; notes?: string }
): Promise<OpResult<{ id: string }>> {
  if (!product.inStock) return { ok: false, error: 'This product is out of stock.' };
  const id = makeId('ORD');
  const base = ref(db, `storeOrders/${who.uid}/${id}`);
  const now = Date.now();
  try {
    const order: ProductOrder = {
      id,
      productId: product.id,
      productTitle: product.title,
      productPrice: product.price,
      userId: who.uid,
      userName: who.name,
      playerUid: data.playerUid,
      inGameName: data.inGameName,
      whatsappNumber: data.whatsappNumber,
      deliveryAddress: data.deliveryAddress,
      notes: data.notes || '',
      status: 'PROCESSING',
      createdAt: new Date(now).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
      createdAtMs: now,
    };
    await set(base, { ...order, status: 'creating' });
    const paid = await debitWallet(who.uid, product.price, `order-${id}`, { bonusPct: 0 });
    if (!paid.ok) {
      await remove(base).catch(() => {});
      return { ok: false, error: paid.error };
    }
    await update(base, { status: 'PROCESSING' });
    await logTx(who.uid, { id: `BUY-${id}`, type: 'match_fee', title: `Store Order: ${product.title}`, amount: product.price, isCredit: false, referenceId: id });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminSetOrderStatus(order: ProductOrder, status: ProductOrder['status']): Promise<OpResult> {
  if (order.status === status) return { ok: true };
  if (order.status === 'CANCELLED') return { ok: false, error: 'Cancelled orders cannot be re-opened.' };
  if (order.status === 'COMPLETED' && status === 'CANCELLED') return { ok: false, error: 'A completed order cannot be cancelled.' };
  const uid = order.userId;
  try {
    if (status === 'CANCELLED') {
      const alloc = await readLedgerAlloc(uid, `order-${order.id}`);
      if (alloc && allocTotal(alloc) > 0) {
        const r = await creditAlloc(uid, alloc, `order-refund-${order.id}`);
        if (!r.ok) return r;
      }
      await logTx(uid, { id: `ORF-${order.id}`, type: 'refund', title: `Order cancelled – refund: ${order.productTitle}`, amount: order.productPrice, isCredit: true, referenceId: order.id });
      await update(ref(db, `storeOrders/${uid}/${order.id}`), { status, refunded: true });
    } else {
      await update(ref(db, `storeOrders/${uid}/${order.id}`), { status });
    }
    await notifyUser(
      uid,
      `Order ${status === 'COMPLETED' ? 'Delivered ✅' : status === 'CANCELLED' ? 'Cancelled – Refunded' : 'Update'}`,
      `${order.productTitle}: ${status}${status === 'CANCELLED' ? `. ${order.productPrice} Coins returned to your wallet.` : ''}`,
      'reward',
      `ORD-${order.id}-${status}`
    );
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminSaveProduct(p: ProductItem): Promise<OpResult> {
  try {
    const rawLink = (p.linkUrl || '').trim();
    const link = rawLink ? safeExternalUrl(rawLink) : null;
    if (rawLink && !link) return { ok: false, error: 'Redirect link must be a valid website address (https://…).' };
    const rawImg = (p.imageUrl || '').trim();
    const img = rawImg ? safeExternalUrl(rawImg) : null;
    if (rawImg && !img) return { ok: false, error: 'Image URL must be a valid https:// link.' };
    const clean: ProductItem = { ...p, linkUrl: link || undefined, imageUrl: img || undefined };
    await set(ref(db, `products/${p.id}`), JSON.parse(JSON.stringify(clean))); // strips undefined (not allowed by Firebase)
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminDeleteProduct(id: string): Promise<OpResult> {
  try {
    await remove(ref(db, `products/${id}`));
    // Remember that the store was customised, so deleted built-in products never come back.
    try { await set(ref(db, 'config/productsConfigured'), true); } catch { /* staff may not have config access */ }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/* ------------------------------------------------------------------ */
/* Lucky draw                                                           */
/* ------------------------------------------------------------------ */

export async function buyLuckyTicket(who: Who, draw: LuckyDrawItem): Promise<OpResult<{ message: string }>> {
  if (draw.status !== 'upcoming') return { ok: false, error: 'This draw is closed.' };
  if (num(draw.soldTickets) >= num(draw.totalTickets)) return { ok: false, error: 'All tickets are sold out.' };
  const tid = makeId('TK');
  const base = ref(db, `luckyTickets/${draw.id}/${who.uid}/${tid}`);
  try {
    await set(base, { id: tid, uid: who.uid, name: who.name, status: 'creating', createdAt: Date.now() });
    const paid = await debitWallet(who.uid, draw.ticketPrice, `ld-${draw.id}-${tid}`, { bonusPct: 0 });
    if (!paid.ok) {
      await remove(base).catch(() => {});
      return { ok: false, error: paid.error };
    }
    await update(base, { status: 'ok' });
    await runTransaction(ref(db, `luckyDraws/${draw.id}/soldTickets`), (c: any) => num(c) + 1).catch(() => {});
    await logTx(who.uid, { id: `LD-${tid}`, type: 'match_fee', title: `Lucky Draw Ticket: ${draw.title}`, amount: draw.ticketPrice, isCredit: false, referenceId: `LD-${draw.id}` });
    return { ok: true, message: `Purchased 1 ticket for ${draw.title}!` };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminSaveDraw(d: Omit<LuckyDrawItem, 'id'> & { id?: string }): Promise<OpResult<{ id: string }>> {
  const id = d.id || makeId('LD');
  const winners = Math.max(1, Math.floor(d.winnersCount || 1));
  try {
    await set(ref(db, `luckyDraws/${id}`), {
      ...d,
      id,
      endAt: d.endAt || null,
      endTime: d.endAt ? `Ends ${formatTs(d.endAt)}` : d.endTime,
      winnersCount: winners,
      prizePerWinner: Math.floor(num(d.prizePool) / winners),
      soldTickets: num(d.soldTickets),
      createdAt: d.createdAt || Date.now(),
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Edit an existing (not yet drawn) lucky draw – tickets/winners/wallets stay untouched. */
export async function adminUpdateDraw(
  draw: LuckyDrawItem,
  p: { title: string; prizePool: number; ticketPrice: number; totalTickets: number; winnersCount: number; endAt?: number }
): Promise<OpResult> {
  if (draw.status !== 'upcoming') return { ok: false, error: 'Draw is already finished – cannot edit.' };
  const sold = num(draw.soldTickets);
  const winners = Math.max(1, Math.floor(p.winnersCount || 1));
  if (!p.title.trim()) return { ok: false, error: 'Title is required.' };
  if (num(p.totalTickets) < Math.max(1, sold)) return { ok: false, error: `Total tickets cannot be less than already sold (${sold}).` };
  if (sold > 0 && num(p.ticketPrice) !== num(draw.ticketPrice)) return { ok: false, error: 'Ticket price is locked – tickets are already sold at the old price.' };
  try {
    await update(ref(db, `luckyDraws/${draw.id}`), {
      title: p.title.trim(),
      prizePool: num(p.prizePool),
      ticketPrice: num(p.ticketPrice),
      totalTickets: num(p.totalTickets),
      winnersCount: winners,
      prizePerWinner: Math.floor(num(p.prizePool) / winners),
      endAt: p.endAt || null,
      endTime: p.endAt ? `Ends ${formatTs(p.endAt)}` : draw.endTime,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

async function listTickets(drawId: string) {
  const snap = await get(ref(db, `luckyTickets/${drawId}`));
  const out: { id: string; uid: string; name: string }[] = [];
  const val = snap.val() || {};
  Object.entries<any>(val).forEach(([uid, tickets]) => {
    Object.values<any>(tickets || {}).forEach((t) => {
      if (t?.status === 'ok') out.push({ id: t.id, uid, name: t.name || 'Player' });
    });
  });
  return out;
}

export async function adminDrawWinners(draw: LuckyDrawItem): Promise<OpResult<{ winners: string[] }>> {
  if (draw.status === 'resulted') return { ok: false, error: 'Winners already declared.' };
  const tickets = await listTickets(draw.id);
  if (tickets.length === 0) return { ok: false, error: 'No tickets sold – nothing to draw.' };
  const shuffled = [...tickets].sort(() => Math.random() - 0.5);
  const picked: typeof tickets = [];
  const usedUsers = new Set<string>();
  for (const t of shuffled) {
    if (picked.length >= draw.winnersCount) break;
    if (!usedUsers.has(t.uid)) {
      usedUsers.add(t.uid);
      picked.push(t);
    }
  }
  const prize = Math.floor(num(draw.prizePool) / Math.max(1, draw.winnersCount));
  try {
    // Save winners first so a retry pays the SAME people (credits are idempotent per draw+player).
    const saved = (await get(ref(db, `luckyDraws/${draw.id}/winnerUids`))).val() as string[] | null;
    const winnerList = saved ? tickets.filter((t) => saved.includes(t.uid)) : picked;
    if (!saved) await update(ref(db, `luckyDraws/${draw.id}`), { winnerUids: winnerList.map((w) => w.uid) });
    const errors: string[] = [];
    for (const w of winnerList) {
      const r = await creditWallet(w.uid, 'winnings', prize, `ldwin-${draw.id}`);
      if (!r.ok) errors.push(`${w.name}: ${r.error}`);
      else {
        await logTx(w.uid, { id: `LDW-${draw.id}`, type: 'match_win', title: `Lucky Draw Winner: ${draw.title}`, amount: prize, isCredit: true, referenceId: draw.id });
        await notifyUser(w.uid, 'You won the Lucky Draw! 🎉', `${draw.title}: ${prize} Coins added to your Winnings wallet.`, 'reward', `LDW-${draw.id}`);
      }
    }
    if (errors.length) return { ok: false, error: errors.join(' | ') };
    const names = winnerList.map((w) => w.name);
    await update(ref(db, `luckyDraws/${draw.id}`), {
      status: 'resulted',
      endTime: 'Declared',
      prizePerWinner: prize,
      winnerName: names[0] || '',
      winnersList: names,
    });
    return { ok: true, winners: names };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Deletes a lucky draw. Only allowed when no player money is tied up: finished/cancelled draws, or draws with 0 tickets sold. */
export async function adminDeleteDraw(draw: LuckyDrawItem): Promise<OpResult> {
  if (draw.status === 'upcoming' && (Number(draw.soldTickets) || 0) > 0) {
    return { ok: false, error: 'Tickets are sold. Press Cancel first (it refunds every player), then delete.' };
  }
  try {
    await remove(ref(db, `luckyDraws/${draw.id}`));
    void remove(ref(db, `luckyTickets/${draw.id}`)).catch(() => {});   // admin only; staff just leave the old ticket records
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminCancelDraw(draw: LuckyDrawItem): Promise<OpResult<{ refunded: number }>> {
  if (draw.status === 'resulted') return { ok: false, error: 'Draw already resulted.' };
  const snap = await get(ref(db, `luckyTickets/${draw.id}`));
  let refunded = 0;
  const errors: string[] = [];
  /** per player: how many tickets were refunded (this run + any earlier partial run) and how much money went back */
  const perUser = new Map<string, { count: number; amount: number; alloc: WalletAlloc }>();
  const addUser = (uid: string, a: WalletAlloc) => {
    const cur = perUser.get(uid) || { count: 0, amount: 0, alloc: { bonus: 0, deposit: 0, winnings: 0 } };
    cur.count += 1;
    cur.amount = r2(cur.amount + allocTotal(a));
    cur.alloc = { bonus: r2(cur.alloc.bonus + a.bonus), deposit: r2(cur.alloc.deposit + a.deposit), winnings: r2(cur.alloc.winnings + a.winnings) };
    perUser.set(uid, cur);
  };

  // EVERY ticket of EVERY player is refunded one by one (each has its own idempotent ledger key, so re-running is safe).
  for (const [uid, tickets] of Object.entries<any>(snap.val() || {})) {
    for (const [tKey, t] of Object.entries<any>(tickets || {})) {
      const tid = String(t?.id || tKey);
      const alloc = await readLedgerAlloc(uid, `ld-${draw.id}-${tid}`);
      if (t?.status === 'refunded') {
        // refunded in an earlier (partial) run – only counted for the summary below
        addUser(uid, alloc || { bonus: 0, deposit: num(draw.ticketPrice), winnings: 0 });
        continue;
      }
      // 'ok' = normal ticket. 'creating' + money really taken (ledger entry exists) = ticket whose last step never finished → refund too.
      if (t?.status !== 'ok' && !(t?.status === 'creating' && alloc)) continue;
      const back = alloc || { bonus: 0, deposit: num(draw.ticketPrice), winnings: 0 };
      const r = await creditAlloc(uid, back, `ldrefund-${draw.id}-${tid}`);
      if (r.ok) {
        refunded += 1;
        addUser(uid, back);
        await update(ref(db, `luckyTickets/${draw.id}/${uid}/${tKey}`), { status: 'refunded' }).catch(() => {});
      } else errors.push(r.error || 'Failed');
    }
  }

  // ONE clear history line + notification per player with the TOTAL (e.g. "3 tickets – 60 Coins"), not a line per ticket.
  for (const [uid, u] of perUser) {
    const parts = [
      u.alloc.deposit > 0 ? `${u.alloc.deposit} Coins Deposit` : '',
      u.alloc.winnings > 0 ? `${u.alloc.winnings} Coins Winnings` : '',
      u.alloc.bonus > 0 ? `${u.alloc.bonus} Coins Bonus` : '',
    ].filter(Boolean).join(' + ');
    await logTx(uid, { id: `LDR-${draw.id}`, type: 'refund', title: `Lucky Draw cancelled – refund of ${u.count} ticket${u.count > 1 ? 's' : ''}: ${draw.title}${parts ? ` (${parts})` : ''}`, amount: u.amount, isCredit: true, referenceId: draw.id });
    await notifyUser(uid, 'Lucky Draw refund 💸', `${draw.title} was cancelled. ${u.amount} Coins returned for ${u.count} ticket${u.count > 1 ? 's' : ''}.`, 'reward', `LDR-${draw.id}`);
  }

  if (errors.length) return { ok: false, error: `${refunded} ticket(s) refunded, but some failed – press Cancel again to finish. ${errors.join(' | ')}` };
  await update(ref(db, `luckyDraws/${draw.id}`), { status: 'resulted', endTime: 'Cancelled', winnersList: [], winnerName: 'Cancelled – tickets refunded' });
  return { ok: true, refunded };
}
