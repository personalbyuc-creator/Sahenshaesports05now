/**
 * Push notifications through OneSignal (Vercel serverless function).
 *
 *   POST /api/push/room   { matchId, updated? }   (Authorization: Bearer <Firebase ID token>, admin only)
 *
 * Sends a push ONLY to the players whose status is "joined" in matchParticipants/<matchId>.
 * Players are targeted by OneSignal external_id = Firebase uid (set by the app after login).
 * The push text contains the Room ID and Password (read from matchRooms/<matchId>).
 *
 * Vercel environment variables needed:
 *   FIREBASE_SERVICE_ACCOUNT   (already used by the other api routes)
 *   ONESIGNAL_APP_ID           3a1d91b6-c39a-4985-ae0f-02622373167e
 *   ONESIGNAL_REST_API_KEY     OneSignal dashboard > Settings > Keys & IDs > REST API Key
 */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';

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

async function adminOnly(req: any): Promise<boolean> {
  const m = /^Bearer (.+)$/.exec(String(req.headers.authorization || ''));
  if (!m) return false;
  try {
    const t = await getAuth().verifyIdToken(m[1]);
    return String(t.email || '').toLowerCase() === ADMIN_EMAIL;   // same rule as api/cm and api/cleanup
  } catch { return false; }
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
  if (!(await adminOnly(req))) { console.error('[push] admin check failed'); return json(res, 403, { ok: false, error: 'Admin only.' }); }

  const action = String(req.query?.action || '');
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

  if (action === 'room') {
    const matchId = String(body.matchId || '').trim();
    if (!matchId) return json(res, 400, { ok: false, error: 'matchId missing' });
    const db = getDatabase();
    const [mSnap, pSnap, rSnap] = await Promise.all([db.ref(`matches/${matchId}`).get(), db.ref(`matchParticipants/${matchId}`).get(), db.ref(`matchRooms/${matchId}`).get()]);
    if (!mSnap.exists()) return json(res, 404, { ok: false, error: 'Match not found.' });
    const title = String(mSnap.val()?.title || 'Match');
    const room = rSnap.val() || {};
    const roomId = String(room.roomId || body.roomId || '').trim();
    const roomPass = String(room.roomPassword || body.roomPassword || '').trim();
    if (!roomId || !roomPass) return json(res, 400, { ok: false, error: 'Room ID / Password not found for this match.' });
    const uids = Object.entries((pSnap.val() || {}) as Record<string, any>)
      .filter(([, p]) => p?.status === 'joined')
      .map(([uid]) => uid);
    console.log(`[push/room] match=${matchId} joined=${uids.length}`);
    if (!uids.length) return json(res, 200, { ok: true, sent: 0 });
    try {
      const sent = await sendPush(
        uids,
        body.updated ? 'Room Details Updated 🔑' : 'Room ID & Password Released 🔑',
        `${title} room released!\nRoom ID: ${roomId}\nPassword: ${roomPass}\nJoin the custom room now!`,
        { type: 'match', matchId }
      );
      console.log(`[push/room] sent to ${sent} players`);
      return json(res, 200, { ok: true, sent });
    } catch (e: any) { console.error('[push/room] failed', e?.message); return json(res, 502, { ok: false, error: e?.message || 'Push failed' }); }
  }
  return json(res, 404, { ok: false, error: 'Unknown action' });
}
