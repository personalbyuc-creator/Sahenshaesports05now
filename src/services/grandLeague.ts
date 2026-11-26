/**
 * SAHENSHA GRAND LEAGUE – multi-stage championship (Solo / Duo / Squad).
 * Data lives at `crazyChampionships/<id>` (path kept from the first version so the database rules stay the same).
 *
 * Money rules
 *  - Entry fee (0 = FREE) is paid once, when joining. Qualified players get a FREE entry to every next stage.
 *  - Cash prize only for the Grand Finale: 1st = prize1, 2nd = prize2 (paid to the Winnings wallet).
 *  - Stages 1..N-1: no cash, only bonus XP (default +25) every time a player advances.
 */
import { ref, runTransaction, update, remove, get, set } from 'firebase/database';
import { db } from '../config/firebase';
import { r2, num } from '../utils/format';
import { debitWallet, creditAlloc, creditWallet, readLedgerAlloc, logTx, logBonus, getBonusPct, friendlyError } from './wallet';
import { notifyUser } from './notify';
import { pushToUsers } from './push';
import type { OpResult } from './wallet';

export type GLMode = 'solo' | 'duo' | 'squad';
export type StageGame = 'BR Full Map' | 'Clash Squad';

export interface GLStage {
  name: string;
  /** players (solo) or teams (duo / squad) that play this stage */
  players: number;
  /** how many go to the next stage (in the finale: 1 winner) */
  qualify: number;
  game: StageGame;
  /** mega league first stage only: room groups of 48 */
  groups?: number;
  perGroup?: number;
  /** when this stage is played (stage 1 uses the championship start time) */
  startAt?: number;
  /** scheduled -> live (registration for the stage closes) -> done (everybody not advanced is out) */
  status?: 'scheduled' | 'live' | 'done';
}
export interface GLSlot { uid: string; name: string; members?: string; round?: number; bonusXp?: number; joinedAt?: number }
/** room record players read: glRooms/<id>/<roomKey> */
export interface GLRoom { stage: number; group?: string; roomId: string; roomPass: string; liveUrl?: string; releasedAt?: number }
export interface GrandLeague {
  id: string;
  mode: GLMode;
  title?: string;
  startAt?: number;
  totalSlots?: number;
  entryFee?: number;
  prize1?: number;
  prize2?: number;
  bonusXp?: number;
  stages?: GLStage[];
  status?: 'open' | 'started' | 'ended' | 'cancelled';
  winner?: string;
  winnerUid?: string;
  runnerUp?: string;
  runnerUpUid?: string;
  /** Fan Prediction (Grand Finale): admin ON/OFF + reward coins (10 or 20) */
  pred?: { enabled?: boolean; reward?: number; result?: { winnerUid: string; rewarded: number; reward: number } };
  slots?: Record<string, GLSlot>;
  banned?: Record<string, boolean>;
  /** per player: highest stage reached (+ room group) – used by the database rules for the room ID / password */
  qual?: Record<string, { round: number; slot: number; group?: string }>;
}

export const DEFAULT_BONUS_XP = 25;
export const teamSize = (m: GLMode) => (m === 'solo' ? 1 : m === 'duo' ? 2 : 4);
/** one BR room holds 48 players: 48 solo, 24 duo teams, 12 squad teams */
export const groupSize = (m: GLMode) => 48 / teamSize(m);
export const totalsOf = (m: GLMode): number[] => (m === 'solo' ? [48, 96, 144] : m === 'duo' ? [24, 48, 72] : [12, 24, 36]);
export const unitOf = (m: GLMode) => (m === 'solo' ? 'Players' : 'Teams');
export const versus = (m: GLMode) => (m === 'solo' ? '1v1' : m === 'duo' ? '2v2' : '4v4');
export const winnerLabel = (m: GLMode) => (m === 'solo' ? '1 Solo Emperor' : m === 'duo' ? '1 Duo Champion Team' : '1 Squad Champion Team');

