/**
 * Weekly leaderboard – Vercel serverless function (all money moves here, on the server, never in the browser).
 *
 *   POST /api/leaderboard/board    any logged-in player → Top Deposit + Top Withdrawal of the last 7 days (cached 5 min)
 *   GET|POST /api/leaderboard/payout   Vercel Cron (CRON_SECRET) or the admin → pays this week's rewards ONCE
 *
 * Weekly rewards go straight to the winner's DEPOSIT wallet (+ a VIP pass for Rank 1), every Sunday at midnight (IST).
 * The cron in vercel.json runs at 18:30 UTC on Sunday = 00:00 IST.
 *
 * RULES (all editable in the database at config/leaderboard – the defaults below are used when it is empty):
 *   • WEEKLY LEADERBOARD (ranked by this week's match earnings)
 *       only players who reached the minimum EARNING get a prize:  normal player ≥ 400, Coins  VIP player ≥ 300. Coins
 *       Players below the minimum get nothing – the prize ranks go to the next eligible players.
 *       eligibilityBy: "total" (default) = lifetime match earnings count  |  "weekly" = this week's earnings only
 *   • TOP DEPOSIT      – most money deposited (approved) in the last 7 days  → prizes for the top 3
 *   • TOP WITHDRAWAL   – most money withdrawn (paid) in the last 7 days      → prizes for the top 3
 *
 * Safe to run any number of times: a week is locked in leaderboardPayouts/<week> and every wallet credit carries
 * its own ledger key, so nobody can be paid twice. Banned players never receive prizes.
 *
 * Needs the same Vercel environment variable as the other api routes: FIREBASE_SERVICE_ACCOUNT (and CRON_SECRET for the cron).
 * Self-contained on purpose (no relative imports) – see api/zapupi/[action].ts.
 */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';

const DEFAULT_DB_URL = 'https://sahenshaesports05-b3e70-default-rtdb.asia-southeast1.firebasedatabase.app';
const ADMIN_EMAIL = 'sahenshaesports05@gmail.com';
const DAY = 24 * 3600 * 1000;
const WEEK = 7 * DAY;
const IST_OFFSET = 5.5 * 3600 * 1000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const BOARD_SIZE = 20;

const DEFAULTS = {
  enabled: true,
  minEarning: 400,
  vipMinEarning: 300,
  eligibilityBy: 'total' as 'total' | 'weekly',
  weeklyPrizes: [100, 50, 30, 10, 10, 10, 10, 10, 10, 10],
  rank1VipDays: 7,
  depositPrizes: [30, 20, 10],
  withdrawPrizes: [30, 20, 10],
};
type Cfg = typeof DEFAULTS;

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

/* ------------------------------ config ------------------------------ */
const prizeList = (v: unknown, fallback: number[]): number[] => {
  const arr = Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v as object) : null;
  if (!arr) return fallback;
  const out = arr.map((x) => r2(num(x))).filter((x) => x >= 0);
  return out.length ? out : fallback;
};
async function readConfig(): Promise<Cfg> {
  const c = (await getDatabase().ref('config/leaderboard').get()).val() || {};
  return {
    enabled: c.enabled !== false,
    minEarning: c.minEarning !== undefined ? Math.max(0, num(c.minEarning)) : DEFAULTS.minEarning,
    vipMinEarning: c.vipMinEarning !== undefined ? Math.max(0, num(c.vipMinEarning)) : DEFAULTS.vipMinEarning,
    eligibilityBy: c.eligibilityBy === 'weekly' ? 'weekly' : 'total',
    weeklyPrizes: prizeList(c.weeklyPrizes, DEFAULTS.weeklyPrizes),
    rank1VipDays: c.rank1VipDays !== undefined ? Math.max(0, Math.floor(num(c.rank1VipDays))) : DEFAULTS.rank1VipDays,
    depositPrizes: prizeList(c.depositPrizes, DEFAULTS.depositPrizes),
    withdrawPrizes: prizeList(c.withdrawPrizes, DEFAULTS.withdrawPrizes),
  };
}

/* ------------------------------ data ------------------------------ */
type Row = { uid: string; name: string; value: number };

