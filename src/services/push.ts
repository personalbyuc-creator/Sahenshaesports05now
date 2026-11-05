import { auth } from '../config/firebase';

/** Median.co (GoNative) injects window.median when the site runs inside the app. */
const med = (): any => (typeof window !== 'undefined' ? (window as any).median : undefined);

/** Link this phone to the logged-in player (OneSignal external_id = Firebase uid). */
export function pushLogin(uid: string) {
  try {
    const o = med()?.onesignal;
    if (!o) return;
    if (typeof o.login === 'function') o.login(uid);
    else o.externalUserId?.set?.({ externalId: uid });   // older Median versions
  } catch { /* never break login */ }
}

export function pushLogout() {
  try {
    const o = med()?.onesignal;
    if (!o) return;
    if (typeof o.logout === 'function') o.logout();
    else o.externalUserId?.remove?.();
  } catch { /* ignore */ }
}

/** Admin / staff: push to the joined players of a match. Fails silently - in-app notification still exists. */
export async function pushRoomToJoined(matchId: string, updated: boolean, roomId: string, roomPassword: string): Promise<void> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const r = await fetch('/api/push/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ matchId, updated, roomId, roomPassword }),
    });
    if (!r.ok) console.warn('[push] room push failed', r.status, await r.text().catch(() => ''));
  } catch (e) { console.warn('[push] room push error', e); }
}
