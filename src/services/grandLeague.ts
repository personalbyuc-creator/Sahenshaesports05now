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
}
export interface GLSlot { uid: string; name: string; members?: string; round?: number; bonusXp?: number; joinedAt?: number }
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
  runnerUp?: string;
  slots?: Record<string, GLSlot>;
  banned?: Record<string, boolean>;
}

export const GROUP_SIZE = 48;
export const DEFAULT_BONUS_XP = 25;
export const TOTALS = [48, 96, 144];
export const unitOf = (m: GLMode) => (m === 'solo' ? 'Players' : 'Teams');
export const versus = (m: GLMode) => (m === 'solo' ? '1v1' : m === 'duo' ? '2v2' : '4v4');
export const winnerLabel = (m: GLMode) => (m === 'solo' ? '1 Solo Emperor' : m === 'duo' ? '1 Duo Champion Team' : '1 Squad Champion Team');
export const MATES: Record<GLMode, number> = { solo: 0, duo: 1, squad: 3 };
export const MODE_TOTAL: Record<GLMode, number> = { solo: 48, duo: 48, squad: 48 };

/** Format 1 (48) = 4 stages. Format 2 (96 / 144) = 5 stages, stage 1 is split into groups of 48. */
export function defaultStages(total: number): GLStage[] {
  const core: GLStage[] = [
    { name: 'Battle Qualifiers', players: 48, qualify: 24, game: 'BR Full Map' },
    { name: 'Royal Quarter-Final', players: 24, qualify: 12, game: 'BR Full Map' },
    { name: 'Super Semi-Final', players: 12, qualify: 2, game: 'BR Full Map' },
    { name: 'Clash Squad Grand Finale', players: 2, qualify: 1, game: 'Clash Squad' },
  ];
  if (total >= 144) return [{ name: 'Mega Auditions', players: 144, qualify: 48, game: 'BR Full Map', groups: 3, perGroup: 16 }, ...core];
  if (total >= 96) return [{ name: 'Mega Auditions', players: 96, qualify: 48, game: 'BR Full Map', groups: 2, perGroup: 24 }, ...core];
  return core;
}

export const stagesOf = (c: Pick<GrandLeague, 'stages' | 'totalSlots'>): GLStage[] => (c.stages && c.stages.length ? c.stages : defaultStages(c.totalSlots || 48));

/** "1v1 Clash Squad (Top 2)" / "BR Full Map" */
export const stageSub = (s: GLStage, mode: GLMode, last: boolean): string => {
  const unit = unitOf(mode).toLowerCase();
  if (s.groups && s.groups > 1) return `${s.players} ${unit} • ${s.groups} groups of ${GROUP_SIZE} • ${s.game}`;
  if (last) return s.game === 'Clash Squad' ? `${versus(mode)} Clash Squad (Top ${s.players})` : `${s.game} (Top ${s.players})`;
  return `${s.players} ${unit} • ${s.game}`;
};
export const stageChip = (s: GLStage, nextIsFinale: boolean): string => (s.groups && s.groups > 1 ? `${s.perGroup} per group\nAdvance` : `Top ${s.qualify}\n${nextIsFinale ? 'Qualify' : 'Advance'}`);
export const groupOf = (slotNo: number) => String.fromCharCode(64 + Math.ceil(slotNo / GROUP_SIZE));

export const fmtMoney = (n?: number) => `₹${Math.round(num(n) * 100) / 100}`;
export const entryText = (c: Pick<GrandLeague, 'entryFee'>) => (num(c.entryFee) > 0 ? `${fmtMoney(c.entryFee)}` : 'FREE');
export const prizeText = (c: Pick<GrandLeague, 'prize1' | 'prize2'>) => {
  const a = num(c.prize1), b = num(c.prize2);
  if (!a && !b) return 'Grand Finale';
  return b > 0 ? `${fmtMoney(a)} + ${fmtMoney(b)}` : fmtMoney(a);
};

const payKey = (cid: string, uid: string) => `gl-${cid}-${uid}`;

