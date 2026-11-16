/**
 * Lucky draw – SERVER-SIDE auto draw.
 *
 *   GET|POST /api/lucky/run    Vercel Cron (CRON_SECRET) or the admin → draws every lucky draw whose time has come.
 *
 * Why: the draw used to run only inside the admin panel (browser), so it happened only when the admin opened
 * the Lucky Draw tab. Now the server does it at the set time, even if nobody is online.
 *
 * Same rules as the admin-panel "Draw" button (src/services/payments.ts → adminDrawWinners):
 *   • one random ticket per player, up to `winnersCount` players
 *   • prize = prizePool / winnersCount, paid to the WINNINGS wallet
 *   • winners are saved first and the wallet credit uses the same ledger key (`ldwin-<draw>`),
 *     so a retry / a parallel manual draw can never pay anyone twice.
 * Draws without any ticket are left untouched (admin can edit the time or cancel + refund).
 *
 * Needs FIREBASE_SERVICE_ACCOUNT (and CRON_SECRET for the cron). Self-contained on purpose – see api/zapupi/[action].ts.
 */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';

const DEFAULT_DB_URL = 'https://sahenshaesports05-b3e70-default-rtdb.asia-southeast1.firebasedatabase.app';
const ADMIN_EMAIL = 'sahenshaesports05@gmail.com';
const CLAIM_MS = 3 * 60 * 1000;

const r2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const json = (res: any, status: number, body: object) => res.status(status).setHeader('Cache-Control', 'no-store').json(body);

let ready = false;
let setupError = '';
function setup() {
  if (ready) return;
  if (getApps().length) {
    ready = true;
    return;
  }
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) {
    setupError = 'FIREBASE_SERVICE_ACCOUNT is not set in Vercel environment variables.';
    return;
  }
  try {
    const text = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const sa = JSON.parse(text);
    if (sa.private_key) sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
    initializeApp({ credential: cert(sa), databaseURL: (process.env.FIREBASE_DATABASE_URL || DEFAULT_DB_URL).trim() });
    ready = true;
  } catch (e: any) {
    setupError = `Firebase service account is invalid: ${e?.message || e}`;
  }
}

const stamp = (ms: number) => {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }).formatToParts(new Date(ms));
  const g = (t: string) => p.find((x) => x.type === t)?.value || '';
  return `${g('day')} ${g('month')}, ${g('hour')}:${g('minute')} ${g('dayPeriod').toLowerCase()}`;
};

type Ticket = { id: string; uid: string; name: string };

async function listTickets(drawId: string): Promise<Ticket[]> {
  const val = (await getDatabase().ref(`luckyTickets/${drawId}`).get()).val() || {};
  const out: Ticket[] = [];
  for (const [uid, tickets] of Object.entries<any>(val)) {
    for (const t of Object.values<any>(tickets || {})) {
      if (t?.status === 'ok') out.push({ id: t.id, uid, name: t.name || 'Player' });
    }
  }
  return out;
}

/** credit the WINNINGS wallet exactly once per ledger key */
async function creditWinnings(uid: string, amount: number, key: string): Promise<'ok' | 'already' | 'missing'> {
  let state = 'ok' as 'ok' | 'already' | 'missing';
  const res = await getDatabase().ref(`users/${uid}`).transaction((node: any) => {
    state = 'ok';
    if (node === null || typeof node !== 'object') {
      state = 'missing';
      return node;
    }
    if (node.ledger && node.ledger[key]) {
      state = 'already';
      return;
    }
    node.winningsBalance = r2(num(node.winningsBalance) + amount);
    node.ledger = { ...(node.ledger || {}), [key]: { deposit: 0, winnings: amount, bonus: 0, kind: 'credit', at: Date.now() } };
    return node;
  });
  if (state === 'missing') return 'missing';
  if (state === 'already' || !res.committed) return 'already';
  return 'ok';
}