/** match prize money per player: this week + lifetime (same numbers the Hall of Fame shows) */
async function matchEarnings(since: number) {
  const weekly = new Map<string, number>();
  const total = new Map<string, number>();
  const names = new Map<string, string>();
  const snap = await getDatabase().ref('matches').get();
  for (const m of Object.values<any>(snap.val() || {})) {
    if (!m || m.status !== 'results' || !m.results) continue;
    const rows: any[] = Array.isArray(m.results) ? m.results : Object.values(m.results);
    const when = num(m.resultsAt) || num(m.startAt) || 0;
    for (const r of rows) {
      if (!r || !r.uid) continue;
      const prize = num(r.prize);
      if (prize <= 0) continue;
      total.set(r.uid, r2((total.get(r.uid) || 0) + prize));
      if (when >= since) weekly.set(r.uid, r2((weekly.get(r.uid) || 0) + prize));
      if (r.inGameName) names.set(r.uid, String(r.inGameName));
    }
  }
  // matches that were deleted from the admin panel keep counting (permanent archive)
  for (const a of Object.values<any>((await getDatabase().ref('matchArchive').get()).val() || {})) {
    const when = num(a?.when);
    for (const r of (Array.isArray(a?.rows) ? a.rows : Object.values(a?.rows || {})) as any[]) {
      if (!r || !r.uid) continue;
      const prize = num(r.prize);
      if (prize <= 0) continue;
      total.set(r.uid, r2((total.get(r.uid) || 0) + prize));
      if (when >= since) weekly.set(r.uid, r2((weekly.get(r.uid) || 0) + prize));
      if (r.name && !names.has(r.uid)) names.set(r.uid, String(r.name));
    }
  }
  return { weekly, total, names };
}

/** approved deposits and paid withdrawals since `since` (ms), summed per player */
async function moneyMoves(since: number) {
  const db = getDatabase();
  const [depSnap, wdSnap] = await Promise.all([db.ref('depositRequests').get(), db.ref('withdrawals').get()]);
  const dep = new Map<string, number>();
  const wd = new Map<string, number>();
  for (const [uid, per] of Object.entries<any>(depSnap.val() || {})) {
    for (const d of Object.values<any>(per || {})) {
      if (!d || d.status !== 'approved') continue;
      if ((num(d.resolvedAt) || num(d.createdAt)) < since) continue;
      const amt = num(d.paidAmount) > 0 ? num(d.paidAmount) : num(d.amount);
      if (amt > 0) dep.set(uid, r2((dep.get(uid) || 0) + amt));
    }
  }
  for (const [uid, per] of Object.entries<any>(wdSnap.val() || {})) {
    for (const w of Object.values<any>(per || {})) {
      if (!w || w.status !== 'paid') continue;
      if ((num(w.resolvedAt) || num(w.createdAt)) < since) continue;
      if (num(w.amount) > 0) wd.set(uid, r2((wd.get(uid) || 0) + num(w.amount)));
    }
  }
  return { dep, wd };
}

async function nameOf(uid: string, fallback = 'Player'): Promise<string> {
  const n = (await getDatabase().ref(`users/${uid}/profile/name`).get()).val();
  return String(n || fallback).slice(0, 24);
}

async function topRows(map: Map<string, number>, limit: number): Promise<Row[]> {
  const ranked = [...map.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, limit);
  return Promise.all(ranked.map(async ([uid, value]) => ({ uid, value, name: await nameOf(uid) })));
}

async function bannedSet(): Promise<Set<string>> {
  const s = (await getDatabase().ref('bans').get()).val() || {};
  return new Set(Object.keys(s));
}

/* ------------------------------ wallet ------------------------------ */
async function logTx(uid: string, id: string, title: string, amount: number) {
  const t = Date.now();
  await getDatabase().ref(`userTx/${uid}/${id}`).set({ id, type: 'bonus', title, amount, isCredit: true, status: 'SUCCESS', referenceId: id, createdAt: t, timestamp: stamp(t) });
}
async function notify(uid: string, id: string, title: string, message: string) {
  const t = Date.now();
  await getDatabase().ref(`userNotifs/${uid}/${id}`).set({ id, title, message, type: 'reward', createdAt: t, time: stamp(t) });
}
async function syncPublic(uid: string) {
  const db = getDatabase();
  const p = (await db.ref(`users/${uid}/profile`).get()).val() || {};
  const avatar = typeof p.avatarUrl === 'string' && p.avatarUrl.length > 0 && p.avatarUrl.length < 2000 ? p.avatarUrl : null;
  await db.ref(`publicProfiles/${uid}`).set({ avatarUrl: avatar, isVip: p.isVip === true, vipDaysLeft: num(p.vipDaysLeft), vipUntil: num(p.vipUntil) || null });
}