/** Join: pay first (if paid entry), then take the first free slot. The database rule checks that the payment exists. */
export async function joinGrandLeague(c: GrandLeague, uid: string, playerName: string, team?: { name: string; mates: string[] }): Promise<OpResult<{ slot: number }>> {
  try {
    const total = c.totalSlots || 48;
    const slots = c.slots || {};
    if (Object.values(slots).some((s) => s?.uid === uid)) return { ok: false, error: 'You have already joined.' };
    if (c.banned?.[uid]) return { ok: false, error: 'You cannot join this championship.' };
    if (Object.keys(slots).length >= total) return { ok: false, error: 'All slots are full.' };
    const fee = r2(num(c.entryFee));
    const key = payKey(c.id, uid);
    const entry: GLSlot = team
      ? { uid, name: team.name.slice(0, 40), members: [playerName, ...team.mates].join(', ').slice(0, 150), round: 1, joinedAt: Date.now() }
      : { uid, name: playerName.slice(0, 40), round: 1, joinedAt: Date.now() };

    if (fee > 0) {
      const paid = await debitWallet(uid, fee, key, { bonusPct: await getBonusPct() });
      if (!paid.ok) return { ok: false, error: paid.error || 'Not enough balance.' };
      await logTx(uid, { id: `JOIN-${key}`, type: 'match_fee', title: `Joined: ${c.title || 'Grand League'}`, amount: fee, isCredit: false, referenceId: `GL-${c.id}` });
      if (paid.alloc && paid.alloc.bonus > 0) await logBonus(uid, { id: `BN-${key}`, kind: 'used', source: 'match_entry', amount: paid.alloc.bonus, title: `Used for entry: ${c.title || 'Grand League'}` });
    }
    for (let n = 1; n <= total; n++) {
      if (slots[String(n)]) continue;
      const tx = await runTransaction(ref(db, `crazyChampionships/${c.id}/slots/${n}`), (cur) => (cur ? undefined : entry));
      if (tx.committed) return { ok: true, slot: n };
    }
    if (fee > 0) await refundEntry(c, uid, 'Slots were full');
    return { ok: false, error: 'All slots are full.' };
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
  const up: Record<string, unknown> = { [`crazyChampionships/${c.id}/slots/${slotNo}`]: null };
  if (num(c.entryFee) > 0) up[`crazyChampionships/${c.id}/banned/${s.uid}`] = true; // a refunded player cannot re-join for free
  await update(ref(db), up);
  return refunded;
}

export async function glCancel(c: GrandLeague): Promise<number> {
  let total = 0;
  for (const s of Object.values(c.slots || {})) if (s?.uid && c.status !== 'ended') total += await refundEntry(c, s.uid, 'championship cancelled');
  await update(ref(db, `crazyChampionships/${c.id}`), { status: 'cancelled' });
  return total;
}

export async function glDelete(c: GrandLeague): Promise<void> {
  if (c.status !== 'ended' && c.status !== 'cancelled') for (const s of Object.values(c.slots || {})) if (s?.uid) await refundEntry(c, s.uid, 'championship deleted');
  await remove(ref(db, `crazyChampionships/${c.id}`));
}

/** Move a player / team one stage forward (+bonus XP) or one stage back (takes the XP back). */
export async function glMove(c: GrandLeague, slotNo: string, s: GLSlot, dir: 1 | -1): Promise<string> {
  const max = stagesOf(c).length;
  const cur = s.round || 1;
  const next = cur + dir;
  if (next < 1 || next > max) throw new Error(dir > 0 ? 'Already in the Grand Finale.' : 'Already in stage 1.');
  const xp = Math.max(0, num(c.bonusXp ?? DEFAULT_BONUS_XP));
  const bonus = Math.max(0, num(s.bonusXp) + dir * xp);
  await update(ref(db, `crazyChampionships/${c.id}/slots/${slotNo}`), { round: next, bonusXp: bonus });
  return `${s.name} → Stage ${next}${dir > 0 && xp ? ` (+${xp} XP)` : ''}`;
}

/** Grand Finale result: 1st and 2nd get the cash prize, then the championship is closed. */
export async function glDeclareFinale(c: GrandLeague, first: { uid: string; name: string }, second?: { uid: string; name: string }): Promise<void> {
  if (c.status === 'ended') throw new Error('Result already declared.');
  const pay = async (p: { uid: string; name: string }, amount: number, place: string) => {
    if (!(amount > 0)) return;
    const r = await creditWallet(p.uid, 'winnings', amount, `glwin-${c.id}-${p.uid}`);
    if (!r.ok) throw new Error(r.error || 'Prize credit failed');
    await logTx(p.uid, { id: `GLWIN-${c.id}-${p.uid}`, type: 'match_win', title: `${place} place: ${c.title || 'Grand League'}`, amount, isCredit: true, referenceId: `GL-${c.id}` });
  };
  await pay(first, r2(num(c.prize1)), '1st');
  if (second) await pay(second, r2(num(c.prize2)), '2nd');
  await update(ref(db, `crazyChampionships/${c.id}`), { status: 'ended', winner: first.name, winnerUid: first.uid, runnerUp: second?.name || null, runnerUpUid: second?.uid || null });
}

export async function glSave(id: string | null, data: Omit<GrandLeague, 'id' | 'slots' | 'banned'>): Promise<string> {
  const cid = id || `GL${Date.now().toString(36).toUpperCase()}`;
  const clean = JSON.parse(JSON.stringify(data));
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
