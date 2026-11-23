/**
 * Tournament (match) service: join, room credentials, results, cancel + refund.
 *
 * Money rules implemented here
 *  - Join: slot is reserved atomically, entry fee is debited atomically (Bonus up to the admin's % – default
 *    10 %, then Deposit, then Winnings) and the exact split is remembered.
 *  - Cancel / remove player: every player gets back EXACTLY what they paid, into the SAME wallets,
 *    once (idempotent), even if the admin clicks twice or the network drops half-way.
 *  - Results: prize is credited once per player to the Winnings wallet; spin / scratch progress is
 *    counted only now (when the result is declared), not at join time.
 */
import { pushRoomToJoined } from './push';
import { ref, get, set, update, remove, runTransaction } from 'firebase/database';
import { vipStatus } from '../utils/format';
import { DEFAULT_VIP } from '../types';
import { db, auth } from '../config/firebase';
import {
  debitWallet,
  creditAlloc,
  creditWallet,
  readLedgerAlloc,
  deductAvailable,
  logTx,
  logBonus,
  getBonusPct,
  allocTotal,
  readAlloc,
  friendlyError,
  OpResult,
} from './wallet';
import { notifyUser } from './notify';
import { logAudit } from './audit';
import { r2, num, formatTs, makeId, toList, seatKey, cleanYoutubeUrl } from '../utils/format';
import type { Match, MatchParticipant, MatchResultRow, WalletAlloc } from '../types';

const STALE_LOCK_MS = 45_000;

export const isValidGameUid = (v: string) => /^[0-9]{5,15}$/.test(v.trim());

/* ------------------------------------------------------------------ */
/* PLAYER: join                                                         */
/* ------------------------------------------------------------------ */

