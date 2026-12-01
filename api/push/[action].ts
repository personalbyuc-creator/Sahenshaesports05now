/**
 * Push notifications – Firebase Cloud Messaging (free, unlimited) first, OneSignal only as a fallback for old APKs.
 *
 *   POST /api/push/room       { matchId, updated? }   (Authorization: Bearer <Firebase ID token>, admin or staff of that game)
 *   POST /api/push/broadcast  { title, message }      push to EVERY phone that has the app (admin, or staff with the Broadcast permission)
 *
 * Sends a push ONLY to the players whose status is "joined" in matchParticipants/<matchId>.
 * FCM: every phone saves its token in fcmTokens/<hash> = { uid, token } after login (src/services/push.ts).
 * OneSignal (optional, only for players WITHOUT an FCM token): targeted by external_id = Firebase uid.
 * The push text contains the Room ID and Password (read from matchRooms/<matchId>).
 *
 * Vercel environment variables needed:
 *   FIREBASE_SERVICE_ACCOUNT   (already used by the other api routes)
 *   (optional) ONESIGNAL_APP_ID / ONESIGNAL_REST_API_KEY – only used for players who have no FCM token yet
 */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { getMessaging } from 'firebase-admin/messaging';

const DEFAULT_DB_URL = 'https://sahenshaesports05-b3e70-default-rtdb.asia-southeast1.firebasedatabase.app';
const ADMIN_EMAIL = 'sahenshaesports05@gmail.com';
const json = (res: any, status: number, body: object) => res.status(status).setHeader('Cache-Control', 'no-store').json(body);

let setupError = '';
function setup(): boolean {
  if (getApps().length) return true;
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) { setupError = 'FIREBASE_SERVICE_ACCOUNT is not set in Vercel environment variables.'; return false; }
  try {
    const text = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const sa = JSON.parse(text);
    if (sa.private_key) sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
    initializeApp({ credential: cert(sa), databaseURL: (process.env.FIREBASE_DATABASE_URL || DEFAULT_DB_URL).trim() });
    return true;
  } catch (e: any) { setupError = `Firebase service account is invalid: ${e?.message || e}`; return false; }
}

/** Verifies the caller's Firebase login. Returns who they are, or null if the token is missing/invalid. */
async function caller(req: any): Promise<{ uid: string; isAdmin: boolean } | null> {
  const m = /^Bearer (.+)$/.exec(String(req.headers.authorization || ''));
  if (!m) return null;
  try {
    const t = await getAuth().verifyIdToken(m[1]);
    return { uid: t.uid, isAdmin: String(t.email || '').toLowerCase() === ADMIN_EMAIL };   // same admin rule as api/cm and api/cleanup
  } catch { return null; }
}

/** Staff may release rooms only for the games (categories) the admin gave them - same rule as the database rules. */
async function staffCanManageGame(uid: string, gameId: string): Promise<boolean> {
  if (!gameId) return false;
  const snap = await getDatabase().ref(`staff/${uid}`).get();
  const st = snap.val() || {};
  return st.active === true && st.cats?.[gameId] === true;
}

/** Players who switched the phone-push toggle OFF (pushOff/<uid> = true). In-app notifications are still saved for them. */
async function pushOffSet(): Promise<Set<string>> {
  try {
    const snap = await getDatabase().ref('pushOff').get();
    return new Set(Object.entries<any>(snap.val() || {}).filter(([, v]) => v === true).map(([u]) => u));
  } catch { return new Set(); }
}

/** FCM tokens of these players. Returns the uids that have at least one token + the tokens. */
async function fcmTokensOf(uids: string[]): Promise<{ withToken: Set<string>; tokens: { key: string; token: string; uid: string }[] }> {
  const db = getDatabase();
  const tokens: { key: string; token: string; uid: string }[] = [];
  const withToken = new Set<string>();
  for (let i = 0; i < uids.length; i += 25) {
    await Promise.all(uids.slice(i, i + 25).map(async (uid) => {
      const snap = await db.ref('fcmTokens').orderByChild('uid').equalTo(uid).get();
      for (const [key, v] of Object.entries<any>(snap.val() || {})) {
        if (v && typeof v.token === 'string' && v.uid === uid) {
          tokens.push({ key, token: v.token, uid });
          withToken.add(uid);
        }
      }
    }));
  }
  return { tokens, withToken };
}