async function drawOne(draw: any): Promise<{ id: string; title: string; status: string; winners?: string[]; error?: string }> {
  const db = getDatabase();
  const base = { id: String(draw.id), title: String(draw.title || '') };

  // claim – so two cron runs (or a cron + a manual click) never work on the same draw at the same moment
  const now = Date.now();
  const claim = await db.ref(`luckyDraws/${draw.id}/drawClaimAt`).transaction((cur: any) => {
    if (cur && now - num(cur) < CLAIM_MS) return;
    return now;
  });
  if (!claim.committed) return { ...base, status: 'busy' };

  const fresh = (await db.ref(`luckyDraws/${draw.id}`).get()).val();
  if (!fresh || fresh.status !== 'upcoming') return { ...base, status: 'skipped' };

  const tickets = await listTickets(draw.id);
  if (tickets.length === 0) {
    await db.ref(`luckyDraws/${draw.id}/drawClaimAt`).remove().catch(() => {});
    return { ...base, status: 'no-tickets' };
  }

  const winnersCount = Math.max(1, Math.floor(num(fresh.winnersCount) || 1));
  const prize = Math.floor(num(fresh.prizePool) / winnersCount);

  // winners are fixed FIRST – a retry pays the same people
  let winnerUids: string[] = Array.isArray(fresh.winnerUids) ? fresh.winnerUids : fresh.winnerUids ? Object.values(fresh.winnerUids) : [];
  let winnerList: Ticket[];
  if (winnerUids.length) {
    const seen = new Set<string>();
    winnerList = tickets.filter((t) => winnerUids.includes(t.uid) && !seen.has(t.uid) && !!seen.add(t.uid));
  } else {
    const shuffled = [...tickets].sort(() => Math.random() - 0.5);
    const used = new Set<string>();
    winnerList = [];
    for (const t of shuffled) {
      if (winnerList.length >= winnersCount) break;
      if (!used.has(t.uid)) {
        used.add(t.uid);
        winnerList.push(t);
      }
    }
    winnerUids = winnerList.map((w) => w.uid);
    await db.ref(`luckyDraws/${draw.id}`).update({ winnerUids });
  }

  const errors: string[] = [];
  for (const w of winnerList) {
    const r = await creditWinnings(w.uid, prize, `ldwin-${draw.id}`);
    if (r === 'missing') {
      errors.push(`${w.name}: wallet not found`);
      continue;
    }
    if (r === 'ok') {
      const t = Date.now();
      await db.ref(`userTx/${w.uid}/LDW-${draw.id}`).set({ id: `LDW-${draw.id}`, type: 'match_win', title: `Lucky Draw Winner: ${fresh.title}`, amount: prize, isCredit: true, status: 'SUCCESS', referenceId: draw.id, createdAt: t, timestamp: stamp(t) }).catch(() => {});
      await db.ref(`userNotifs/${w.uid}/LDW-${draw.id}`).set({ id: `LDW-${draw.id}`, title: 'You won the Lucky Draw! 🎉', message: `${fresh.title}: ${prize} Coins added to your Winnings wallet.`, type: 'reward', createdAt: t, time: stamp(t) }).catch(() => {});
    }
  }
  if (errors.length) {
    await db.ref(`luckyDraws/${draw.id}/drawClaimAt`).remove().catch(() => {});
    return { ...base, status: 'failed', error: errors.join(' | ') };
  }

  const names = winnerList.map((w) => w.name);
  await db.ref(`luckyDraws/${draw.id}`).update({
    status: 'resulted',
    endTime: 'Declared',
    prizePerWinner: prize,
    winnerName: names[0] || '',
    winnersList: names,
    drawnBy: 'auto',
    drawnAt: Date.now(),
    drawClaimAt: null,
  });
  return { ...base, status: 'drawn', winners: names };
}

async function runDue() {
  const all = (await getDatabase().ref('luckyDraws').get()).val() || {};
  const now = Date.now();
  const due = Object.entries<any>(all)
    .map(([k, d]) => ({ ...d, id: d?.id ?? k }))
    .filter((d) => d && d.status === 'upcoming' && num(d.endAt) > 0 && num(d.endAt) <= now);
  const results = [];
  for (const d of due) {
    try {
      results.push(await drawOne(d));
    } catch (e: any) {
      results.push({ id: String(d.id), title: String(d.title || ''), status: 'failed', error: String(e?.message || e).slice(0, 200) });
    }
  }
  return { checked: Object.keys(all).length, due: due.length, results };
}

async function isAdmin(req: any): Promise<boolean> {
  const m = /^Bearer (.+)$/.exec(String(req.headers.authorization || ''));
  if (!m) return false;
  try {
    const t = await getAuth().verifyIdToken(m[1]);
    return String(t.email || '').toLowerCase() === ADMIN_EMAIL;
  } catch {
    return false;
  }
}

export default async function handler(req: any, res: any) {
  setup();
  if (!ready) return json(res, 503, { ok: false, error: `Lucky draw service is not configured. ${setupError}` });
  const action = String(req.query?.action || '');
  try {
    if (action === 'run') {
      const secret = (process.env.CRON_SECRET || '').trim();
      const authz = String(req.headers.authorization || '');
      const allowed = (!!secret && authz === `Bearer ${secret}`) || (await isAdmin(req));
      if (!allowed) return json(res, 401, { ok: false, error: 'Not allowed.' });
      return json(res, 200, { ok: true, ...(await runDue()) });
    }
    return json(res, 404, { ok: false, error: 'Not found' });
  } catch (e: any) {
    console.error('[lucky]', action, e);
    return json(res, 500, { ok: false, error: 'Could not process this right now.' });
  }
}
