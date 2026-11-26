import { auth, db } from '../config/firebase';
import { ref, set, remove, get } from 'firebase/database';

/** Median.co (GoNative) injects window.median when the site runs inside the app. */
const med = (): any => (typeof window !== 'undefined' ? (window as any).median : undefined);

/* ------------------------------------------------------------------ */
/* Firebase Cloud Messaging (free, no limit) – Median "Firebase Cloud  */
/* Messaging" plugin gives the phone token, we save it in             */
/* fcmTokens/<hash> = { uid, token }  and the server pushes to it.    */
/* ------------------------------------------------------------------ */
const KEY_STORE = 'fcmTokenKey';

/** short stable id for a token (database keys can't hold every character) */
function tokenKey(t: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(36)}${(h1 >>> 0).toString(36)}${t.length.toString(36)}`;
}

/** calls a Median bridge function that answers through { callback } (and/or a promise) – never hangs */
function bridge<T = any>(fn: ((o: any) => any) | undefined, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    if (typeof fn !== 'function') return resolve(null);
    let done = false;
    const fin = (v: any) => { if (!done) { done = true; resolve(v ?? null); } };
    const timer = setTimeout(() => fin(null), ms);
    try {
      const r = fn({ callback: (x: any) => { clearTimeout(timer); fin(x ?? true); } });
      if (r && typeof r.then === 'function') r.then((x: any) => { clearTimeout(timer); fin(x ?? true); }).catch(() => {});
    } catch { clearTimeout(timer); fin(null); }
  });
}

/** Capacitor (our own APK) injects window.Capacitor when the site runs inside the app. */
const cap = (): any => (typeof window !== 'undefined' ? (window as any).Capacitor : undefined);

/** Token from the Capacitor APK (com.sahensha.esports) via the PushNotifications plugin. Returns null in a normal browser / Median app. */
async function readCapacitorToken(): Promise<string | null> {
  const c = cap();
  if (!c || typeof c.isNativePlatform !== 'function' || !c.isNativePlatform()) return null;
  const PN = c.Plugins?.PushNotifications;
  if (!PN) return null;
  const handles: any[] = [];
  try {
    let perm: any = await PN.checkPermissions?.();
    if (perm?.receive !== 'granted') perm = await PN.requestPermissions();
    if (perm?.receive !== 'granted') return null;
    try { await PN.createChannel?.({ id: 'default', name: 'Sahensha Alerts', importance: 5, sound: 'default', vibration: true }); } catch { /* channel already exists */ }
    return await new Promise<string | null>((resolve) => {
      let done = false;
      const fin = (v: string | null) => { if (!done) { done = true; clearTimeout(timer); resolve(v); } };
      const timer = setTimeout(() => fin(null), 20000);
      Promise.resolve(PN.addListener('registration', (t: any) => fin(typeof t?.value === 'string' ? t.value : null))).then((h: any) => handles.push(h)).catch(() => {});
      Promise.resolve(PN.addListener('registrationError', () => fin(null))).then((h: any) => handles.push(h)).catch(() => {});
      Promise.resolve(PN.register()).catch(() => fin(null));
    });
  } catch {
    return null;
  } finally {
    handles.forEach((h) => { try { h?.remove?.(); } catch { /* ignore */ } });
  }
}

async function readFcmToken(): Promise<string | null> {
  // 1) our Capacitor APK
  const capToken = await readCapacitorToken();
  if (capToken) return capToken;
  // 2) Median APK
  const fm = med()?.firebaseMessaging;
  if (!fm) return null; // normal browser, or an old APK without the Firebase plugin
  try {
    await bridge(fm.requestPermission?.bind(fm), 20000); // asks "Allow notifications?" (Android 13+)
    await bridge(fm.register?.bind(fm), 8000);
  } catch { /* try getToken anyway */ }
  for (let i = 0; i < 4; i++) {
    const r: any = await bridge(fm.getToken?.bind(fm), 8000);
    const t = typeof r === 'string' ? r : r?.token;
    if (t && typeof t === 'string') return t;
    await new Promise((s) => setTimeout(s, 3000));
  }
  return null;
}

/** save this phone's FCM token for the logged-in player (the last player to log in owns the phone) */
async function registerFcm(uid: string) {
  const token = await readFcmToken();
  if (!token || auth.currentUser?.uid !== uid) return;
  const key = tokenKey(token);
  await set(ref(db, `fcmTokens/${key}`), { uid, token, updatedAt: Date.now(), platform: 'android' });
  try { localStorage.setItem(KEY_STORE, key); } catch { /* ignore */ }
}

/** Link this phone to the logged-in player (FCM token + OneSignal external_id = Firebase uid for older APKs). */
export function pushLogin(uid: string) {
  try {
    registerFcm(uid).catch(() => {});
  } catch { /* never break login */ }
  try {
    const o = med()?.onesignal;
    if (!o) return;
    if (typeof o.login === 'function') o.login(uid);
    else o.externalUserId?.set?.({ externalId: uid });   // older Median versions
  } catch { /* never break login */ }
}

/** Call BEFORE signing out (still logged in): this phone stops getting the previous player's room pushes. */
export async function pushUnregister(): Promise<void> {
  try {
    const key = localStorage.getItem(KEY_STORE);
    if (key) {
      await remove(ref(db, `fcmTokens/${key}`)).catch(() => {});
      localStorage.removeItem(KEY_STORE);
    }
  } catch { /* ignore */ }
}

export function pushLogout() {
  try {
    const o = med()?.onesignal;
    if (!o) return;
    if (typeof o.logout === 'function') o.logout();
    else o.externalUserId?.remove?.();
  } catch { /* ignore */ }
}

/** Admin / staff: push a broadcast to every phone that has the app. Returns how many phones got it (0 if the push failed). */
export async function pushBroadcast(title: string, message: string): Promise<number> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return 0;
    const r = await fetch('/api/push/broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ title, message }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j?.ok) { console.warn('[push] broadcast failed', r.status, j?.error); return 0; }
    return Number(j.sent) || 0;
  } catch (e) { console.warn('[push] broadcast error', e); return 0; }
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

/** Admin: push to a list of players (Grand League qualify / room / live messages). Fails silently – the in-app notification still exists. */
export async function pushToUsers(uids: string[], title: string, message: string): Promise<void> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token || !uids.length) return;
    const r = await fetch('/api/push/gl', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ uids: uids.slice(0, 500), title, message }),
    });
    if (!r.ok) console.warn('[push] gl push failed', r.status);
  } catch (e) { console.warn('[push] gl push error', e); }
}


/* ------------------------------------------------------------------ */
/* Phone push ON / OFF (Sahensha Adda → toggle).                       */
/* OFF = pushOff/<uid> = true → the server skips this player's phone.  */
/* In-app notifications are ALWAYS saved & shown, whatever the toggle. */
/* ------------------------------------------------------------------ */
export async function getPushEnabled(uid: string): Promise<boolean> {
  try {
    const snap = await get(ref(db, `pushOff/${uid}`));
    return snap.val() !== true;
  } catch { return true; }
}

export async function setPushEnabled(uid: string, on: boolean): Promise<boolean> {
  try {
    if (on) {
      await remove(ref(db, `pushOff/${uid}`));
      pushLogin(uid);   // make sure this phone's token is saved again
    } else {
      await set(ref(db, `pushOff/${uid}`), true);
    }
    return true;
  } catch (e) { console.warn('[push] toggle failed', e); return false; }
}