/**
 * Default stages per mode (admin can change everything).
 *  SOLO : 48 -> 24 -> 12 -> 2 -> 1      DUO : 24 -> 14 -> 8 -> 2 -> 1      SQUAD : 12 -> 6 -> 3 -> 2 -> 1
 * More than one room (96 / 144 solo, 48 / 72 duo, 24 / 36 squad): a first "Mega Auditions" stage is added; every room (group)
 * sends the same number of players to the normal first stage.
 */
export function defaultStages(total: number, mode: GLMode = 'solo'): GLStage[] {
  const c = mode === 'solo' ? [48, 24, 12] : mode === 'duo' ? [24, 14, 8] : [12, 6, 3];
  const core: GLStage[] = [
    { name: 'Battle Qualifiers', players: c[0], qualify: c[1], game: 'BR Full Map' },
    { name: 'Royal Quarter-Final', players: c[1], qualify: c[2], game: 'BR Full Map' },
    { name: 'Super Semi-Final', players: c[2], qualify: 2, game: 'BR Full Map' },
    { name: 'Clash Squad Grand Finale', players: 2, qualify: 1, game: 'Clash Squad' },
  ];
  const size = groupSize(mode);
  if (total > size) {
    const groups = Math.ceil(total / size);
    const perGroup = Math.max(1, Math.floor(c[0] / groups));
    return [{ name: 'Mega Auditions', players: total, qualify: groups * perGroup, game: 'BR Full Map', groups, perGroup }, ...core];
  }
  return core;
}

export const stagesOf = (c: Pick<GrandLeague, 'stages' | 'totalSlots' | 'mode'>): GLStage[] => (c.stages && c.stages.length ? c.stages : defaultStages(c.totalSlots || 48, c.mode || 'solo'));
export const stageStart = (c: Pick<GrandLeague, 'stages' | 'startAt'>, i: number): number | undefined => (i === 0 ? c.startAt : c.stages?.[i]?.startAt);

/** "1v1 Clash Squad (Top 2)" / "BR Full Map" */
export const stageSub = (s: GLStage, mode: GLMode, last: boolean): string => {
  const unit = unitOf(mode).toLowerCase();
  if (s.groups && s.groups > 1) return `${s.players} ${unit} • ${s.groups} rooms • ${s.game}`;
  if (last) return s.game === 'Clash Squad' ? `${versus(mode)} Clash Squad (Top ${s.players})` : `${s.game} (Top ${s.players})`;
  return `${s.players} ${unit} • ${s.game}`;
};
export const stageChip = (s: GLStage, nextIsFinale: boolean): string => (s.groups && s.groups > 1 ? `${s.perGroup} per room\nAdvance` : `Top ${s.qualify}\n${nextIsFinale ? 'Qualify' : 'Advance'}`);
/** room group letter of a slot number (A, B, C …) */
export const groupOf = (slotNo: number, mode: GLMode = 'solo') => String.fromCharCode(64 + Math.ceil(slotNo / groupSize(mode)));
/** key of a room record: s2 (stage 2) or s1gA (stage 1, group A) */
export const roomKey = (stageNo: number, group?: string) => `s${stageNo}${group ? `g${group}` : ''}`;

export const fmtMoney = (n?: number) => `₹${Math.round(num(n) * 100) / 100}`;
export const entryText = (c: Pick<GrandLeague, 'entryFee'>) => (num(c.entryFee) > 0 ? `${fmtMoney(c.entryFee)}` : 'FREE');
/** Total cash prize pool (1st + 2nd), e.g. "₹400". */
export const totalPrize = (c: Pick<GrandLeague, 'prize1' | 'prize2'>) => Math.round((num(c.prize1) + num(c.prize2)) * 100) / 100;
export const prizeText = (c: Pick<GrandLeague, 'prize1' | 'prize2'>) => (totalPrize(c) > 0 ? fmtMoney(totalPrize(c)) : 'TBA');

