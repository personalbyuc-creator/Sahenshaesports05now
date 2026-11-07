/**
 * Overview numbers for the Admin / Staff dashboard – Vercel serverless function.
 *
 *   POST /api/stats  →  { ok, totalUsers, income, payout, revenue }
 *
 * Lets a staff member who only has the "Overview" permission see total users + income + revenue
 * WITHOUT being able to open Deposits / Withdrawals or player data. Only these totals leave the server.
 * Allowed: verified Super Admin, or an active staff member with perms.overview (or money / players).
 * Needs the Vercel environment variable FIREBASE_SERVICE_ACCOUNT (same as the other /api functions).
 */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';

const ADMIN_EMAIL = 'sahenshaesports05@gmail.com';
const DEFAULT_DB_URL = 'https://sahenshaesports05-b3e70-default-rtdb.asia-southeast1.firebasedatabase.app';
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const r2 = (n: number) => Math.round(n * 100) / 100;
const json = (res: any, status: number, body: object) => res.status(status).setHeader('Cache-Control', 'no-store').json(body);

let setupError = '';
let ready = false;
function setup() {
  if (ready || setupError) return;
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) {
    setupError = 'FIREBASE_SERVICE_ACCOUNT is not set in Vercel environment variables.';
    return;
  }
  try {
    if (!getApps().length) {
      const text = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
      const sa = JSON.parse(text);
      if (sa.private_key) sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
      initializeApp({ credential: cert(sa), databaseURL: (process.env.FIREBASE_DATABASE_URL || DEFAULT_DB_URL).trim() });
    }
    ready = true;
  } catch (e: any) {
    setupError = `Firebase service account is invalid: ${e?.message || e}`;
  }
}

async function allowed(req: any): Promise<boolean> {
  const m = /^Bearer (.+)$/.exec(String(req.headers.authorization || ''));
  if (!m) return false;
  try {
    const t = await getAuth().verifyIdToken(m[1]);
    if (String(t.email || '').toLowerCase() === ADMIN_EMAIL && t.email_verified === true) return true;
    const staff = (await getDatabase().ref(`staff/${t.uid}`).get()).val();
    return !!staff && staff.active === true && (staff.perms?.overview === true || staff.perms?.money === true || staff.perms?.players === true);
  } catch {
    return false;
  }
}

export default async function handler(req: any, res: any) {
  setup();
  if (!ready) return json(res, 503, { ok: false, error: `Stats service is not configured. ${setupError}` });
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST.' });
  if (!(await allowed(req))) return json(res, 403, { ok: false, error: 'Not allowed.' });
  try {
    const db = getDatabase();
    const [usersSnap, depSnap, wdSnap] = await Promise.all([
      db.ref('users').get(),
      db.ref('depositRequests').get(),
      db.ref('withdrawals').get(),
    ]);
    const totalUsers = usersSnap.exists() ? Object.keys(usersSnap.val() || {}).length : 0;
    let income = 0;
    let payout = 0;
    for (const perUser of Object.values<any>(depSnap.val() || {})) for (const d of Object.values<any>(perUser || {})) if (d?.status === 'approved') income += num(d.amount);
    for (const perUser of Object.values<any>(wdSnap.val() || {})) for (const w of Object.values<any>(perUser || {})) if (w?.status === 'paid') payout += num(w.netAmount);
    return json(res, 200, { ok: true, totalUsers, income: r2(income), payout: r2(payout), revenue: r2(income - payout) });
  } catch (e: any) {
    console.error('[stats]', e);
    return json(res, 500, { ok: false, error: 'Could not load stats right now.' });
  }
}