async function sendFcm(tokens: { key: string; token: string; uid: string }[], title: string, message: string, data: Record<string, unknown>): Promise<number> {
  const strData: Record<string, string> = {};
  for (const [k, v] of Object.entries(data)) strData[k] = String(v);
  let ok = 0;
  const dead: string[] = [];
  for (let i = 0; i < tokens.length; i += 500) {
    const chunk = tokens.slice(i, i + 500);
    const res = await getMessaging().sendEachForMulticast({
      tokens: chunk.map((t) => t.token),
      notification: { title, body: message },
      data: strData,
      android: { priority: 'high', notification: { sound: 'default' } },
    });
    ok += res.successCount;
    res.responses.forEach((r, idx) => {
      const code = r.error?.code || '';
      if (!r.success && (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token')) dead.push(chunk[idx].key);
      else if (!r.success) console.error('[push/fcm]', code, r.error?.message);
    });
  }
  // phones that uninstalled the app / changed token – clean them up
  await Promise.all(dead.map((k) => getDatabase().ref(`fcmTokens/${k}`).remove().catch(() => {})));
  return ok;
}

/** Staff may broadcast only with the "Broadcast" permission (same rule as the database rules for notifications/). */
async function staffCanBroadcast(uid: string): Promise<boolean> {
  const st = (await getDatabase().ref(`staff/${uid}`).get()).val() || {};
  return st.active === true && st.perms?.broadcast === true;
}

/** Staff may push Grand League messages only with the "Grand League" permission (same rule as the database rules for crazyChampionships/). */
async function staffCanGrandLeague(uid: string): Promise<boolean> {
  const st = (await getDatabase().ref(`staff/${uid}`).get()).val() || {};
  return st.active === true && st.perms?.grandleague === true;
}

/** push to every saved phone (deduplicated), several FCM calls in parallel */
async function broadcastFcm(title: string, message: string): Promise<{ sent: number; total: number }> {
  const snap = await getDatabase().ref('fcmTokens').get();
  const rows = Object.entries<any>(snap.val() || {}).filter(([, v]) => v && typeof v.token === 'string');
  const seen = new Set<string>();
  const off = await pushOffSet();
  const list: { key: string; token: string; uid: string }[] = [];
  for (const [key, v] of rows) {
    if (v.uid && off.has(String(v.uid))) continue;   // player turned push OFF
    if (seen.has(v.token)) continue;
    seen.add(v.token);
    list.push({ key, token: v.token, uid: String(v.uid || '') });
    if (list.length >= 20000) break;
  }
  const batches: typeof list[] = [];
  for (let i = 0; i < list.length; i += 500) batches.push(list.slice(i, i + 500));
  let sent = 0;
  for (let i = 0; i < batches.length; i += 6) {
    const counts = await Promise.all(batches.slice(i, i + 6).map((b) => sendFcm(b, title, message, { type: 'broadcast' })));
    sent += counts.reduce((a, c) => a + c, 0);
  }
  return { sent, total: list.length };
}

async function sendPush(uids: string[], title: string, message: string, data: Record<string, unknown>) {
  const appId = (process.env.ONESIGNAL_APP_ID || '').trim();
  const key = (process.env.ONESIGNAL_REST_API_KEY || '').trim();
  if (!appId || !key) throw new Error('ONESIGNAL_APP_ID / ONESIGNAL_REST_API_KEY are not set in Vercel.');
  let sent = 0;
  for (let i = 0; i < uids.length; i += 1000) {            // OneSignal allows up to 2000 ids per call
    const chunk = uids.slice(i, i + 1000);
    const r = await fetch('https://api.onesignal.com/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Key ${key}` },
      body: JSON.stringify({
        app_id: appId,
        target_channel: 'push',
        include_aliases: { external_id: chunk },
        headings: { en: title },
        contents: { en: message },
        data,
      }),
    });
    if (!r.ok) throw new Error(`OneSignal ${r.status}: ${(await r.text()).slice(0, 200)}`);
    sent += chunk.length;
  }
  return sent;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'POST only' });
  if (!setup()) return json(res, 500, { ok: false, error: setupError });
  const who = await caller(req);
  if (!who) { console.error('[push] login check failed'); return json(res, 403, { ok: false, error: 'Please login again.' }); }

  const action = String(req.query?.action || '');
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

  if (action === 'broadcast') {
    if (!who.isAdmin && !(await staffCanBroadcast(who.uid))) return json(res, 403, { ok: false, error: 'Not allowed to broadcast.' });
    const bTitle = String(body.title || '').trim().slice(0, 100);
    const bMsg = String(body.message || '').trim().slice(0, 500);
    if (!bTitle || !bMsg) return json(res, 400, { ok: false, error: 'Title and message are required.' });
    try {
      const r = await broadcastFcm(bTitle, bMsg);
      console.log(`[push/broadcast] sent=${r.sent} phones=${r.total}`);
      return json(res, 200, { ok: true, ...r });
    } catch (e: any) { console.error('[push/broadcast] failed', e?.message); return json(res, 502, { ok: false, error: e?.message || 'Push failed' }); }
  }

  if (action === 'gl') {
    // Sahensha Grand League: push to a list of players (admin, or staff with the Grand League permission)
    if (!who.isAdmin && !(await staffCanGrandLeague(who.uid))) return json(res, 403, { ok: false, error: 'Not allowed.' });
    const gTitle = String(body.title || '').trim().slice(0, 100);
    const gMsg = String(body.message || '').trim().slice(0, 500);
    const gOff = await pushOffSet();
    const gUids: string[] = Array.isArray(body.uids) ? Array.from(new Set<string>(body.uids.map((u: unknown) => String(u)))).filter((u) => !gOff.has(u)).slice(0, 500) : [];
    if (!gTitle || !gMsg) return json(res, 400, { ok: false, error: 'title, message and uids are required.' });
    if (!gUids.length) return json(res, 200, { ok: true, sent: 0 });   // everybody has push OFF (in-app notification still exists)
    try {
      const found = await fcmTokensOf(gUids);
      const sent = found.tokens.length ? await sendFcm(found.tokens, gTitle, gMsg, { type: 'match' }) : 0;
      return json(res, 200, { ok: true, sent });
    } catch (e: any) { console.error('[push/gl] failed', e?.message); return json(res, 502, { ok: false, error: e?.message || 'Push failed' }); }
  }

  if (action === 'room') {
    const matchId = String(body.matchId || '').trim();
    if (!matchId) return json(res, 400, { ok: false, error: 'matchId missing' });
    const db = getDatabase();
    const [mSnap, pSnap, rSnap] = await Promise.all([db.ref(`matches/${matchId}`).get(), db.ref(`matchParticipants/${matchId}`).get(), db.ref(`matchRooms/${matchId}`).get()]);
    if (!mSnap.exists()) return json(res, 404, { ok: false, error: 'Match not found.' });
    if (!who.isAdmin && !(await staffCanManageGame(who.uid, String(mSnap.val()?.gameId || '')))) {
      console.error(`[push/room] not allowed uid=${who.uid} match=${matchId}`);
      return json(res, 403, { ok: false, error: 'Not allowed for this match.' });
    }
    const title = String(mSnap.val()?.title || 'Match');
    const room = rSnap.val() || {};
    const roomId = String(room.roomId || body.roomId || '').trim();
    const roomPass = String(room.roomPassword || body.roomPassword || '').trim();
    if (!roomId || !roomPass) return json(res, 400, { ok: false, error: 'Room ID / Password not found for this match.' });
    const roomOff = await pushOffSet();
    const uids = Object.entries((pSnap.val() || {}) as Record<string, any>)
      .filter(([, p]) => p?.status === 'joined')
      .map(([uid]) => uid)
      .filter((uid) => !roomOff.has(uid));   // push OFF players still get the in-app notification
    console.log(`[push/room] match=${matchId} joined=${uids.length}`);
    if (!uids.length) return json(res, 200, { ok: true, sent: 0 });
    const pushTitle = body.updated ? 'Room Details Updated 🔑' : 'Room ID & Password Released 🔑';
    const pushText = `${title} room released!\nRoom ID: ${roomId}\nPassword: ${roomPass}${/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(String(room.liveUrl || '')) ? `\n▶ Live: ${room.liveUrl}` : ''}\nJoin the custom room now!`;
    const pushData = { type: 'match', matchId };
    let fcmSent = 0;
    let oneSignalSent = 0;
    let fcmError = '';
    let withToken = new Set<string>();
    try {
      const found = await fcmTokensOf(uids);
      withToken = found.withToken;
      if (found.tokens.length) fcmSent = await sendFcm(found.tokens, pushTitle, pushText, pushData);
    } catch (e: any) { fcmError = e?.message || 'FCM failed'; console.error('[push/room] FCM failed', fcmError); }
    // players with NO FCM token yet (old APK) → OneSignal, if it is still configured / has quota. Failure here is not an error.
    const rest = uids.filter((u) => !withToken.has(u));
    if (rest.length && process.env.ONESIGNAL_APP_ID && process.env.ONESIGNAL_REST_API_KEY) {
      try { oneSignalSent = await sendPush(rest, pushTitle, pushText, pushData); } catch (e: any) { console.warn('[push/room] OneSignal fallback failed:', e?.message); }
    }
    console.log(`[push/room] fcm=${fcmSent} onesignal=${oneSignalSent} joined=${uids.length}`);
    if (!fcmSent && !oneSignalSent && fcmError) return json(res, 502, { ok: false, error: fcmError });
    return json(res, 200, { ok: true, sent: fcmSent + oneSignalSent, fcm: fcmSent, onesignal: oneSignalSent });
  }
  return json(res, 404, { ok: false, error: 'Unknown action' });
}
