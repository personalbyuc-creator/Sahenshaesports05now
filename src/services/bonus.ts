/** Browser side of the Bonus wallet. Free money is only ever added by the server (api/bonus/[action].ts). */
import { auth } from '../config/firebase';

type Reply = { ok: boolean; error?: string; message?: string; [k: string]: any };

async function post(action: 'signup' | 'redeem', body: object): Promise<Reply> {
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

/** Promo / gift code → Bonus wallet (or Deposit wallet for "cash" codes). */
export async function redeemCodeOnServer(code: string): Promise<{ success: boolean; message: string }> {
  const r = await post('redeem', { code });
  if (r.ok) return { success: true, message: r.message || 'Code redeemed!' };
  return { success: false, message: r.message || r.error || 'Could not redeem the code. Please try again.' };
}
