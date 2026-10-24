/**
 * Wallet service – the ONLY place where balances are changed.
 *
 * Every change is a Firebase transaction on `users/<uid>`, so two things happening at the same
 * moment (double tap, admin refund + player join, etc.) can never lose or duplicate money.
 *
 * Each money movement carries a unique `key`. The key is stored in `users/<uid>/ledger/<key>`
 * inside the SAME transaction, which makes every operation idempotent: running a refund or a
 * prize credit twice (admin double-click, retry after a network error) credits only once.
 * The ledger also remembers exactly which wallets paid an entry fee, so refunds go back to the
 * same wallets (bonus → bonus, deposit → deposit, winnings → winnings).
 */
import { ref, runTransaction, set, get } from 'firebase/database';
import { db } from '../config/firebase';
import { computeFeeAllocation } from '../utils/rewards';
import { r2, num, formatTs, makeId } from '../utils/format';
import type { WalletAlloc, Transaction } from '../types';

export type WalletKind = 'deposit' | 'winnings' | 'bonus';
/** Not a strict union on purpose: the project is not compiled with strictNullChecks, where union narrowing on `ok` would not work. */
export type OpResult<T extends object = {}> = { ok: boolean; error?: string } & Partial<T>;

export const EMPTY_ALLOC: WalletAlloc = { bonus: 0, deposit: 0, winnings: 0 };

export const allocTotal = (a: WalletAlloc): number => r2(a.bonus + a.deposit + a.winnings);

export const readAlloc = (raw: any): WalletAlloc => ({
  bonus: r2(num(raw?.bonus)),
  deposit: r2(num(raw?.deposit)),
  winnings: r2(num(raw?.winnings)),
});

export const allocFromKind = (kind: WalletKind, amount: number): WalletAlloc => ({
  ...EMPTY_ALLOC,
  [kind]: r2(amount),
});

export const friendlyError = (e: any): string => {
  const msg = String(e?.code || e?.message || e || '');
  if (/permission[_ -]?denied/i.test(msg)) {
    return 'Permission denied by database rules. Publish the latest database.rules.json in Firebase Console → Realtime Database → Rules.';
  }
  if (/network|offline|disconnected/i.test(msg)) return 'Network problem. Please check your internet and try again.';
  return msg || 'Something went wrong. Please try again.';
};

const WALLET_FIELD: Record<WalletKind, string> = {
  deposit: 'depositBalance',
  winnings: 'winningsBalance',
  bonus: 'bonusBalance',
};

/* ------------------------------------------------------------------ */
/* Debit (player pays entry fee / buys something)                      */
/* ------------------------------------------------------------------ */

