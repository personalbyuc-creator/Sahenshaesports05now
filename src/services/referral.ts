/** Browser side of the referral system. Money is moved by the server only (api/referral/[action].ts). */
import { auth } from '../config/firebase';

const KEY = 'pendingRef';

/** Remember ?ref=CODE from a shared link until the player registers. */
export function captureReferralFromUrl(): void {
  try {
    const code = new URLSearchParams(window.location.search).get('ref');
    if (code && /^[A-Za-z0-9_-]{3,30}$/.test(code)) localStorage.setItem(KEY, code.toUpperCase());
  } catch {
    /* private mode */
  }
}
export const getPendingReferral = (): string => {
  try {
    return localStorage.getItem(KEY) || '';
  } catch {
    return '';
  }
};
export const clearPendingReferral = (): void => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
};

async function post(action: 'claim' | 'check', body: object): Promise<{ ok: boolean; error?: string; [k: string]: any }> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { ok: false, error: 'Please login again.' };
    const res = await fetch(`/api/referral/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    return (await res.json().catch(() => null)) || { ok: false, error: 'Referral service not available.' };
  } catch {
    return { ok: false, error: 'Network problem.' };
  }
}

export const claimReferral = (code: string) => post('claim', { code });
/** Silent progress check: pays the friend who invited this player when the conditions are met. */
export const checkReferral = () => post('check', {});
