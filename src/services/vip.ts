/** Browser side of the VIP pass. The server checks the price, takes the money and activates VIP (api/vip/[action].ts). */
import { auth } from '../config/firebase';

export type VipPlan = 'weekly' | 'monthly';

/** Publishes your profile photo + VIP state so other players see them on the leaderboard. Safe to call any time. */
export async function syncPublicProfile(): Promise<void> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch('/api/vip/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: '{}' });
  } catch {
    /* cosmetic only – ignore */
  }
}

export async function buyVipPass(plan: VipPlan): Promise<{ ok: boolean; message: string }> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { ok: false, message: 'Please login again.' };
    // one id per tap-session: a double tap or a retry can never charge twice
    const requestId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    const res = await fetch('/api/vip/buy', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ plan, requestId }) });
    const j = await res.json().catch(() => null);
    if (j?.ok) return { ok: true, message: j.message || 'VIP activated!' };
    return { ok: false, message: j?.error || 'Could not complete the purchase. Please try again.' };
  } catch {
    return { ok: false, message: 'Network problem. Please check your internet and try again.' };
  }
}