export async function debitWallet(
  uid: string,
  amount: number,
  key: string,
  opts: { bonusPct?: number; label?: string } = {}
): Promise<OpResult<{ alloc: WalletAlloc; already: boolean }>> {
  const fee = r2(amount);
  if (!(fee > 0)) return { ok: false, error: 'Invalid amount.' };

  let alloc = null as WalletAlloc | null;
  let already = false;
  let failure = '';

  try {
    const res = await runTransaction(ref(db, `users/${uid}`), (node: any) => {
      alloc = null;
      already = false;
      failure = '';
      // First local pass may run before the server value is known – hand the value back untouched.
      if (node === null || typeof node !== 'object') return node;

      const prev = node.ledger?.[key];
      if (prev) {
        already = true;
        alloc = readAlloc(prev);
        return; // abort: this payment was already taken
      }

      const wallet = {
        deposit: num(node.depositBalance),
        winnings: num(node.winningsBalance),
        bonus: num(node.bonusBalance),
      };
      const a = computeFeeAllocation(fee, wallet, opts.bonusPct ?? 0.25);
      if (!a) {
        const usableBonus = Math.min(wallet.bonus, Math.floor(fee * (opts.bonusPct ?? 0.25)));
        const spendable = r2(usableBonus + wallet.deposit + wallet.winnings);
        failure = `Insufficient balance. Spendable ₹${spendable} (bonus can pay max 25%), required ₹${fee}. Please deposit funds.`;
        return; // abort
      }

      node.depositBalance = r2(wallet.deposit - a.deposit);
      node.winningsBalance = r2(wallet.winnings - a.winnings);
      node.bonusBalance = r2(wallet.bonus - a.bonus);
      node.ledger = { ...(node.ledger || {}), [key]: { ...a, kind: 'debit', amount: fee, at: Date.now() } };
      alloc = a;
      return node;
    });

    if (already && alloc) return { ok: true, alloc, already: true };
    if (!res.committed || !alloc) return { ok: false, error: failure || 'Wallet not found or busy. Please try again.' };
    return { ok: true, alloc, already: false };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/* ------------------------------------------------------------------ */
/* Credit (prize / refund / deposit approval / reward)                 */
/* ------------------------------------------------------------------ */

export interface CreditOptions {
  /** count this credit as 1 played match towards a Spin ticket / Scratch card */
  spinProgress?: boolean;
  scratchProgress?: boolean;
}

export async function creditAlloc(
  uid: string,
  alloc: WalletAlloc,
  key: string,
  opts: CreditOptions = {}
): Promise<OpResult<{ already: boolean }>> {
  const add = readAlloc(alloc);
  if (allocTotal(add) <= 0 && !opts.spinProgress && !opts.scratchProgress) {
    return { ok: false, error: 'Nothing to credit.' };
  }
  let already = false;
  let missing = false;

  try {
    const res = await runTransaction(ref(db, `users/${uid}`), (node: any) => {
      already = false;
      missing = false;
      if (node === null || typeof node !== 'object') {
        missing = true;
        return node;
      }
      missing = false;
      if (node.ledger?.[key]) {
        already = true;
        return; // abort – already credited once
      }
      node.depositBalance = r2(num(node.depositBalance) + add.deposit);
      node.winningsBalance = r2(num(node.winningsBalance) + add.winnings);
      node.bonusBalance = r2(num(node.bonusBalance) + add.bonus);

      if (opts.spinProgress) {
        const p = num(node.spinProgress) + 1;
        if (p >= 5) {
          node.spinTickets = num(node.spinTickets) + 1;
          node.spinProgress = 0;
        } else node.spinProgress = p;
      }
      if (opts.scratchProgress) {
        const p = num(node.scratchProgress) + 1;
        if (p >= 7) {
          node.scratchCards = num(node.scratchCards) + 1;
          node.scratchProgress = 0;
        } else node.scratchProgress = p;
      }
      node.ledger = { ...(node.ledger || {}), [key]: { ...add, kind: 'credit', at: Date.now() } };
      return node;
    });
    if (already) return { ok: true, already: true };
    if (!res.committed || missing) return { ok: false, error: 'Player wallet not found.' };
    return { ok: true, already: false };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export const creditWallet = (
  uid: string,
  kind: WalletKind,
  amount: number,
  key: string,
  opts: CreditOptions = {}
) => creditAlloc(uid, allocFromKind(kind, amount), key, opts);

/** Admin manual correction (+ or −) of one wallet. Negative never goes below zero. */
export async function adjustWallet(
  uid: string,
  kind: WalletKind,
  delta: number,
  key: string
): Promise<OpResult<{ balance: number }>> {
  const d = r2(delta);
  if (!d) return { ok: false, error: 'Enter an amount.' };
  const field = WALLET_FIELD[kind];
  let failure = '';
  let balance = 0;
  try {
    const res = await runTransaction(ref(db, `users/${uid}`), (node: any) => {
      failure = '';
      if (node === null || typeof node !== 'object') return node;
      if (node.ledger?.[key]) {
        failure = 'Already applied.';
        return;
      }
      const cur = num(node[field]);
      if (cur + d < 0) {
        failure = `Cannot deduct ₹${Math.abs(d)} – ${kind} wallet only has ₹${cur}.`;
        return;
      }
      node[field] = r2(cur + d);
      balance = node[field];
      node.ledger = {
        ...(node.ledger || {}),
        [key]: { ...EMPTY_ALLOC, [kind]: Math.abs(d), kind: d > 0 ? 'credit' : 'debit', at: Date.now() },
      };
      return node;
    });
    if (!res.committed) return { ok: false, error: failure || 'Player wallet not found.' };
    return { ok: true, balance };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Reads what a past debit took from each wallet (used for exact refunds). */
export async function readLedgerAlloc(uid: string, key: string): Promise<WalletAlloc | null> {
  try {
    const snap = await get(ref(db, `users/${uid}/ledger/${key}`));
    return snap.exists() ? readAlloc(snap.val()) : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* History                                                              */
/* ------------------------------------------------------------------ */

export async function logTx(
  uid: string,
  tx: Omit<Transaction, 'id' | 'timestamp' | 'createdAt' | 'status'> & { id?: string; status?: Transaction['status'] }
): Promise<void> {
  const id = tx.id || makeId('TXN');
  const now = Date.now();
  try {
    await set(ref(db, `userTx/${uid}/${id}`), {
      ...tx,
      id,
      status: tx.status || 'SUCCESS',
      createdAt: now,
      timestamp: formatTs(now),
    });
  } catch {
    /* history is informational – the ledger is the source of truth */
  }
}

/* ------------------------------------------------------------------ */
/* Winnings-only debit (withdrawals)                                    */
/* ------------------------------------------------------------------ */

export async function debitWinnings(uid: string, amount: number, key: string): Promise<OpResult<{ alloc: WalletAlloc }>> {
  const amt = r2(amount);
  if (!(amt > 0)) return { ok: false, error: 'Invalid amount.' };
  let failure = '';
  let done = false;
  try {
    const res = await runTransaction(ref(db, `users/${uid}`), (node: any) => {
      failure = '';
      done = false;
      if (node === null || typeof node !== 'object') return node;
      if (node.ledger?.[key]) {
        done = true; // already taken earlier
        return;
      }
      const win = num(node.winningsBalance);
      if (win + 1e-9 < amt) {
        failure = `Insufficient winnings. Available ₹${win}.`;
        return;
      }
      node.winningsBalance = r2(win - amt);
      node.ledger = { ...(node.ledger || {}), [key]: { ...EMPTY_ALLOC, winnings: amt, kind: 'debit', amount: amt, at: Date.now() } };
      done = true;
      return node;
    });
    if (!res.committed && !done) return { ok: false, error: failure || 'Wallet not found or busy.' };
    return { ok: true, alloc: { ...EMPTY_ALLOC, winnings: amt } };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/* ------------------------------------------------------------------ */
/* Player-side promo rewards (bonus cash / spin tickets / scratch cards) */
/* ------------------------------------------------------------------ */

export interface RewardChange {
  deposit?: number;
}

/**
 * Spin / scratch reward: pays a small amount into the DEPOSIT wallet and consumes one ticket in the
 * same atomic step. The database rules only allow "deposit +≤3 while one ticket is used", so a browser
 * cannot mint money any other way.
 */
export async function applyReward(
  uid: string,
  key: string,
  change: RewardChange,
  useTicket: 'spin' | 'scratch'
): Promise<OpResult<{ already: boolean }>> {
  let failure = '';
  let already = false;
  try {
    const res = await runTransaction(ref(db, `users/${uid}`), (node: any) => {
      failure = '';
      already = false;
      if (node === null || typeof node !== 'object') return node;
      if (node.ledger?.[key]) {
        already = true;
        return;
      }
      if (useTicket === 'spin') {
        if (num(node.spinTickets) < 1) {
          failure = 'No spin tickets available.';
          return;
        }
        node.spinTickets = num(node.spinTickets) - 1;
      } else {
        if (num(node.scratchCards) < 1) {
          failure = 'No scratch cards available.';
          return;
        }
        node.scratchCards = num(node.scratchCards) - 1;
      }
      node.depositBalance = r2(num(node.depositBalance) + (change.deposit || 0));
      node.ledger = { ...(node.ledger || {}), [key]: { ...EMPTY_ALLOC, deposit: change.deposit || 0, kind: 'reward', at: Date.now() } };
      return node;
    });
    if (already) return { ok: true, already: true };
    if (!res.committed) return { ok: false, error: failure || 'Wallet not found or busy.' };
    return { ok: true, already: false };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Old accounts may still hold "bonus" money: move it into the Deposit wallet (rules allow exactly this move). */
export async function convertLegacyBonus(uid: string): Promise<OpResult<{ moved: number }>> {
  let moved = 0;
  try {
    const res = await runTransaction(ref(db, `users/${uid}`), (node: any) => {
      moved = 0;
      if (node === null || typeof node !== 'object') return node;
      const bonus = num(node.bonusBalance);
      if (!(bonus > 0)) return;
      moved = bonus;
      node.depositBalance = r2(num(node.depositBalance) + bonus);
      node.bonusBalance = 0;
      node.ledger = { ...(node.ledger || {}), [`bonus-convert-${Date.now()}`]: { ...EMPTY_ALLOC, deposit: bonus, kind: 'credit', at: Date.now() } };
      return node;
    });
    return res.committed ? { ok: true, moved } : { ok: true, moved: 0 };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/**
 * Takes money back from a player (used when the admin corrects a wrong result): winnings first, then
 * deposit. Never goes below zero – returns how much could really be taken.
 */
export async function deductAvailable(uid: string, amount: number, key: string): Promise<OpResult<{ taken: number; shortfall: number }>> {
  const want = r2(amount);
  let taken = 0;
  let already = false;
  try {
    const res = await runTransaction(ref(db, `users/${uid}`), (node: any) => {
      taken = 0;
      already = false;
      if (node === null || typeof node !== 'object') return node;
      if (node.ledger?.[key]) {
        already = true;
        return;
      }
      const win = num(node.winningsBalance);
      const dep = num(node.depositBalance);
      const fromWin = Math.min(win, want);
      const fromDep = Math.min(dep, r2(want - fromWin));
      taken = r2(fromWin + fromDep);
      node.winningsBalance = r2(win - fromWin);
      node.depositBalance = r2(dep - fromDep);
      node.ledger = { ...(node.ledger || {}), [key]: { ...EMPTY_ALLOC, winnings: fromWin, deposit: fromDep, kind: 'debit', at: Date.now() } };
      return node;
    });
    if (already) return { ok: true, taken: 0, shortfall: 0 };
    if (!res.committed) return { ok: false, error: 'Player wallet not found.' };
    return { ok: true, taken, shortfall: r2(want - taken) };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}
