/** Browser side of the Bonus wallet. Free money is only ever added by the server (api/bonus/[action].ts). */
import { auth } from '../config/firebase';
import type { PromoQuote } from '../types';

type Reply = { ok: boolean; error?: string; message?: string; [k: string]: any };

async function post(action: 'signup' | 'redeem' | 'promo-check' | 'promo-reserve' | 'promo-release', body: object): Promise<Reply> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { ok: false, error: 'Please login again.' };
    const res = await fetch(`/api/bonus/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    return (await res.json().catch(() => null)) || { ok: false, error: 'Bonus service is not available.' };
  } catch {
    return { ok: false, error: 'Network problem. Please check your internet and try again.' };
  }
}

/** Gives the one-time signup bonus to a brand-new account (does nothing for old accounts / when already given). */
export const claimSignupBonus = () => post('signup', {});

/** GIFT code → Bonus wallet (or Deposit wallet for "cash" codes). Promo (%) codes are refused by the server here. */
export async function redeemCodeOnServer(code: string): Promise<{ success: boolean; message: string }> {
  const r = await post('redeem', { code });
  if (r.ok) return { success: true, message: r.message || 'Code redeemed!' };
  return { success: false, message: r.message || r.error || 'Could not redeem the code. Please try again.' };
}

/** Shows what a promo code would give on this deposit / withdrawal (nothing is used up yet). */
export async function checkPromoOnServer(code: string, use: 'deposit' | 'withdrawal', amount: number, baseFee = 0): Promise<PromoQuote> {
  const r = await post('promo-check', { code, use, amount, baseFee });
  if (r.ok) return r as PromoQuote;
  return { ok: false, message: r.message || r.error || 'Could not check the promo code.' };
}

/** Withdrawal only: uses one promo use up for this withdrawal request (refId = the withdrawal id). */
export async function reservePromoForWithdrawal(code: string, amount: number, baseFee: number, refId: string): Promise<PromoQuote> {
  const r = await post('promo-reserve', { code, amount, baseFee, refId });
  if (r.ok) return r as PromoQuote;
  return { ok: false, message: r.message || r.error || 'Could not apply the promo code.' };
}

/** Gives the promo use back when the withdrawal request could not be created. */
export async function releasePromoForWithdrawal(refId: string): Promise<void> {
  await post('promo-release', { refId });
}
