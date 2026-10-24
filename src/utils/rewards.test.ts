import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSpinProgress,
  calculateScratchProgress,
  pickWheelSegment,
  calculateTotalBalance,
  validateWithdrawal,
  calculateWithdrawalFee,
  validatePromoRecord,
  computeFeeAllocation,
  WHEEL_SEGMENTS
} from './rewards';

test('spin ticket progress gives 1 ticket per 5 matches', () => {
  assert.deepEqual(calculateSpinProgress(0), { tickets: 0, progress: 0, needed: 5 });
  assert.deepEqual(calculateSpinProgress(4), { tickets: 0, progress: 4, needed: 5 });
  assert.deepEqual(calculateSpinProgress(5), { tickets: 1, progress: 0, needed: 5 });
  assert.deepEqual(calculateSpinProgress(12), { tickets: 2, progress: 2, needed: 5 });
});

test('scratch card progress gives 1 card per 7 matches', () => {
  assert.deepEqual(calculateScratchProgress(0), { cards: 0, progress: 0, needed: 7 });
  assert.deepEqual(calculateScratchProgress(6), { cards: 0, progress: 6, needed: 7 });
  assert.deepEqual(calculateScratchProgress(7), { cards: 1, progress: 0, needed: 7 });
  assert.deepEqual(calculateScratchProgress(15), { cards: 2, progress: 1, needed: 7 });
});

test('pickWheelSegment picks segments proportionally and returns valid item', () => {
  // Test lower bound picks mega jackpot
  const mega = pickWheelSegment(0.001);
  assert.equal(mega.id, 'mega');
  assert.equal(mega.value, 500);

  // Wheel segments sum to 100
  const sumWeights = WHEEL_SEGMENTS.reduce((s, seg) => s + seg.weight, 0);
  assert.equal(sumWeights, 100);
});

test('calculateTotalBalance computes deposit + winnings + bonus correctly', () => {
  assert.equal(calculateTotalBalance({ deposit: 100.5, winnings: 250, bonus: 25.25 }), 375.75);
  assert.equal(calculateTotalBalance({ deposit: 0, winnings: 0, bonus: 0 }), 0);
});

test('validateWithdrawal enforces business constraints', () => {
  // Negative or zero amount
  assert.equal(validateWithdrawal(0, 100, 'upi', 'user@okaxis').valid, false);

  // Minimum threshold ₹50
  assert.equal(validateWithdrawal(40, 100, 'upi', 'user@okaxis').valid, false);

  // Exceeds winnings balance
  assert.equal(validateWithdrawal(150, 100, 'upi', 'user@okaxis').valid, false);

  // Invalid UPI format
  assert.equal(validateWithdrawal(60, 100, 'upi', 'invalidupistring').valid, false);

  // Valid withdrawal
  assert.equal(validateWithdrawal(80, 100, 'upi', 'gamer@upi').valid, true);
});

test('calculateWithdrawalFee handles 0% standard free vs 2% instant fee', () => {
  // Normal withdrawal has zero charges (0% fee, full net payout)
  const standard = calculateWithdrawalFee(100, false);
  assert.equal(standard.fee, 0);
  assert.equal(standard.netAmount, 100);
  assert.equal(standard.ratePercent, 0);

  // Instant withdrawal has 2% fee
  const instant100 = calculateWithdrawalFee(100, true);
  assert.equal(instant100.fee, 2);
  assert.equal(instant100.netAmount, 98);
  assert.equal(instant100.ratePercent, 2);

  const instant500 = calculateWithdrawalFee(500, true);
  assert.equal(instant500.fee, 10);
  assert.equal(instant500.netAmount, 490);
});

test('validatePromoRecord validates admin-created codes', () => {
  const ok = validatePromoRecord('sahensha50', { type: 'bonus', amount: 50, maxUses: 10, used: 3, active: true });
  assert.equal(ok.valid, true);
  assert.equal(ok.type, 'bonus');
  assert.equal(ok.amount, 50);

  assert.equal(validatePromoRecord('X', null).valid, false);
  assert.equal(validatePromoRecord('X', { type: 'bonus', amount: 5, maxUses: 2, used: 2, active: true }).valid, false);
  assert.equal(validatePromoRecord('X', { type: 'bonus', amount: 5, maxUses: 2, used: 0, active: false }).valid, false);
  assert.equal(validatePromoRecord('', { type: 'bonus', amount: 5 }).valid, false);
});

test('computeFeeAllocation uses bonus (max 25%), then deposit, then winnings', () => {
  // Fee 100 -> bonus capped at 25 even if more bonus is available
  assert.deepEqual(computeFeeAllocation(100, { deposit: 200, winnings: 0, bonus: 80 }), { bonus: 25, deposit: 75, winnings: 0 });
  // Not enough deposit -> falls back to winnings
  assert.deepEqual(computeFeeAllocation(50, { deposit: 10, winnings: 100, bonus: 0 }), { bonus: 0, deposit: 10, winnings: 40 });
  // Total balance is enough only because of bonus that cannot be used -> must be rejected
  assert.equal(computeFeeAllocation(100, { deposit: 0, winnings: 0, bonus: 100 }), null);
  // Exactly affordable
  assert.deepEqual(computeFeeAllocation(40, { deposit: 30, winnings: 0, bonus: 10 }), { bonus: 10, deposit: 30, winnings: 0 });
  assert.equal(computeFeeAllocation(0, { deposit: 10, winnings: 0, bonus: 0 }), null);
});
