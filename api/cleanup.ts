/**
 * Daily housekeeping: deletes OLD history so the Realtime Database never fills up.
 *
 *   notifications (broadcasts + personal)         older than 24 hours
 *   wallet history (userTx) + admin audit logs     older than 7 days
 *   failed / unpaid gateway orders                 older than 7 days
 *   finished deposit & withdrawal records,
 *   successful gateway orders, settled challenges  older than 30 days
 *   wallet ledger markers (internal)               older than 45 days
 *   live chat messages 12 hours, personal chat messages 30 days
 *
 * NEVER deleted: matches (any status), match players/results, wallets, pending requests, users, bans, staff.
 *
 * Runs from a Vercel Cron (see vercel.json) and from "Clean now" in the admin panel.
 * Allowed callers: Vercel Cron (CRON_SECRET) or the verified admin account.
 * Self-contained on purpose (no relative imports) – see api/zapupi/[action].ts.
 */
import { initializeApp, cert, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';

const ADMIN_EMAIL = 'sahenshaesports05@gmail.com';
const DEFAULT_DB_URL = 'https://sahenshaesports05-b3e70-default-rtdb.asia-southeast1.firebasedatabase.app';
const H = 3600 * 1000;
const D = 24 * H;
const RETENTION = {
  notifications: 24 * H,
  history: 7 * D, // userTx, auditLogs, failed gateway orders
  records: 30 * D, // finished deposits / withdrawals / successful gateway orders / settled challenges
  ledger: 45 * D,
  liveChat: 12 * H, // public live chat messages
  dm: 30 * D, // personal chat messages
};
const TIME_BUDGET_MS = 40_000;

function init(): string {
  if (getApps().length) return '';
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) return 'FIREBASE_SERVICE_ACCOUNT is not set in Vercel environment variables.';
  try {
    const text = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const sa = JSON.parse(text);
    if (sa.private_key) sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
    initializeApp({ credential: cert(sa), databaseURL: (process.env.FIREBASE_DATABASE_URL || DEFAULT_DB_URL).trim() });
    return '';
  } catch (e: any) {
    return `Firebase service account is invalid: ${e?.message || e}`;
  }
}

/** child keys of a path WITHOUT downloading the data (REST ?shallow=true) */
async function shallowKeys(path: string): Promise<string[]> {
  const app: any = getApp();
  const token = await app.options.credential.getAccessToken();
  const base = String(app.options.databaseURL).replace(/\/$/, '');
  const res = await fetch(`${base}/${path}.json?shallow=true&access_token=${token.access_token}`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) return [];
  const j: any = await res.json();
  return j && typeof j === 'object' ? Object.keys(j) : [];
}

const json = (res: any, status: number, body: object) => res.status(status).setHeader('Cache-Control', 'no-store').json(body);