/** Adds the prize to the DEPOSIT wallet (and optionally VIP days) exactly once per ledger key. */
async function reward(uid: string, amount: number, vipDays: number, key: string): Promise<'ok' | 'already' | 'missing'> {
  let state = 'ok' as 'ok' | 'already' | 'missing';
  const now = Date.now();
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
    node.depositBalance = r2(num(node.depositBalance) + amount);
    if (vipDays > 0) {
      const profile = node.profile || {};
      const currentEnd = profile.isVip === true && num(profile.vipUntil) > now ? num(profile.vipUntil) : now;
      const until = currentEnd + vipDays * DAY;
      profile.isVip = true;
      profile.vipUntil = until;
      profile.vipDaysLeft = Math.max(1, Math.ceil((until - now) / DAY));
      node.profile = profile;
    }
    node.ledger = { ...(node.ledger || {}), [key]: { deposit: amount, winnings: 0, bonus: 0, kind: 'reward', at: now } };
    return node;
  });
  if (state === 'missing') return 'missing';
  if (state === 'already' || !res.committed) return 'already';
  return 'ok';
}

/* ------------------------------ board (display) ------------------------------ */
async function board() {
  const db = getDatabase();
  const cached = (await db.ref('leaderboardCache/current').get()).val();
  if (cached && Date.now() - num(cached.at) < CACHE_TTL_MS) return cached;
  const since = Date.now() - WEEK;
  const { dep, wd } = await moneyMoves(since);
  const out = { at: Date.now(), since, deposit: await topRows(dep, BOARD_SIZE), withdrawal: await topRows(wd, BOARD_SIZE) };
  await db.ref('leaderboardCache/current').set(out).catch(() => {});
  return out;
}

/* ------------------------------ weekly payout ------------------------------ */
async function payout(now: number) {
  const db = getDatabase();
  const cfg = await readConfig();
  if (!cfg.enabled) return { status: 200, body: { ok: true, skipped: 'Weekly rewards are switched off in config/leaderboard.' } };

  const week = `w${Math.floor((now + IST_OFFSET) / WEEK)}`;
  const lock = await db.ref(`leaderboardPayouts/${week}`).transaction((cur: any) => {
    if (cur && cur.status === 'done') return;
    if (cur && cur.status === 'running' && now - num(cur.startedAt) < 5 * 60 * 1000) return;
    return { ...(cur || {}), status: 'running', startedAt: now };
  });
  if (!lock.committed) return { status: 200, body: { ok: true, skipped: 'This week was already paid (or is being paid right now).', week } };

  const since = now - WEEK;
  const banned = await bannedSet();
  const paid: { board: string; rank: number; uid: string; name: string; amount: number; vipDays?: number }[] = [];
  const problems: string[] = [];

  const give = async (boardName: 'weekly' | 'deposit' | 'withdrawal', rank: number, uid: string, name: string, amount: number, vipDays: number, label: string, why: string) => {
    if (!(amount > 0) && !(vipDays > 0)) return;
    const key = `lb-${week}-${boardName}-${rank}`;
    const r = await reward(uid, r2(amount), vipDays, key);
    if (r === 'missing') {
      problems.push(`${boardName} #${rank}: wallet of ${uid} not found`);
      return;
    }
    if (r === 'ok') {
      const id = `LB-${week}-${boardName}-${rank}`;
      await logTx(uid, id, `${label} reward (Rank ${rank})`, r2(amount)).catch(() => {});
      await notify(uid, id, `${label} Reward 🏆`, `You finished Rank ${rank} on the ${label}! ${r2(amount)} Coins was added to your Deposit wallet${vipDays > 0 ? ` and your VIP pass was extended by ${vipDays} days 👑` : ''}. ${why}`).catch(() => {});
      if (vipDays > 0) await syncPublic(uid).catch(() => {});
    }
    paid.push({ board: boardName, rank, uid, name, amount: r2(amount), ...(vipDays > 0 ? { vipDays } : {}) });
  };

  try {
    // 1) weekly leaderboard – minimum earning rule
    const { weekly, total, names } = await matchEarnings(since);
    const candidates = [...weekly.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 80);
    let rank = 0;
    for (const [uid, earnedWeek] of candidates) {
      if (rank >= cfg.weeklyPrizes.length) break;
      if (banned.has(uid)) continue;
      const profile = (await db.ref(`users/${uid}/profile`).get()).val() || {};
      const vip = profile.isVip === true && num(profile.vipUntil) > now;
      const need = vip ? cfg.vipMinEarning : cfg.minEarning;
      const counted = cfg.eligibilityBy === 'weekly' ? earnedWeek : total.get(uid) || 0;
      if (counted + 1e-9 < need) continue; // below the minimum → no prize, the next player moves up
      rank += 1;
      await give('weekly', rank, uid, String(profile.name || names.get(uid) || 'Player'), cfg.weeklyPrizes[rank - 1], rank === 1 ? cfg.rank1VipDays : 0, 'Weekly Leaderboard', `(You reached the minimum earning of ${need} Coins.)`);
    }

    // 2) top deposit / top withdrawal of the same 7 days
    const { dep, wd } = await moneyMoves(since);
    for (const [map, prizes, boardName, label] of [
      [dep, cfg.depositPrizes, 'deposit', 'Top Deposit'],
      [wd, cfg.withdrawPrizes, 'withdrawal', 'Top Withdrawal'],
    ] as [Map<string, number>, number[], 'deposit' | 'withdrawal', string][]) {
      const rows = (await topRows(map, 30)).filter((r) => !banned.has(r.uid));
      for (let i = 0; i < Math.min(prizes.length, rows.length); i++) {
        await give(boardName, i + 1, rows[i].uid, rows[i].name, prizes[i], 0, label, `(${rows[i].value} Coins this week.)`);
      }
    }

    const summary = { status: problems.length ? 'partial' : 'done', doneAt: Date.now(), since, count: paid.length, total: r2(paid.reduce((a, p) => a + p.amount, 0)), winners: paid, problems };
    await db.ref(`leaderboardPayouts/${week}`).update(summary);
    return { status: 200, body: { ok: true, week, paid: paid.length, total: summary.total, problems } };
  } catch (e: any) {
    await db.ref(`leaderboardPayouts/${week}`).update({ status: 'failed', error: String(e?.message || e).slice(0, 300), at: Date.now() }).catch(() => {});
    throw e;
  }
}