const payKey = (cid: string, uid: string) => `gl-${cid}-${uid}`;
const cleanName = (v: string) => v.replace(/\s+/g, ' ').trim();

/** Tell players: in-app notification (always) + phone push (best effort). */
async function tell(uids: string[], title: string, message: string, idPrefix: string): Promise<void> {
  const list = Array.from(new Set(uids.filter(Boolean)));
  await Promise.all(list.map((u) => notifyUser(u, title, message, 'match', `${idPrefix}-${u}`)));
  if (list.length) void pushToUsers(list, title, message);
}

/** Names typed in the join form: solo = 1 name, duo = team name + 2 players, squad = team name + 4 players. */
export function validateJoinNames(mode: GLMode, team: string, players: string[]): string | null {
  const need = teamSize(mode);
  const ps = players.map(cleanName);
  if (ps.length < need || ps.slice(0, need).some((p) => p.length < 2 || p.length > 30)) return mode === 'solo' ? 'Enter your in-game name (2–30 letters).' : `Enter all ${need} players' in-game names (2–30 letters each).`;
  const low = ps.slice(0, need).map((p) => p.toLowerCase());
  if (new Set(low).size !== low.length) return 'Every player needs a different name.';
  if (mode !== 'solo' && (cleanName(team).length < 2 || cleanName(team).length > 30)) return 'Enter a team name (2–30 letters).';
  return null;
}