export default async function handler(req: any, res: any) {
  const problem = init();
  if (problem) return json(res, 503, { ok: false, error: problem });

  // ---- who is calling?
  const auth = String(req.headers.authorization || '');
  const secret = (process.env.CRON_SECRET || '').trim();
  let allowed = !!secret && auth === `Bearer ${secret}`;
  if (!allowed) {
    const m = /^Bearer (.+)$/.exec(auth);
    if (m) {
      try {
        const d = await getAuth().verifyIdToken(m[1]);
        allowed = String(d.email || '').toLowerCase() === ADMIN_EMAIL;
      } catch {
        allowed = false;
      }
    }
  }
  if (!allowed) return json(res, 401, { ok: false, error: 'Not allowed.' });

  const db = getDatabase();
  const started = Date.now();
  const now = started;
  const out: Record<string, number> = { notifications: 0, userNotifs: 0, userTx: 0, auditLogs: 0, gatewayOrders: 0, deposits: 0, withdrawals: 0, challenges: 0, ledger: 0, liveChat: 0, dm: 0 };
  const outOfTime = () => Date.now() - started > TIME_BUDGET_MS;

  const flush = async (updates: Record<string, null>) => {
    const keys = Object.keys(updates);
    for (let i = 0; i < keys.length; i += 400) {
      const chunk: Record<string, null> = {};
      keys.slice(i, i + 400).forEach((k) => (chunk[k] = null));
      await db.ref().update(chunk);
    }
  };

  /** old children of one node by createdAt (needs .indexOn createdAt) */
  const oldChildren = async (path: string, cutoff: number, field = 'createdAt') => {
    const snap = await db.ref(path).orderByChild(field).endAt(cutoff).get();
    const items: { key: string; val: any }[] = [];
    snap.forEach((c: any) => {
      const val = c.val();
      if (val && typeof val === 'object' && typeof val[field] === 'number') items.push({ key: c.key as string, val }); // children without a time stamp are never touched
    });
    return items;
  };

  try {
    // 1) broadcasts + admin audit logs (single nodes)
    for (const it of await oldChildren('notifications', now - RETENTION.notifications)) {
      await flush({ [`notifications/${it.key}`]: null });
      out.notifications++;
    }
    {
      const upd: Record<string, null> = {};
      for (const it of await oldChildren('auditLogs', now - RETENTION.history)) {
        upd[`auditLogs/${it.key}`] = null;
        out.auditLogs++;
      }
      await flush(upd);
    }

    // 2) per-player nodes
    const uids = new Set<string>([...(await shallowKeys('userTx')), ...(await shallowKeys('userNotifs')), ...(await shallowKeys('gatewayOrders')), ...(await shallowKeys('depositRequests')), ...(await shallowKeys('withdrawals'))]);
    for (const uid of uids) {
      if (outOfTime()) break;
      const upd: Record<string, null> = {};
      for (const it of await oldChildren(`userTx/${uid}`, now - RETENTION.history)) {
        upd[`userTx/${uid}/${it.key}`] = null;
        out.userTx++;
      }
      for (const it of await oldChildren(`userNotifs/${uid}`, now - RETENTION.notifications)) {
        upd[`userNotifs/${uid}/${it.key}`] = null;
        out.userNotifs++;
      }
      // gateway orders: unpaid ones after 7 days, paid ones after 30 days
      for (const it of await oldChildren(`gatewayOrders/${uid}`, now - RETENTION.history)) {
        const paid = it.val?.status === 'success';
        if (paid && num(it.val?.createdAt) > now - RETENTION.records) continue;
        upd[`gatewayOrders/${uid}/${it.key}`] = null;
        upd[`gatewayOrderIndex/${it.key}`] = null;
        out.gatewayOrders++;
      }
      // finished deposit / withdrawal records (pending ones are never touched)
      for (const it of await oldChildren(`depositRequests/${uid}`, now - RETENTION.records)) {
        if (it.val?.status === 'pending') continue;
        upd[`depositRequests/${uid}/${it.key}`] = null;
        out.deposits++;
      }
      for (const it of await oldChildren(`withdrawals/${uid}`, now - RETENTION.records)) {
        if (it.val?.status === 'pending' || it.val?.status === 'creating') continue;
        upd[`withdrawals/${uid}/${it.key}`] = null;
        out.withdrawals++;
      }
      await flush(upd);
    }

    // 3) settled challenges older than 30 days (with their room + settlement record)
    if (!outOfTime()) {
      const upd: Record<string, null> = {};
      for (const it of await oldChildren('challenges', now - RETENTION.records, 'createdAtMs')) {
        const st = String(it.val?.status || '');
        if (!['COMPLETED', 'CANCELLED', 'REJECTED'].includes(st)) continue;
        const settled = (await db.ref(`challengeSettlements/${it.key}/status`).get()).val() === 'done';
        if (!settled) continue;
        upd[`challenges/${it.key}`] = null;
        upd[`challengeRooms/${it.key}`] = null;
        upd[`challengeSettlements/${it.key}`] = null;
        out.challenges++;
      }
      await flush(upd);
    }

    // 3b) live chat (older than 12 hours) + stale "last sent" stamps + personal chat (older than 30 days)
    if (!outOfTime()) {
      const upd: Record<string, null> = {};
      for (const it of await oldChildren('liveChat/messages', now - RETENTION.liveChat)) {
        upd[`liveChat/messages/${it.key}`] = null;
        out.liveChat++;
      }
      for (const it of Object.entries<any>((await db.ref('liveChat/lastSent').get()).val() || {})) {
        if (typeof it[1] === 'number' && it[1] < now - D) upd[`liveChat/lastSent/${it[0]}`] = null;
      }
      await flush(upd);
    }
    if (!outOfTime()) {
      for (const uid of await shallowKeys('dm')) {
        if (outOfTime()) break;
        const upd: Record<string, null> = {};
        for (const friend of await shallowKeys(`dm/${uid}`)) {
          for (const it of await oldChildren(`dm/${uid}/${friend}`, now - RETENTION.dm)) {
            upd[`dm/${uid}/${friend}/${it.key}`] = null;
            out.dm++;
          }
        }
        await flush(upd);
      }
    }

    // 4) old internal ledger markers (resume where the last run stopped)
    if (!outOfTime()) {
      const cursor = String((await db.ref('config/cleanup/ledgerCursor').get()).val() || '');
      const all = (await shallowKeys('users')).sort();
      const todo = all.filter((u) => u > cursor);
      let last = '';
      let finished = true;
      for (const uid of todo) {
        if (outOfTime()) {
          finished = false;
          break;
        }
        const led = (await db.ref(`users/${uid}/ledger`).get()).val() || {};
        const upd: Record<string, null> = {};
        for (const [k, v] of Object.entries<any>(led)) {
          if (num(v?.at) && num(v.at) < now - RETENTION.ledger && k !== 'signup') {
            upd[`users/${uid}/ledger/${k}`] = null;
            out.ledger++;
          }
        }
        await flush(upd);
        last = uid;
      }
      await db.ref('config/cleanup/ledgerCursor').set(finished ? '' : last);
    }

    await db.ref('config/cleanup').update({ at: now, tookMs: Date.now() - started, deleted: out });
    return json(res, 200, { ok: true, deleted: out, tookMs: Date.now() - started });
  } catch (e: any) {
    console.error('[cleanup]', e);
    return json(res, 500, { ok: false, error: String(e?.message || e), deleted: out });
  }
}

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