/* ------------------------------ permanent match archive ------------------------------ */
/**
 * Hall of Fame / leaderboard numbers are built from declared match results. When an admin deletes a RESULT match,
 * its result rows are first copied to  matchArchive/<matchId>  (same write as the delete = nothing is ever lost),
 * so wins, matches played and earnings stay on the leaderboard forever.
 */
async function canManage(who: { uid: string; email: string }, gameId: string): Promise<boolean> {
  if (who.email === ADMIN_EMAIL) return true;
  const db = getDatabase();
  const active = (await db.ref(`staff/${who.uid}/active`).get()).val() === true;
  if (!active) return false;
  return (await db.ref(`staff/${who.uid}/cats/${gameId}`).get()).val() === true;
}

async function deleteMatches(who: { uid: string; email: string }, ids: string[]) {
  const db = getDatabase();
  let deleted = 0;
  let archived = 0;
  const skipped: string[] = [];
  for (const id of ids.slice(0, 200)) {
    if (!id || /[.#$\[\]/]/.test(id)) continue;
    const m = (await db.ref(`matches/${id}`).get()).val();
    if (!m) continue;
    if (!(await canManage(who, String(m.gameId || '')))) {
      skipped.push(`${m.title || id}: not allowed`);
      continue;
    }
    if (m.status !== 'results' && m.status !== 'cancelled') {
      skipped.push(`${m.title || id}: not finished`);
      continue;
    }
    const patch: Record<string, any> = { [`matches/${id}`]: null, [`matchRooms/${id}`]: null };
    if (m.status === 'results' && m.results) {
      const rows: any[] = Array.isArray(m.results) ? m.results : Object.values(m.results);
      patch[`matchArchive/${id}`] = {
        id,
        gameId: String(m.gameId || ''),
        title: String(m.title || ''),
        when: num(m.resultsAt) || num(m.startAt) || 0,
        archivedAt: Date.now(),
        source: 'delete',
        rows: rows.filter((r) => r && r.uid).map((r) => ({ uid: String(r.uid), name: String(r.inGameName || 'Player'), prize: r2(num(r.prize)), kills: num(r.kills), rank: num(r.rank) })),
      };
      archived += 1;
    }
    await db.ref().update(patch); // ONE atomic write: archive + delete
    deleted += 1;
  }
  return { deleted, archived, skipped };
}

/** everything archived, summed per player (weekly = last 7 days) */
async function archiveStats(now: number) {
  const map = new Map<string, { uid: string; name: string; matches: number; wins: number; earned: number; weekly: number }>();
  const since = now - WEEK;
  for (const a of Object.values<any>((await getDatabase().ref('matchArchive').get()).val() || {})) {
    const when = num(a?.when);
    for (const r of (Array.isArray(a?.rows) ? a.rows : Object.values(a?.rows || {})) as any[]) {
      if (!r || !r.uid) continue;
      const row = map.get(r.uid) || { uid: String(r.uid), name: String(r.name || 'Player'), matches: 0, wins: 0, earned: 0, weekly: 0 };
      const prize = num(r.prize);
      row.matches += 1;
      if (prize > 0) row.wins += 1;
      row.earned = r2(row.earned + prize);
      if (when >= since) row.weekly = r2(row.weekly + prize);
      if (r.name) row.name = String(r.name);
      map.set(row.uid, row);
    }
  }
  return [...map.values()];
}

/**
 * RESTORE: matches that were already deleted (before the archive existed) still have their player records in
 * matchParticipants/<matchId>/<uid> (status "settled", prize, kills, rank). Rebuild the archive from them.
 */
async function restoreArchive() {
  const db = getDatabase();
  const existing = (await db.ref('matches').get()).val() || {};
  const archived = (await db.ref('matchArchive').get()).val() || {};
  const parts = (await db.ref('matchParticipants').get()).val() || {};
  let restored = 0;
  let rows = 0;
  const patch: Record<string, any> = {};
  for (const [mid, plist] of Object.entries<any>(parts)) {
    if (existing[mid] || archived[mid]) continue;
    const settled = Object.entries<any>(plist || {}).filter(([, p]) => p && p.status === 'settled');
    if (!settled.length) continue;
    patch[`matchArchive/${mid}`] = {
      id: mid,
      gameId: '',
      title: '',
      when: 0, // unknown – counted in totals / Most Matches / Top Earnings, not in "this week"
      archivedAt: Date.now(),
      source: 'restored',
      rows: settled.map(([uid, p]) => ({ uid, name: String(p.inGameName || p.name || 'Player'), prize: r2(num(p.prize)), kills: num(p.kills), rank: num(p.rank) })),
    };
    restored += 1;
    rows += settled.length;
    if (Object.keys(patch).length >= 200) {
      await db.ref().update(patch);
      for (const k of Object.keys(patch)) delete patch[k];
    }
  }
  if (Object.keys(patch).length) await db.ref().update(patch);
  return { restored, rows };
}

/* ------------------------------ http ------------------------------ */
async function verifyUser(req: any): Promise<{ uid: string; email: string } | null> {
  const m = /^Bearer (.+)$/.exec(String(req.headers.authorization || ''));
  if (!m) return null;
  try {
    const t = await getAuth().verifyIdToken(m[1]);
    return { uid: t.uid, email: String(t.email || '').toLowerCase() };
  } catch {
    return null;
  }
}

export default async function handler(req: any, res: any) {
  setup();
  if (!ready) return json(res, 503, { ok: false, error: `Leaderboard service is not configured. ${setupError}` });
  const action = String(req.query?.action || '');
  try {
    if (action === 'payout') {
      const authz = String(req.headers.authorization || '');
      const secret = (process.env.CRON_SECRET || '').trim();
      let allowed = !!secret && authz === `Bearer ${secret}`;
      if (!allowed) allowed = (await verifyUser(req))?.email === ADMIN_EMAIL;
      if (!allowed) return json(res, 401, { ok: false, error: 'Not allowed.' });
      const r = await payout(Date.now());
      return json(res, r.status, r.body);
    }
    if (action === 'deletematches') {
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST.' });
      const who = await verifyUser(req);
      if (!who) return json(res, 401, { ok: false, error: 'Session expired. Please login again.' });
      const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((x: any) => String(x)) : [];
      if (!ids.length) return json(res, 400, { ok: false, error: 'No matches selected.' });
      return json(res, 200, { ok: true, ...(await deleteMatches(who, ids)) });
    }
    if (action === 'archive') {
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST.' });
      const who = await verifyUser(req);
      if (!who) return json(res, 401, { ok: false, error: 'Session expired. Please login again.' });
      return json(res, 200, { ok: true, players: await archiveStats(Date.now()) });
    }
    if (action === 'restore') {
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST.' });
      const who = await verifyUser(req);
      if (who?.email !== ADMIN_EMAIL) return json(res, 401, { ok: false, error: 'Only the admin can restore.' });
      return json(res, 200, { ok: true, ...(await restoreArchive()) });
    }
    if (action === 'board') {
      if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST.' });
      const who = await verifyUser(req);
      if (!who) return json(res, 401, { ok: false, error: 'Session expired. Please login again.' });
      const b = await board();
      return json(res, 200, { ok: true, at: b.at, since: b.since, deposit: b.deposit || [], withdrawal: b.withdrawal || [] });
    }
    return json(res, 404, { ok: false, error: 'Not found' });
  } catch (e: any) {
    console.error('[leaderboard]', action, e);
    return json(res, 500, { ok: false, error: 'Could not process this right now. Please try again.' });
  }
}