/** Join: pay first (if paid entry), take the first free slot, then register the player for stage 1. */
export async function joinGrandLeague(c: GrandLeague, uid: string, input: { team: string; players: string[] }): Promise<OpResult<{ slot: number }>> {
  try {
    const err = validateJoinNames(c.mode, input.team, input.players);
    if (err) return { ok: false, error: err };
    const total = c.totalSlots || 48;
    const slots = c.slots || {};
    if (c.status !== 'open') return { ok: false, error: 'Registration is closed.' };
    if (c.startAt && c.startAt <= Date.now()) return { ok: false, error: 'This championship has already started.' };
    if (Object.values(slots).some((s) => s?.uid === uid)) return { ok: false, error: 'You have already joined.' };
    if (c.banned?.[uid]) return { ok: false, error: 'You cannot join this championship.' };
    if (Object.keys(slots).length >= total) return { ok: false, error: 'All slots are full.' };
    const need = teamSize(c.mode);
    const players = input.players.slice(0, need).map(cleanName);
    const entry: GLSlot = c.mode === 'solo'
      ? { uid, name: players[0], round: 1, joinedAt: Date.now() }
      : { uid, name: cleanName(input.team), members: players.join(', ').slice(0, 150), round: 1, joinedAt: Date.now() };
    const fee = r2(num(c.entryFee));
    const key = payKey(c.id, uid);

    if (fee > 0) {
      const paid = await debitWallet(uid, fee, key, { bonusPct: await getBonusPct() });
      if (!paid.ok) return { ok: false, error: paid.error || 'Not enough balance.' };
      await logTx(uid, { id: `JOIN-${key}`, type: 'match_fee', title: `Joined: ${c.title || 'Grand League'}`, amount: fee, isCredit: false, referenceId: `GL-${c.id}` });
      if (paid.alloc && paid.alloc.bonus > 0) await logBonus(uid, { id: `BN-${key}`, kind: 'used', source: 'match_entry', amount: paid.alloc.bonus, title: `Used for entry: ${c.title || 'Grand League'}` });
    }
    for (let n = 1; n <= total; n++) {
      if (slots[String(n)]) continue;
      const tx = await runTransaction(ref(db, `crazyChampionships/${c.id}/slots/${n}`), (cur) => (cur ? undefined : entry));
      if (!tx.committed) continue;
      const hasGroups = (stagesOf(c)[0]?.groups || 0) > 1;
      try {
        await set(ref(db, `crazyChampionships/${c.id}/qual/${uid}`), { round: 1, slot: n, ...(hasGroups ? { group: groupOf(n, c.mode) } : {}) });
        await set(ref(db, `glConfirm/${c.id}/${uid}`), 1); // stage 1 needs no extra button
      } catch (e) {
        await remove(ref(db, `crazyChampionships/${c.id}/slots/${n}`)).catch(() => {});
        if (fee > 0) await refundEntry(c, uid, 'could not finish joining').catch(() => {});
        return { ok: false, error: friendlyError(e) };
      }
      return { ok: true, slot: n };
    }
    if (fee > 0) await refundEntry(c, uid, 'Slots were full');
    return { ok: false, error: 'All slots are full.' };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Qualified player taps “JOIN STAGE n” (free). Needed before the room ID / password of that stage is shown. */
export async function confirmStage(c: GrandLeague, uid: string, stageNo: number): Promise<OpResult> {
  try {
    const st = stagesOf(c)[stageNo - 1];
    if (!st) return { ok: false, error: 'Stage not found.' };
    if (st.status === 'live' || st.status === 'done') return { ok: false, error: 'Registration for this stage is closed.' };
    await set(ref(db, `glConfirm/${c.id}/${uid}`), stageNo);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Give the entry fee back to the same wallets it was taken from (safe to call twice). */
export async function refundEntry(c: Pick<GrandLeague, 'id' | 'title'>, uid: string, reason: string): Promise<number> {
  const key = payKey(c.id, uid);
  const alloc = await readLedgerAlloc(uid, key);
  if (!alloc) return 0;
  const total = r2(alloc.bonus + alloc.deposit + alloc.winnings);
  if (!(total > 0)) return 0;
  const r = await creditAlloc(uid, alloc, `refund-${key}`);
  if (!r.ok) throw new Error(r.error || 'Refund failed');
  await logTx(uid, { id: `REFUND-${key}`, type: 'match_refund', title: `Refund: ${c.title || 'Grand League'} (${reason})`, amount: total, isCredit: true, referenceId: `GL-${c.id}` });
  if (alloc.bonus > 0) await logBonus(uid, { id: `BN-REFUND-${key}`, kind: 'refund', source: 'match_refund', amount: alloc.bonus, title: `Bonus returned: ${c.title || 'Grand League'}` });
  return total;
}

/* ------------------------------ admin actions ------------------------------ */

export async function glRemovePlayer(c: GrandLeague, slotNo: string, s: GLSlot): Promise<number> {
  const refunded = await refundEntry(c, s.uid, 'removed by admin');
  const up: Record<string, unknown> = {
    [`crazyChampionships/${c.id}/slots/${slotNo}`]: null,
    [`crazyChampionships/${c.id}/qual/${s.uid}`]: null,
    [`glConfirm/${c.id}/${s.uid}`]: null,
  };
  if (num(c.entryFee) > 0) up[`crazyChampionships/${c.id}/banned/${s.uid}`] = true; // a refunded player cannot re-join for free
  await update(ref(db), up);
  return refunded;
}

export async function glCancel(c: GrandLeague): Promise<number> {
  let total = 0;
  for (const s of Object.values(c.slots || {})) if (s?.uid && c.status !== 'ended') total += await refundEntry(c, s.uid, 'championship cancelled');
  await update(ref(db, `crazyChampionships/${c.id}`), { status: 'cancelled' });
  await tell(Object.values(c.slots || {}).map((s) => s.uid), 'Grand League cancelled', `${c.title || 'Grand League'} was cancelled.${num(c.entryFee) > 0 ? ' Your entry fee was refunded.' : ''}`, `GLX-${c.id}`);
  return total;
}

export async function glDelete(c: GrandLeague): Promise<void> {
  if (c.status !== 'ended' && c.status !== 'cancelled') for (const s of Object.values(c.slots || {})) if (s?.uid) await refundEntry(c, s.uid, 'championship deleted');
  await update(ref(db), { [`crazyChampionships/${c.id}`]: null, [`glRooms/${c.id}`]: null, [`glConfirm/${c.id}`]: null });
}

/** Move one player / team a stage forward (+bonus XP) or back (takes the XP back). Used for corrections. */
export async function glMove(c: GrandLeague, slotNo: string, s: GLSlot, dir: 1 | -1): Promise<string> {
  const max = stagesOf(c).length;
  const cur = s.round || 1;
  const next = cur + dir;
  if (next < 1 || next > max) throw new Error(dir > 0 ? 'Already in the Grand Finale.' : 'Already in stage 1.');
  const xp = Math.max(0, num(c.bonusXp ?? DEFAULT_BONUS_XP));
  const bonus = Math.max(0, num(s.bonusXp) + dir * xp);
  const up: Record<string, unknown> = {
    [`crazyChampionships/${c.id}/slots/${slotNo}/round`]: next,
    [`crazyChampionships/${c.id}/slots/${slotNo}/bonusXp`]: bonus,
    [`crazyChampionships/${c.id}/qual/${s.uid}/round`]: next,
  };
  if (dir < 0) {
    const conf = num((await get(ref(db, `glConfirm/${c.id}/${s.uid}`))).val());
    if (conf > next) up[`glConfirm/${c.id}/${s.uid}`] = next;
  }
  await update(ref(db), up);
  if (dir > 0) await tell([s.uid], `Qualified for Stage ${next} 🎉`, `${c.title || 'Grand League'}: you are now in "${stagesOf(c)[next - 1].name}". Open the app and tap JOIN STAGE ${next}.`, `GLQ-${c.id}-${next}`);
  return `${s.name} → Stage ${next}${dir > 0 && xp ? ` (+${xp} XP)` : ''}`;
}

/** Admin picked the qualifiers of a stage: move them all to the next stage (+bonus XP) and notify them. */
export async function glAdvance(c: GrandLeague, picked: string[], fromStage: number): Promise<number> {
  const stages = stagesOf(c);
  if (fromStage >= stages.length) throw new Error('This is the Grand Finale – use “Declare Grand Finale result”.');
  const xp = Math.max(0, num(c.bonusXp ?? DEFAULT_BONUS_XP));
  const up: Record<string, unknown> = {};
  const uids: string[] = [];
  for (const n of picked) {
    const s = c.slots?.[n];
    if (!s || (s.round || 1) !== fromStage) continue; // only players that are really in this stage
    up[`crazyChampionships/${c.id}/slots/${n}/round`] = fromStage + 1;
    up[`crazyChampionships/${c.id}/slots/${n}/bonusXp`] = num(s.bonusXp) + xp;
    up[`crazyChampionships/${c.id}/qual/${s.uid}/round`] = fromStage + 1;
    uids.push(s.uid);
  }
  if (!uids.length) throw new Error('Select at least one player of this stage.');
  await update(ref(db), up);
  const next = stages[fromStage];
  const when = stageStart(c, fromStage);
  await tell(uids, `Qualified for Stage ${fromStage + 1} 🎉`, `${c.title || 'Grand League'}: you qualified for "${next.name}"${xp ? ` (+${xp} XP)` : ''}.${when ? `\nStarts: ${new Date(when).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })}` : ''}\nOpen the app and tap JOIN STAGE ${fromStage + 1} (free) to get the room.`, `GLQ-${c.id}-${fromStage + 1}`);
  return uids.length;
}

const confirmMap = async (id: string): Promise<Record<string, number>> => (await get(ref(db, `glConfirm/${id}`))).val() || {};
/** players that are registered for stage `stageNo` right now (+ room group filter) */
const stagePlayers = async (c: GrandLeague, stageNo: number, group?: string): Promise<string[]> => {
  const conf = await confirmMap(c.id);
  return Object.entries<GLSlot>(c.slots || {})
    .filter(([n, s]) => (s.round || 1) === stageNo && num(conf[s.uid]) >= stageNo && (!group || groupOf(Number(n), c.mode) === group))
    .map(([, s]) => s.uid);
};

/** Set / change the time of a stage and tell the players that are in it. */
export async function glSetStageTime(c: GrandLeague, i: number, at: number): Promise<void> {
  if (!at || Number.isNaN(at)) throw new Error('Choose a valid date & time.');
  await update(ref(db), i === 0 ? { [`crazyChampionships/${c.id}/startAt`]: at } : { [`crazyChampionships/${c.id}/stages/${i}/startAt`]: at });
  const uids = Object.values(c.slots || {}).filter((s) => (s.round || 1) === i + 1).map((s) => s.uid);
  await tell(uids, `Stage ${i + 1} time set ⏰`, `${c.title || 'Grand League'} – "${stagesOf(c)[i].name}" starts ${new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })}.`, `GLT-${c.id}-${i}-${at}`);
}

/** scheduled / live / done. “live” closes registration of the stage and tells its players. */
export async function glSetStageStatus(c: GrandLeague, i: number, status: 'scheduled' | 'live' | 'done'): Promise<void> {
  const up: Record<string, unknown> = { [`crazyChampionships/${c.id}/stages/${i}/status`]: status };
  if (i === 0 && status !== 'scheduled' && c.status === 'open') up[`crazyChampionships/${c.id}/status`] = 'started';
  if (!c.stages || !c.stages.length) up[`crazyChampionships/${c.id}/stages`] = stagesOf(c).map((s, k) => (k === i ? { ...s, status } : s)); // old data without a stages list
  await update(ref(db), up);
  if (status === 'live') await tell(await stagePlayers(c, i + 1), `Stage ${i + 1} is LIVE 🔴`, `${c.title || 'Grand League'} – "${stagesOf(c)[i].name}" is starting now. Open the app for the room ID & password.`, `GLL-${c.id}-${i}`);
}

/** Publish the room ID / password of a stage (or of one room group of stage 1). Players of that stage get a notification. */
export async function glPublishRoom(c: GrandLeague, i: number, group: string | undefined, roomId: string, roomPass: string, liveUrl = ''): Promise<number> {
  const rid = cleanName(roomId), pass = roomPass.trim();
  if (!rid || !pass) throw new Error('Enter both Room ID and Password.');
  if (liveUrl && !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(liveUrl.trim())) throw new Error('Live link must be a YouTube link.');
  const key = roomKey(i + 1, group);
  const was = (await get(ref(db, `glRooms/${c.id}/${key}`))).exists();
  const now = Date.now();
  await set(ref(db, `glRooms/${c.id}/${key}`), { stage: i + 1, ...(group ? { group } : {}), roomId: rid, roomPass: pass, ...(liveUrl.trim() ? { liveUrl: liveUrl.trim() } : {}), releasedAt: now });
  const uids = await stagePlayers(c, i + 1, group);
  await tell(uids, was ? 'Room Details Updated 🔑' : 'Room ID & Password Released 🔑', `${c.title || 'Grand League'} – ${stagesOf(c)[i].name}${group ? ` (Room ${group})` : ''}\nRoom ID: ${rid}\nPassword: ${pass}${liveUrl.trim() ? `\n▶ Live: ${liveUrl.trim()}` : ''}\nJoin the custom room now!`, `GLR-${c.id}-${key}-${now}`);
  return uids.length;
}
export const glHideRoom = (c: GrandLeague, i: number, group?: string) => remove(ref(db, `glRooms/${c.id}/${roomKey(i + 1, group)}`));

/** Grand Finale result: 1st and 2nd get the cash prize, then the championship is closed. */
export async function glDeclareFinale(c: GrandLeague, first: { uid: string; name: string }, second?: { uid: string; name: string }): Promise<void> {
  if (c.status === 'ended') throw new Error('Result already declared.');
  const pay = async (p: { uid: string; name: string }, amount: number, place: string) => {
    if (!(amount > 0)) { await tell([p.uid], `${place} place 🏆`, `${c.title || 'Grand League'}: you finished ${place}. Congratulations!`, `GLW-${c.id}`); return; }
    const r = await creditWallet(p.uid, 'winnings', amount, `glwin-${c.id}-${p.uid}`);
    if (!r.ok) throw new Error(r.error || 'Prize credit failed');
    await logTx(p.uid, { id: `GLWIN-${c.id}-${p.uid}`, type: 'match_win', title: `${place} place: ${c.title || 'Grand League'}`, amount, isCredit: true, referenceId: `GL-${c.id}` });
    await tell([p.uid], `${place} place 🏆 ₹${amount} added`, `${c.title || 'Grand League'}: ₹${amount} was added to your Winnings wallet.`, `GLW-${c.id}`);
  };
  await pay(first, r2(num(c.prize1)), '1st');
  if (second) await pay(second, r2(num(c.prize2)), '2nd');
  const endedAt = Date.now();
  // Fan Prediction: correct voters get the reward automatically (never blocks the prize payout)
  let predRewarded = 0;
  try { predRewarded = await awardPredictions(c, first.uid, [first.uid, ...(second ? [second.uid] : [])]); } catch (e) { console.warn('[prediction] reward failed', e); }
  await update(ref(db, `crazyChampionships/${c.id}`), { ...(c.pred?.enabled ? { 'pred/result': { winnerUid: first.uid, rewarded: predRewarded, reward: predReward(c) } } : {}), status: 'ended', winner: first.name, winnerUid: first.uid, runnerUp: second?.name || null, runnerUpUid: second?.uid || null, endedAt });
  // permanent Hall of Champions record (stays forever, even if the championship is deleted later)
  const slotOf = (uid: string) => Object.values(c.slots || {}).find((s) => s?.uid === uid);
  const place = (p: { uid: string; name: string }, prize: number) => {
    const sl = slotOf(p.uid);
    return { uid: p.uid, name: p.name, prize, ...(sl?.members ? { members: sl.members } : {}) };
  };
  await set(ref(db, `glChampions/${c.id}`), JSON.parse(JSON.stringify({
    title: c.title || `${c.mode.toUpperCase()} GRAND LEAGUE`,
    mode: c.mode,
    endedAt,
    first: place(first, r2(num(c.prize1))),
    ...(second ? { second: place(second, r2(num(c.prize2))) } : {}),
    participants: Object.values(c.slots || {}).map((s) => s?.uid).filter(Boolean),
  })));
}

/** The LAST stage is always the “Clash Squad Grand Finale” (Top 2 → 1st Champion + 2nd Runner-up), whether there are 3, 4 or 5 stages. */
export const FINALE_NAME = 'Clash Squad Grand Finale';
export function normalizeStages(list: GLStage[]): GLStage[] {
  if (list.length < 2) return list;
  return list.map((s, i) => {
    if (i === list.length - 1) return { ...s, name: FINALE_NAME, players: 2, qualify: 1, game: 'Clash Squad' as StageGame };
    if (i === list.length - 2) return { ...s, qualify: 2 };
    return s;
  });
}

export async function glSave(id: string | null, data: Omit<GrandLeague, 'id' | 'slots' | 'banned' | 'qual'>): Promise<string> {
  const cid = id || `GL${Date.now().toString(36).toUpperCase()}`;
  const clean = JSON.parse(JSON.stringify({ ...data, ...(data.stages ? { stages: normalizeStages(data.stages) } : {}) }));
  if (id) await update(ref(db, `crazyChampionships/${cid}`), clean);
  else await set(ref(db, `crazyChampionships/${cid}`), { ...clean, status: 'open', createdAt: Date.now() });
  return cid;
}

/** Bonus XP earned in Grand League per player (summed over all championships). */
export async function readBonusXp(uid: string): Promise<number> {
  const snap = await get(ref(db, 'crazyChampionships'));
  let sum = 0;
  Object.values<any>(snap.val() || {}).forEach((c) => Object.values<any>(c?.slots || {}).forEach((s) => { if (s?.uid === uid) sum += num(s.bonusXp); }));
  return sum;
}


/* ------------------------------------------------------------------------ */
/* FAN PREDICTION & FREE VOTE (Grand Finale)                                 */
/*  - Admin: ON/OFF + reward (10 or 20 coins) → crazyChampionships/<id>/pred  */
/*  - Fans (everyone except the 2 finalists) vote FREE once: glVotes/<id>/<uid> */
/*  - Result declared → correct voters get the reward automatically (bonus). */
/* ------------------------------------------------------------------------ */
export const PRED_REWARDS = [10, 20] as const;
export const predReward = (c: Pick<GrandLeague, 'pred'>): number => (num(c.pred?.reward) === 20 ? 20 : 10);

export interface GLVote { pick: string; at: number }
export interface Finalist { uid: string; name: string; members?: string }

/** The 2 players / teams of the Grand Finale (only when exactly 2 are in the last stage). */
export function finalistsOf(c: Pick<GrandLeague, 'stages' | 'totalSlots' | 'mode' | 'slots'>): Finalist[] {
  const last = stagesOf(c).length;
  return Object.values<GLSlot>(c.slots || {}).filter((s) => s && (s.round || 1) >= last).map((s) => ({ uid: s.uid, name: s.name, members: s.members }));
}

/** Voting is open: admin switched it ON, the 2 finalists are known, the championship is not finished. Finalists themselves cannot vote. */
export function predictionOpen(c: GrandLeague, uid?: string): boolean {
  if (!c.pred?.enabled || c.status === 'ended' || c.status === 'cancelled') return false;
  const f = finalistsOf(c);
  if (f.length !== 2) return false;
  return !uid || !f.some((x) => x.uid === uid);
}

/** Admin: switch prediction ON/OFF and set the reward (before the match). */
export async function glSetPrediction(c: Pick<GrandLeague, 'id'>, enabled: boolean, reward: number): Promise<void> {
  await update(ref(db, `crazyChampionships/${c.id}/pred`), { enabled, reward: reward === 20 ? 20 : 10 });
}

/** Fan: free vote (one vote, cannot be changed). */
export async function glVote(c: GrandLeague, uid: string, pick: string): Promise<OpResult> {
  if (!predictionOpen(c, uid)) return { ok: false, error: 'Voting is not open right now.' };
  if (!finalistsOf(c).some((f) => f.uid === pick)) return { ok: false, error: 'Pick one of the two finalists.' };
  try {
    await set(ref(db, `glVotes/${c.id}/${uid}`), { pick, at: Date.now() });
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not save your vote (already voted or voting closed).' };
  }
}

/** After the result: +reward to every fan who predicted the winner (idempotent per player). Returns how many were rewarded. */
async function awardPredictions(c: GrandLeague, winnerUid: string, excludeUids: string[]): Promise<number> {
  if (!c.pred?.enabled) return 0;
  const reward = predReward(c);
  const votes = ((await get(ref(db, `glVotes/${c.id}`))).val() || {}) as Record<string, GLVote>;
  const winners = Object.entries(votes).filter(([uid, v]) => v?.pick === winnerUid && !excludeUids.includes(uid)).map(([uid]) => uid);
  let n = 0;
  for (const uid of winners) {
    const r = await creditWallet(uid, 'bonus', reward, `glpred-${c.id}-${uid}`);
    if (!r.ok) continue;
    await logBonus(uid, { kind: 'credit', source: 'prediction', amount: reward, title: `Correct prediction: ${c.title || 'Grand Finale'}`, id: `GLPRED-${c.id}-${uid}` });
    n++;
  }
  if (winners.length) await tell(winners, 'Prediction sahi nikli! 🎯', `${c.title || 'Grand Finale'}: tumhari prediction sahi thi. +${reward} Bonus Coins add ho gaye.`, `GLPR-${c.id}`);
  return n;
}
