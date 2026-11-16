/**
 * Challenge (1v1 / team duel) settlement. Stakes are taken from players when they create/accept
 * (escrow). Every payout/refund is executed by the admin (the database rules do not let a player
 * raise any wallet), exactly once, using the exact amounts recorded when the stakes were taken.
 */
import { ref, get, set, update, runTransaction } from 'firebase/database';
import { db } from '../config/firebase';
import { creditAlloc, creditWallet, readLedgerAlloc, logTx, allocTotal, friendlyError, OpResult } from './wallet';
import { notifyUser } from './notify';
import { r2 } from '../utils/format';
import { evaluateMatchResults } from '../utils/challenges';
import type { ChallengeItem } from '../types/challenges';

export type Outcome = { type: 'winner'; winnerId: string } | { type: 'refund' };

/** Which outcome should happen automatically (no admin decision needed), if any. */
export function autoOutcome(c: ChallengeItem): Outcome | null {
  if (c.status === 'CANCELLED' || c.status === 'REJECTED') return { type: 'refund' };
  if (c.status === 'COMPLETED' && c.challengerResult && c.opponentResult) {
    const ev = evaluateMatchResults(c);
    if (ev.status === 'COMPLETED' && ev.winnerUserId) return { type: 'winner', winnerId: ev.winnerUserId };
  }
  return null;
}

export async function settleChallenge(c: ChallengeItem, outcome: Outcome, note = ''): Promise<OpResult> {
  try {
    const lock = await runTransaction(ref(db, `challengeSettlements/${c.id}`), (cur: any) => {
      if (cur && cur.status === 'done') return; // already settled
      return { status: 'settling', outcome, at: Date.now() };
    });
    if (!lock.committed) return { ok: false, error: 'Already settled.' };

    const cKey = `chal-${c.id}-c`;
    const oKey = `chal-${c.id}-o`;
    const cPaid = await readLedgerAlloc(c.challenger.userId, cKey);
    const oPaid = c.opponent ? await readLedgerAlloc(c.opponent.userId, oKey) : null;

    if (outcome.type === 'winner') {
      if (!cPaid || !oPaid) {
        await set(ref(db, `challengeSettlements/${c.id}`), { status: 'review', at: Date.now(), reason: 'A stake is missing – check manually.' });
        return { ok: false, error: 'Safety check: one player has not paid the stake. Not paying out – check manually.' };
      }
      const stake = Math.min(allocTotal(cPaid), allocTotal(oPaid));
      const prize = Math.min(r2(c.prizePool), r2(stake * 2));
      const r = await creditWallet(outcome.winnerId, 'winnings', prize, `chal-win-${c.id}`);
      if (!r.ok) return r;
      await logTx(outcome.winnerId, { id: `CHW-${c.id}`, type: 'match_win', title: `Challenge won: ${c.title}`, amount: prize, isCredit: true, referenceId: c.id });
      const loser = outcome.winnerId === c.challenger.userId ? c.opponent?.userId : c.challenger.userId;
      await notifyUser(outcome.winnerId, 'Challenge Won! 🏆', `${c.title}: ${prize} Coins added to your Winnings wallet.`, 'reward', `CHW-${c.id}`);
      if (loser) await notifyUser(loser, 'Challenge Result', `${c.title}: opponent was declared the winner.`, 'match', `CHL-${c.id}`);
      await update(ref(db, `challenges/${c.id}`), { status: 'COMPLETED', verifiedWinnerId: outcome.winnerId });
    } else {
      const sides: [string | undefined, WalletAllocOrNull, string][] = [
        [c.challenger.userId, cPaid, 'c'],
        [c.opponent?.userId, oPaid, 'o'],
      ];
      for (const [uid, alloc, tag] of sides) {
        if (!uid || !alloc || allocTotal(alloc) <= 0) continue;
        const r = await creditAlloc(uid, alloc, `chal-refund-${c.id}-${tag}`);
        if (!r.ok) return r;
        await logTx(uid, { id: `CHR-${c.id}-${tag}`, type: 'refund', title: `Challenge refund: ${c.title}`, amount: allocTotal(alloc), isCredit: true, referenceId: c.id });
        await notifyUser(uid, 'Challenge Refund 💸', `${c.title}: ${allocTotal(alloc)} Coins returned to the wallet(s) you paid from.${note ? ` (${note})` : ''}`, 'reward', `CHR-${c.id}-${tag}`);
      }
      if (c.status !== 'REJECTED') await update(ref(db, `challenges/${c.id}`), { status: 'CANCELLED' });
    }
    await update(ref(db, `challengeSettlements/${c.id}`), { status: 'done', doneAt: Date.now() });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

type WalletAllocOrNull = Awaited<ReturnType<typeof readLedgerAlloc>>;

export const getSettlement = async (id: string) => (await get(ref(db, `challengeSettlements/${id}`))).val();