export async function joinMatchTx(
  matchId: string,
  uid: string,
  name: string,
  /** One in-game name per seat ({ [seatNo]: name }). A plain string is used for every seat (single seat). */
  inGameNames: string | Record<number, string>,
  slotNos?: number | number[]
): Promise<OpResult<{ message: string }>> {
  // seats the player wants (several seats = a duo / squad booked by one person; the fee is per seat)
  const wanted = Array.from(new Set((Array.isArray(slotNos) ? slotNos : [slotNos]).map((x) => Math.floor(num(x))))).filter((x) => x >= 1).sort((a, b) => a - b);
  if (!wanted.length) return { ok: false, error: 'Please select your slot number first.' };

  // every seat needs its own player name
  const slotNames: Record<string, string> = {};
  const seen = new Set<string>();
  for (const n of wanted) {
    const raw = typeof inGameNames === 'string' ? inGameNames : (inGameNames || {})[n];
    const nm = String(raw ?? '').trim();
    if (nm.length < 2 || nm.length > 30) return { ok: false, error: `Enter a valid in-game name for slot ${n} (2-30 characters).` };
    const low = nm.toLowerCase();
    if (seen.has(low) && wanted.length > 1) return { ok: false, error: `"${nm}" is used for more than one slot. Enter each player's own name.` };
    seen.add(low);
    slotNames[seatKey(n)] = nm;
  }
  const igName = slotNames[seatKey(wanted[0])]; // first seat's name = the account's main name (results, admin list)

  try {
    const msnap = await get(ref(db, `matches/${matchId}`));
    if (!msnap.exists()) return { ok: false, error: 'Match not found.' };
    const m = { ...(msnap.val() as Match), id: matchId };
    if (m.status !== 'upcoming' || (m as any).cancelling) return { ok: false, error: 'Registration for this match is closed.' };
    if (num(m.filledSlots) >= num(m.totalSlots)) return { ok: false, error: 'Match is full.' };
    if (!wanted.length) return { ok: false, error: 'Please select your slot number first.' };
    if (wanted.some((x) => x > num(m.totalSlots))) return { ok: false, error: 'This slot does not exist in this match.' };
    if (wanted.length > 12) return { ok: false, error: 'You can book at most 12 slots at once.' };
    if (wanted.length > num(m.totalSlots) - num(m.filledSlots)) return { ok: false, error: 'Not enough free slots left for your selection.' };
    if (!(num(m.entryFee) > 0) && wanted.length > 1) return { ok: false, error: 'In a free match every player can take only 1 slot.' };
    const want = wanted.length;

    /* VIP entry discount (percent is set by the admin in Settings → VIP pass) */
    let chargeFee = r2(num(m.entryFee));
    if (chargeFee > 0) {
      try {
        const [pSnap, cSnap] = await Promise.all([get(ref(db, `users/${uid}/profile`)), get(ref(db, 'config/vip'))]);
        const pct = Math.max(0, Math.min(90, num((cSnap.val() || {}).entryDiscountPct ?? DEFAULT_VIP.entryDiscountPct)));
        if (pct > 0 && vipStatus(pSnap.val()).active) {
          chargeFee = Math.max(1, r2(chargeFee * (1 - pct / 100)));
        }
      } catch {
        /* could not read VIP state → normal price */
      }
    }

    const totalFee = r2(chargeFee * want); // fee is per seat
    const vipOff = chargeFee < r2(num(m.entryFee)) ? r2(num(m.entryFee) * want - totalFee) : 0;

    /* 1. lock the player's seat (prevents double tap / double join) */
    const now = Date.now();
    let resumed: MatchParticipant | null = null;
    const pRef = ref(db, `matchParticipants/${matchId}/${uid}`);
    const lock = await runTransaction(pRef, (cur: any) => {
      resumed = null;
      if (cur && cur.status !== 'refunded') {
        if (cur.status === 'joining' && now - num(cur.joinedAt) > STALE_LOCK_MS) {
          resumed = cur; // previous attempt died half-way: resume it (same payment key => never charged twice)
          return { ...cur, uid, name, inGameName: cur.inGameName || igName, slotNames: cur.slotNames || slotNames };
        }
        return; // joined already, or another attempt is running
      }
      return { uid, name, inGameName: igName, slotNames, fee: totalFee, slot: wanted[0], slots: wanted, slotCount: want, status: 'joining', joinedAt: now };
    });
    if (!lock.committed) {
      const cur = lock.snapshot.val();
      return { ok: false, error: cur?.status === 'joining' ? 'Your registration is already in progress…' : 'You have already joined this match!' };
    }
    const lockData = lock.snapshot.val() as MatchParticipant & { slotReserved?: boolean; slots?: number[]; slotCount?: number; slotNames?: Record<string, string> };
    const payKey = `join-${matchId}-${lockData.joinedAt}`;
    const fee = r2(num(lockData.fee)); // what THIS player pays in total (VIP discount + all seats; same on a resumed attempt)
    const seats: number[] = Array.isArray(lockData.slots) && lockData.slots.length ? lockData.slots.map((x) => Math.floor(num(x))) : lockData.slot ? [Math.floor(num(lockData.slot))] : wanted;
    const seat = seats[0];
    const claimed: number[] = [];
    const seatRef = (n: number) => ref(db, `matchSlots/${matchId}/${n}`);

    const releaseSeats = async () => {
      for (const n of seats) await runTransaction(seatRef(n), (c: any) => (c === uid ? null : c)).catch(() => {});
    };
    const abortJoin = async (decrementCount: number) => {
      await releaseSeats();
      for (let i = 0; i < decrementCount; i++) {
        await runTransaction(ref(db, `matches/${matchId}/filledSlots`), (c: any) => (num(c) > 0 ? num(c) - 1 : c)).catch(() => {});
      }
      await remove(pRef).catch(() => {});
    };

    /* 1b. claim the chosen seat numbers (one player per seat – decided atomically) */
    for (const n of seats) {
      const seatTx = await runTransaction(seatRef(n), (c: any) => (c === null || c === uid ? uid : undefined));
      if (!seatTx.committed) {
        await abortJoin(0);
        return { ok: false, error: `Slot ${n} was just booked by another player. Please pick different slots.` };
      }
      claimed.push(n);
    }

    /* 2. reserve the seats in the match counter (the database allows +1 per write, so one by one) */
    if (!lockData.slotReserved) {
      let got = 0;
      for (let i = 0; i < seats.length; i++) {
        const slot = await runTransaction(ref(db, `matches/${matchId}/filledSlots`), (c: any) => {
          const cur = num(c);
          if (cur >= num(m.totalSlots)) return;
          return cur + 1;
        });
        if (!slot.committed) {
          await abortJoin(got);
          return { ok: false, error: 'Match is full.' };
        }
        got++;
      }
      await update(pRef, { slotReserved: true }).catch(() => {});
    }
    const reservedCount = seats.length;

    /* 3. take the entry fee atomically */
    // FREE match (entry fee 0 Coins): nothing to charge – each player can take only 1 slot (seat lock above)
    const isFree = !(fee > 0);
    const paid: any = isFree
      ? { ok: true, alloc: { bonus: 0, deposit: 0, winnings: 0 }, already: false }
      : await debitWallet(uid, fee, payKey, { bonusPct: await getBonusPct() });
    if (!paid.ok) {
      if (!resumed) await abortJoin(reservedCount);
      return { ok: false, error: paid.error };
    }

    /* 4. confirm everything in ONE atomic write */
    const joinedRecord = {
      ...lockData,
      payKey,
      paid: paid.alloc,
      status: 'joined',
      slotReserved: true,
      slot: seat,
      slots: seats,
      slotCount: seats.length,
    };
    await update(ref(db), {
      [`matchParticipants/${matchId}/${uid}`]: joinedRecord,
      [`matchMembers/${matchId}/${uid}`]: { name: lockData.inGameName || igName, at: lockData.joinedAt, slot: seat, slots: seats, slotNames: lockData.slotNames || slotNames },
      [`userMatches/${uid}/${matchId}`]: {
        matchId,
        status: 'joined',
        fee,
        slot: seat,
        slots: seats,
        slotNames: lockData.slotNames || slotNames,
        inGameName: lockData.inGameName || igName,
        joinedAt: lockData.joinedAt,
      },
    });
    if (!isFree) await logTx(uid, {
      id: `JOIN-${payKey}`,
      type: 'match_fee',
      title: `Joined: ${m.title} • Slot${seats.length > 1 ? 's' : ''} ${seats.join(', ')} (${seats.length > 1 ? Object.values(lockData.slotNames || slotNames).join(', ') : igName})${vipOff > 0 ? ` • 👑 VIP saved ${vipOff} Coins` : ''}`,
      amount: fee,
      isCredit: false,
      referenceId: `MATCH-${matchId}`,
    });
    if (!paid.already && paid.alloc && paid.alloc.bonus > 0) {
      await logBonus(uid, { id: `BN-${payKey}`, kind: 'used', source: 'match_entry', amount: paid.alloc.bonus, title: `Used for entry: ${m.title}` });
    }
    return { ok: true, message: `Slot${seats.length > 1 ? 's' : ''} ${seats.join(', ')} booked – you are registered for ${m.title}!${vipOff > 0 ? ` 👑 VIP discount: you saved ${vipOff} Coins.` : ''}` };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/* ------------------------------------------------------------------ */
/* ADMIN: create / edit                                                 */
/* ------------------------------------------------------------------ */

export interface MatchInput {
  gameId: string;
  title: string;
  map: string;
  matchType: Match['matchType'];
  perspective: Match['perspective'];
  entryFee: number;
  perKill: number;
  totalPrize: number;
  totalSlots: number;
  startAt: number;
  rankPrizes?: number[];
  rules?: string;
  /** optional banner picture link */
  image?: string;
}

const cleanRankPrizes = (a?: number[]) => (a || []).map((x) => r2(num(x))).filter((x) => x > 0);

export async function adminCreateMatch(input: MatchInput): Promise<OpResult<{ id: string }>> {
  if (!input.title.trim()) return { ok: false, error: 'Enter a match title.' };
  if (input.entryFee < 0 || input.totalSlots < 1) return { ok: false, error: 'Check entry fee and total slots.' };
  const id = makeId('M');
  const match: Match = {
    id,
    gameId: input.gameId,
    title: input.title.trim(),
    map: input.map.trim() || 'Bermuda',
    matchType: input.matchType,
    perspective: input.perspective,
    entryFee: r2(input.entryFee),
    perKill: r2(input.perKill),
    totalPrize: r2(input.totalPrize),
    totalSlots: Math.floor(input.totalSlots),
    filledSlots: 0,
    startAt: input.startAt,
    scheduleTime: formatTs(input.startAt),
    status: 'upcoming',
    rankPrizes: cleanRankPrizes(input.rankPrizes),
    rules: (input.rules || '').trim(),
    ...(input.image?.trim() ? { image: input.image.trim() } : {}),
    roomReleased: false,
    createdAt: Date.now(),
  };
  try {
    await set(ref(db, `matches/${id}`), match);
    void logAudit('match.create', `${match.title} (${match.entryFee} Coins, ${match.totalSlots} slots)`);
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminUpdateMatch(match: Match, input: MatchInput): Promise<OpResult> {
  const joined = num(match.filledSlots);
  if (joined > 0 && r2(input.entryFee) !== r2(match.entryFee)) {
    return { ok: false, error: 'Entry fee cannot be changed after players have joined (refunds would not match). Cancel & recreate instead.' };
  }
  if (input.totalSlots < joined) return { ok: false, error: `Total slots cannot be less than joined players (${joined}).` };
  try {
    await update(ref(db, `matches/${match.id}`), {
      gameId: input.gameId,
      title: input.title.trim(),
      map: input.map.trim(),
      matchType: input.matchType,
      perspective: input.perspective,
      entryFee: r2(input.entryFee),
      perKill: r2(input.perKill),
      totalPrize: r2(input.totalPrize),
      totalSlots: Math.floor(input.totalSlots),
      startAt: input.startAt,
      scheduleTime: formatTs(input.startAt),
      rankPrizes: cleanRankPrizes(input.rankPrizes),
      rules: (input.rules || '').trim(),
      image: input.image?.trim() ? input.image.trim() : null, // empty = remove the picture
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/* ------------------------------------------------------------------ */
/* ADMIN: create many matches at once (every N minutes)                 */
/* ------------------------------------------------------------------ */

export interface MatchSeriesInput {
  base: Omit<MatchInput, 'startAt'>;
  /** start time of the first match (epoch ms) */
  firstAt: number;
  /** minutes between two matches (30 = every half hour, 60 = every hour, 90 = every 1.5 hours …) */
  gapMin: number;
  /** how many matches to create */
  count: number;
  /** number of the first match (title \"Title #126\" → 126, 127 …). Use {n} in the title to place the number yourself. */
  startNumber: number;
}

export const SERIES_MAX = 48;

/** the start time of every match of a series (used by the preview and by the creator) */
export const seriesTimes = (firstAt: number, gapMin: number, count: number): number[] =>
  Array.from({ length: Math.max(0, Math.min(SERIES_MAX, Math.floor(count))) }, (_, i) => firstAt + i * gapMin * 60000);

/** how many matches fit between the first match and an end time (end included) */
export const seriesCountForWindow = (firstAt: number, endAt: number, gapMin: number): number =>
  gapMin > 0 && endAt >= firstAt ? Math.min(SERIES_MAX, Math.floor((endAt - firstAt) / (gapMin * 60000)) + 1) : 0;

export const seriesTitle = (title: string, n: number): string => (title.includes('{n}') ? title.replace(/\{n\}/g, String(n)) : `${title.trim()} #${n}`);

export async function adminCreateMatchSeries(input: MatchSeriesInput): Promise<OpResult<{ created: number; failed: number }>> {
  const { base, firstAt, gapMin, count, startNumber } = input;
  if (!base.title.trim()) return { ok: false, error: 'Enter a match title.' };
  if (!base.gameId) return { ok: false, error: 'Select a category.' };
  if (!(gapMin >= 5)) return { ok: false, error: 'Gap must be at least 5 minutes.' };
  if (!(count >= 1)) return { ok: false, error: 'Number of matches must be at least 1.' };
  if (count > SERIES_MAX) return { ok: false, error: `At most ${SERIES_MAX} matches can be created at once.` };
  if (!firstAt || firstAt < Date.now() - 60000) return { ok: false, error: 'The first match time must be in the future.' };
  const times = seriesTimes(firstAt, gapMin, count);
  let created = 0, failed = 0, lastError = '';
  for (let i = 0; i < times.length; i++) {
    const r = await adminCreateMatch({ ...base, title: seriesTitle(base.title, Math.floor(startNumber) + i), startAt: times[i] });
    if (r.ok) created++; else { failed++; lastError = r.error || ''; }
  }
  void logAudit('match.series', `${created} matches • every ${gapMin} min • ${base.title}`);
  if (created === 0) return { ok: false, error: lastError || 'No match could be created.' };
  return { ok: true, created, failed };
}

/* ------------------------------------------------------------------ */
/* ADMIN: room id + password                                            */
/* ------------------------------------------------------------------ */

async function listParticipants(matchId: string): Promise<MatchParticipant[]> {
  const snap = await get(ref(db, `matchParticipants/${matchId}`));
  return toList<any>(snap.val()).map((p) => ({ ...p, uid: p.uid || p.id }));
}

/**
 * Saves Room ID + Password in a protected node (only joined players and the admin can read it)
 * and sends a PRIVATE notification to joined players only. Nothing is broadcast to everyone.
 */
export async function adminSetRoom(match: Match, roomId: string, roomPassword: string, liveLink = ''): Promise<OpResult<{ notified: number }>> {
  const rid = roomId.trim();
  const pass = roomPassword.trim();
  if (!rid || !pass) return { ok: false, error: 'Enter both Room ID and Password.' };
  // optional YouTube live link (shown beside the Room ID / Password)
  const liveUrl = cleanYoutubeUrl(liveLink);
  if (liveUrl === null) return { ok: false, error: 'Live link must be a YouTube link (youtube.com or youtu.be).' };
  if (match.status === 'results' || match.status === 'cancelled') return { ok: false, error: 'This match is already closed.' };
  const now = Date.now();
  try {
    const wasReleased = !!match.roomReleased;
    await set(ref(db, `matchRooms/${match.id}`), { roomId: rid, roomPassword: pass, releasedAt: now, ...(liveUrl ? { liveUrl } : {}) });
    void logAudit('match.room', `${match.title}: room released`);
    await update(ref(db, `matches/${match.id}`), { roomReleased: true, roomReleasedAt: now });
    const players = (await listParticipants(match.id)).filter((p) => p.status === 'joined');
    await Promise.all(
      players.map((p) =>
        notifyUser(
          p.uid,
          wasReleased ? 'Room Details Updated 🔑' : 'Room ID & Password Released 🔑',
          `${match.title}\nRoom ID: ${rid}\nPassword: ${pass}${liveUrl ? `\n▶ Live: ${liveUrl}` : ''}\nJoin the custom room now!`,
          'match',
          `ROOM-${match.id}-${now}`
        )
      )
    );
    void pushRoomToJoined(match.id, wasReleased, rid, pass);
    return { ok: true, notified: players.length };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminHideRoom(match: Match): Promise<OpResult> {
  try {
    await remove(ref(db, `matchRooms/${match.id}`));
    await update(ref(db, `matches/${match.id}`), { roomReleased: false, roomReleasedAt: null });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

export async function adminStartMatch(match: Match): Promise<OpResult> {
  if (match.status !== 'upcoming') return { ok: false, error: 'Only upcoming matches can be started.' };
  try {
    await update(ref(db, `matches/${match.id}`), { status: 'ongoing', startedAt: Date.now() });
    void logAudit('match.start', match.title);
    const players = (await listParticipants(match.id)).filter((p) => p.status === 'joined');
    await Promise.all(
      players.map((p) => notifyUser(p.uid, 'Match Started 🎮', `${match.title} is LIVE now. Good luck!`, 'match', `START-${match.id}`))
    );
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/* ------------------------------------------------------------------ */
/* ADMIN: refund (single player)                                        */
/* ------------------------------------------------------------------ */

/** Works out exactly which wallets paid a player's entry fee. */
async function resolvePaidAlloc(match: Match, p: MatchParticipant): Promise<WalletAlloc | null> {
  const fee = r2(num((p as any).fee !== undefined && (p as any).fee !== null ? (p as any).fee : match.entryFee)); // what this player really paid (VIP discount included)
  const key = (p as any).payKey as string | undefined;
  if (key) {
    const led = await readLedgerAlloc(p.uid, key);
    if (led && Math.abs(allocTotal(led) - fee) < 0.01) return led; // trusted: written atomically with the debit
  }
  if (p.paid) {
    const paid = readAlloc(p.paid);
    if (Math.abs(allocTotal(paid) - fee) < 0.01) return paid;
  }
  if (p.status === 'joining') return null; // never paid
  return { bonus: 0, deposit: fee, winnings: 0 }; // paid but record missing -> deposit wallet
}

export async function refundParticipant(
  match: Match,
  p: MatchParticipant,
  reason: string,
  opts: { releaseSlot?: boolean } = {}
): Promise<OpResult<{ amount: number }>> {
  if (p.status === 'refunded') return { ok: true, amount: 0 };
  if (p.status === 'settled') return { ok: false, error: 'Result already declared for this player.' };
  try {
    const payKey = (p as any).payKey || `join-${match.id}-${p.joinedAt}`;
    const alloc = await resolvePaidAlloc(match, p);
    let amount = 0;

    if (alloc && allocTotal(alloc) > 0) {
      const credit = await creditAlloc(p.uid, alloc, `refund-${payKey}`); // idempotent
      if (!credit.ok) return { ok: false, error: credit.error };
      amount = allocTotal(alloc);
      const parts = [
        alloc.deposit > 0 ? `${alloc.deposit} Coins Deposit` : '',
        alloc.winnings > 0 ? `${alloc.winnings} Coins Winnings` : '',
        alloc.bonus > 0 ? `${alloc.bonus} Coins Bonus` : '',
      ].filter(Boolean);
      await logTx(p.uid, {
        id: `REFUND-${payKey}`,
        type: 'match_refund',
        title: `Refund: ${match.title} (${parts.join(' + ')})`,
        amount,
        isCredit: true,
        referenceId: `REFUND-${match.id}`,
      });
      if (alloc.bonus > 0) {
        await logBonus(p.uid, { id: `BN-REFUND-${payKey}`, kind: 'refund', source: 'match_refund', amount: alloc.bonus, title: `Bonus returned: ${match.title}` });
      }
    }

    await update(ref(db), {
      [`matchParticipants/${match.id}/${p.uid}/status`]: 'refunded',
      [`matchParticipants/${match.id}/${p.uid}/refundedAt`]: Date.now(),
      [`matchParticipants/${match.id}/${p.uid}/refundReason`]: reason || 'Refunded by admin',
      [`userMatches/${p.uid}/${match.id}/status`]: 'refunded',
      [`matchMembers/${match.id}/${p.uid}`]: null,
      ...Object.fromEntries(((Array.isArray((p as any).slots) && (p as any).slots.length ? (p as any).slots : (p as any).slot ? [(p as any).slot] : []) as number[]).map((n) => [`matchSlots/${match.id}/${n}`, null])),
    });

    if (opts.releaseSlot && (p as any).slotReserved !== false) {
      const cnt = Math.max(1, Math.floor(num((p as any).slotCount) || ((p as any).slots || []).length || 1));
      await runTransaction(ref(db, `matches/${match.id}/filledSlots`), (c: any) => Math.max(0, num(c) - cnt));
    }

    void logAudit('match.refund', `${match.title}: ${p.inGameName} ${amount} Coins${reason ? ` (${reason})` : ''}`);
    await notifyUser(
      p.uid,
      amount > 0 ? `Refund Credited ${amount} Coins 💸` : 'Registration Removed',
      `${match.title}: ${reason || 'Refunded by admin'}${amount > 0 ? `\n${amount} Coins has been returned to the same wallet(s) you paid from.` : ''}`,
      'reward',
      `REFUND-${payKey}`
    );
    return { ok: true, amount };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/** Refund ONE player and free their slot (match keeps running). */
export async function adminRemovePlayer(match: Match, p: MatchParticipant, reason: string) {
  if (match.status === 'results' || match.status === 'cancelled') return { ok: false as const, error: 'Match is already closed.' };
  return refundParticipant(match, p, reason || 'Removed from match by admin', { releaseSlot: true });
}

/* ------------------------------------------------------------------ */
/* ADMIN: cancel whole match + refund everyone                          */
/* ------------------------------------------------------------------ */

export interface BulkResult {
  ok: boolean;
  refunded: number;
  total: number;
  amount: number;
  errors: string[];
}

export async function adminCancelMatch(match: Match, reason: string): Promise<BulkResult> {
  const out: BulkResult = { ok: false, refunded: 0, total: 0, amount: 0, errors: [] };
  const why = reason.trim() || 'Match cancelled by admin';
  try {
    const fresh = (await get(ref(db, `matches/${match.id}`))).val() as Match | null;
    if (!fresh) {
      out.errors.push('Match not found.');
      return out;
    }
    if (fresh.status === 'results') {
      out.errors.push('Results are already declared – a finished match cannot be cancelled.');
      return out;
    }
    const m: Match = { ...fresh, id: match.id };

    // Flag first: players can no longer join while refunds are running.
    await update(ref(db, `matches/${match.id}`), { cancelling: true, cancelReason: why });

    // Two passes: the second one catches anybody who joined while we were refunding.
    const seen = new Set<string>();
    for (let pass = 0; pass < 2; pass++) {
      const players = (await listParticipants(match.id)).filter((p) => p.status === 'joined' || p.status === 'joining');
      const todo = players.filter((p) => !seen.has(p.uid));
      if (todo.length === 0) break;
      for (const p of todo) {
        seen.add(p.uid);
        out.total += 1;
        const r = await refundParticipant(m, p, why);
        if (r.ok) {
          out.refunded += 1;
          out.amount = r2(out.amount + (r.amount || 0));
        } else out.errors.push(`${p.inGameName || p.name}: ${r.error}`);
      }
    }

    if (out.errors.length === 0) {
      await update(ref(db, `matches/${match.id}`), {
        status: 'cancelled',
        cancelledAt: Date.now(),
        cancelReason: why,
        cancelling: null,
        roomReleased: false,
      });
      await remove(ref(db, `matchRooms/${match.id}`)).catch(() => {});
      out.ok = true;
      void logAudit('match.cancel', `${m.title}: ${out.refunded} players refunded ${out.amount} Coins – ${why}`);
    }
    return out;
  } catch (e) {
    out.errors.push(friendlyError(e));
    return out;
  }
}

/* ------------------------------------------------------------------ */
/* ADMIN: declare results + pay prizes                                  */
/* ------------------------------------------------------------------ */

export const suggestPrize = (m: Match, kills: number, rank: number): { killPrize: number; rankPrize: number; prize: number } => {
  const killPrize = r2(num(kills) * num(m.perKill));
  const rankPrize = rank > 0 ? r2(num((m.rankPrizes || [])[rank - 1])) : 0;
  return { killPrize, rankPrize, prize: r2(killPrize + rankPrize) };
};

export async function adminDeclareResults(match: Match, rowsInput: MatchResultRow[]): Promise<BulkResult> {
  const out: BulkResult = { ok: false, refunded: 0, total: 0, amount: 0, errors: [] };
  try {
    const fresh = (await get(ref(db, `matches/${match.id}`))).val() as (Match & { settling?: boolean }) | null;
    if (!fresh) {
      out.errors.push('Match not found.');
      return out;
    }
    if (fresh.status === 'results') {
      out.errors.push('Results are already declared for this match.');
      return out;
    }
    if (fresh.status === 'cancelled' || (fresh as any).cancelling) {
      out.errors.push('This match is cancelled.');
      return out;
    }
    const m: Match = { ...fresh, id: match.id };

    // If a previous attempt already saved a prize sheet, ALWAYS reuse it (keeps payouts consistent on retry).
    const saved = fresh.results ? (Array.isArray(fresh.results) ? fresh.results : Object.values(fresh.results)) : null;
    const rows: MatchResultRow[] = (saved as MatchResultRow[] | null) || rowsInput;

    const sheet: Record<string, MatchResultRow> = {};
    rows.forEach((r) => {
      sheet[r.uid] = {
        uid: r.uid,
        inGameName: r.inGameName,
        rank: Math.max(0, Math.floor(num(r.rank))),
        kills: Math.max(0, Math.floor(num(r.kills))),
        killPrize: r2(num(r.killPrize)),
        rankPrize: r2(num(r.rankPrize)),
        prize: r2(Math.max(0, num(r.prize))),
      };
    });
    if (!saved) await update(ref(db, `matches/${match.id}`), { results: sheet, settling: true });

    const players = (await listParticipants(match.id)).filter((p) => p.status === 'joined' || p.status === 'settled');
    const fee = num(m.entryFee);

    for (const p of players) {
      out.total += 1;
      const row = sheet[p.uid] || { uid: p.uid, inGameName: p.inGameName, rank: 0, kills: 0, killPrize: 0, rankPrize: 0, prize: 0 };
      const credit = await creditWallet(p.uid, 'winnings', row.prize > 0 ? row.prize : 0, `win-${match.id}-${(p as any).joinedAt}`, {
        spinProgress: fee >= 10,
        scratchProgress: fee >= 5,
      }).catch((e) => ({ ok: false as const, error: friendlyError(e) }));
      // creditWallet refuses a 0 amount without progress; entry fee < 5 and no prize => nothing to credit, still mark settled.
      const nothingToDo = !credit.ok && row.prize <= 0 && fee < 5;
      if (!credit.ok && !nothingToDo) {
        out.errors.push(`${p.inGameName || p.name}: ${credit.error}`);
        continue;
      }
      await update(ref(db), {
        [`matchParticipants/${match.id}/${p.uid}/status`]: 'settled',
        [`matchParticipants/${match.id}/${p.uid}/kills`]: row.kills,
        [`matchParticipants/${match.id}/${p.uid}/rank`]: row.rank,
        [`matchParticipants/${match.id}/${p.uid}/prize`]: row.prize,
        [`userMatches/${p.uid}/${match.id}/status`]: 'settled',
        [`userMatches/${p.uid}/${match.id}/kills`]: row.kills,
        [`userMatches/${p.uid}/${match.id}/rank`]: row.rank,
        [`userMatches/${p.uid}/${match.id}/prize`]: row.prize,
      });
      if (row.prize > 0) {
        out.amount = r2(out.amount + row.prize);
        await logTx(p.uid, {
          id: `WIN-${match.id}`,
          type: 'match_win',
          title: `Winnings: ${m.title} (Rank #${row.rank || '-'}, ${row.kills} kills)`,
          amount: row.prize,
          isCredit: true,
          referenceId: `WIN-${match.id}`,
        });
      }
      await notifyUser(
        p.uid,
        row.prize > 0 ? `You won ${row.prize} Coins! 🏆` : 'Match Result Declared',
        `${m.title}: Rank #${row.rank || '-'} • ${row.kills} kills${row.prize > 0 ? ` • ${row.prize} Coins added to your Winnings wallet.` : '.'}`,
        'reward',
        `RES-${match.id}`
      );
      out.refunded += 1; // "processed"
    }

    if (out.errors.length === 0) {
      const top = Object.values(sheet).filter((r) => r.prize > 0).sort((a, b) => b.prize - a.prize)[0];
      await update(ref(db, `matches/${match.id}`), {
        status: 'results',
        resultsAt: Date.now(),
        settling: null,
        roomReleased: false,
        winner: top ? { playerName: top.inGameName, kills: top.kills, prizeWon: top.prize } : null,
      });
      void logAudit('match.results', `${m.title}: ${out.amount} Coins paid to winners`);
      await remove(ref(db, `matchRooms/${match.id}`)).catch(() => {});
      out.ok = true;
    }
    return out;
  } catch (e) {
    out.errors.push(friendlyError(e));
    return out;
  }
}

/** calls the server (api/leaderboard/*) with the admin / staff login */
async function lbApi<T = any>(action: string, body: object): Promise<{ ok: boolean; error?: string } & T> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { ok: false, error: 'Please login again.' } as any;
    const res = await fetch(`/api/leaderboard/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => null);
    return j || ({ ok: false, error: 'Server did not answer.' } as any);
  } catch {
    return { ok: false, error: 'Network error. Please try again.' } as any;
  }
}

/**
 * Deletes finished matches THROUGH THE SERVER: for a RESULT match the player results are first saved in the
 * permanent archive (same atomic write), so the Hall of Fame / leaderboard never loses wins, matches or earnings.
 */
async function deleteFinished(ids: string[]): Promise<OpResult<{ deleted: number }>> {
  let deleted = 0;
  const skipped: string[] = [];
  for (let i = 0; i < ids.length; i += 40) {
    const r = await lbApi<{ deleted: number; skipped: string[] }>('deletematches', { ids: ids.slice(i, i + 40) });
    if (!r.ok) return { ok: false, error: r.error || 'Could not delete.' };
    deleted += num((r as any).deleted);
    skipped.push(...(((r as any).skipped as string[]) || []));
  }
  if (deleted === 0 && skipped.length) return { ok: false, error: skipped[0] };
  return { ok: true, deleted };
}

/** Remove a cancelled / finished match completely (results stay on the leaderboard). */
export async function adminDeleteMatch(match: Match): Promise<OpResult> {
  const players = (await listParticipants(match.id)).filter((p) => p.status === 'joined' || p.status === 'joining' || p.status === 'settled');
  // Finished (results declared) and cancelled matches are already settled / refunded, so they can be deleted.
  if (players.length > 0 && match.status !== 'cancelled' && match.status !== 'results') {
    return { ok: false, error: 'This match has players. Cancel it first (everyone is refunded), then delete.' };
  }
  if (match.status === 'results' || match.status === 'cancelled') {
    const r = await deleteFinished([match.id]);
    return r.ok ? { ok: true } : { ok: false, error: r.error };
  }
  try {
    await remove(ref(db, `matches/${match.id}`));
    await remove(ref(db, `matchRooms/${match.id}`)).catch(() => {});
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/**
 * Delete MANY finished matches at once – only 'cancelled' or only 'results' (never upcoming / ongoing).
 * Result matches are archived first, so leaderboard wins / earnings stay forever.
 */
export async function adminDeleteMatchesByStatus(matches: Match[], status: 'cancelled' | 'results'): Promise<OpResult<{ deleted: number }>> {
  const list = matches.filter((m) => m.status === status);
  if (!list.length) return { ok: true, deleted: 0 };
  const r = await deleteFinished(list.map((m) => m.id));
  if (r.ok) void logAudit('match.deleteAll', `${r.deleted} ${status === 'results' ? 'resulted' : 'cancelled'} matches deleted`);
  return r;
}

/** ADMIN: rebuild the Hall of Fame numbers of result matches that were deleted BEFORE the archive existed. */
export async function adminRestoreHallOfFame(): Promise<OpResult<{ restored: number; rows: number }>> {
  const r = await lbApi<{ restored: number; rows: number }>('restore', {});
  if (!r.ok) return { ok: false, error: r.error || 'Could not restore.' };
  return { ok: true, restored: num((r as any).restored), rows: num((r as any).rows) };
}

/* ------------------------------------------------------------------ */
/* ADMIN: correct a result that was already declared                    */
/* ------------------------------------------------------------------ */

export interface ResultChange {
  uid: string;
  name: string;
  oldPrize: number;
  newPrize: number;
  delta: number;
}

/** Works out what changes (who gets extra / who gives back) before anything is written. */
export function diffResults(oldRows: MatchResultRow[], newRows: MatchResultRow[]): ResultChange[] {
  return newRows
    .map((n) => {
      const o = oldRows.find((r) => r.uid === n.uid);
      const oldPrize = r2(num(o?.prize));
      const newPrize = r2(num(n.prize));
      return { uid: n.uid, name: n.inGameName, oldPrize, newPrize, delta: r2(newPrize - oldPrize) };
    })
    .filter((c) => c.delta !== 0);
}

/**
 * Re-declares a finished match. For every player the OLD prize is taken out and the NEW prize put in,
 * so the final balance is exactly (balance − old + new): nothing is paid twice.
 *  - delta > 0 → credit the difference to Winnings
 *  - delta < 0 → take the difference back (Winnings first, then Deposit; never below zero)
 * Each correction has its own idempotent key (version based), so a double click cannot apply it twice.
 */
export async function adminEditResults(match: Match, newRowsInput: MatchResultRow[]): Promise<BulkResult & { shortfalls: string[] }> {
  const out: BulkResult & { shortfalls: string[] } = { ok: false, refunded: 0, total: 0, amount: 0, errors: [], shortfalls: [] };
  try {
    const fresh = (await get(ref(db, `matches/${match.id}`))).val() as (Match & { resultsVersion?: number }) | null;
    if (!fresh || fresh.status !== 'results') {
      out.errors.push('Only a match with declared results can be edited.');
      return out;
    }
    const oldRows: MatchResultRow[] = fresh.results ? (Array.isArray(fresh.results) ? fresh.results : Object.values(fresh.results)) : [];
    const version = num(fresh.resultsVersion) + 1;
    const sheet: Record<string, MatchResultRow> = {};
    newRowsInput.forEach((r) => {
      sheet[r.uid] = {
        uid: r.uid,
        inGameName: r.inGameName,
        rank: Math.max(0, Math.floor(num(r.rank))),
        kills: Math.max(0, Math.floor(num(r.kills))),
        killPrize: r2(num(r.killPrize)),
        rankPrize: r2(num(r.rankPrize)),
        prize: r2(Math.max(0, num(r.prize))),
      };
    });
    const newRows = Object.values(sheet);
    const changes = diffResults(oldRows, newRows);
    const players = (await listParticipants(match.id)).filter((p) => p.status === 'settled' || p.status === 'joined');

    for (const p of players) {
      const row = sheet[p.uid];
      if (!row) continue;
      const ch = changes.find((c) => c.uid === p.uid);
      out.total += 1;
      if (ch) {
        const key = `winfix-${match.id}-${p.joinedAt}-v${version}`;
        if (ch.delta > 0) {
          const r = await creditWallet(p.uid, 'winnings', ch.delta, key);
          if (!r.ok) {
            out.errors.push(`${p.inGameName}: ${r.error}`);
            continue;
          }
          out.amount = r2(out.amount + ch.delta);
        } else {
          const r = await deductAvailable(p.uid, Math.abs(ch.delta), key);
          if (!r.ok) {
            out.errors.push(`${p.inGameName}: ${r.error}`);
            continue;
          }
          out.amount = r2(out.amount + ch.delta);
          if ((r.shortfall || 0) > 0) out.shortfalls.push(`${p.inGameName}: ${r.shortfall} Coins could not be taken back (already withdrawn/spent)`);
        }
        await logTx(p.uid, {
          id: `WINFIX-${match.id}-v${version}`,
          type: ch.delta > 0 ? 'match_win' : 'adjustment',
          title: `Result corrected: ${match.title} (${ch.oldPrize} Coins → ${ch.newPrize} Coins)`,
          amount: Math.abs(ch.delta),
          isCredit: ch.delta > 0,
          referenceId: `WINFIX-${match.id}`,
        });
        await notifyUser(
          p.uid,
          'Match Result Corrected',
          `${match.title}: your prize was corrected from ${ch.oldPrize} Coins to ${ch.newPrize} Coins. ${ch.delta > 0 ? `${ch.delta} Coins added to Winnings.` : `${Math.abs(ch.delta)} Coins adjusted from your wallet.`}`,
          'reward',
          `WINFIX-${match.id}-v${version}`
        );
      }
      await update(ref(db), {
        [`matchParticipants/${match.id}/${p.uid}/status`]: 'settled',
        [`matchParticipants/${match.id}/${p.uid}/kills`]: row.kills,
        [`matchParticipants/${match.id}/${p.uid}/rank`]: row.rank,
        [`matchParticipants/${match.id}/${p.uid}/prize`]: row.prize,
        [`userMatches/${p.uid}/${match.id}/kills`]: row.kills,
        [`userMatches/${p.uid}/${match.id}/rank`]: row.rank,
        [`userMatches/${p.uid}/${match.id}/prize`]: row.prize,
      });
      out.refunded += 1;
    }

    if (out.errors.length === 0) {
      const top = newRows.filter((r) => r.prize > 0).sort((a, b) => b.prize - a.prize)[0];
      await update(ref(db, `matches/${match.id}`), {
        results: sheet,
        resultsVersion: version,
        winner: top ? { playerName: top.inGameName, kills: top.kills, prizeWon: top.prize } : null,
      });
      void logAudit('match.results.edit', `${match.title}: ${changes.length} player(s) corrected (v${version})`);
      out.ok = true;
    }
    return out;
  } catch (e) {
    out.errors.push(friendlyError(e));
    return out;
  }
}
