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
  bonusCap,
  minWithdrawalFor,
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
  // lowest random value picks the first segment (No Luck)
  const first = pickWheelSegment(0.001);
  assert.equal(first.id, 'nl1');
  assert.equal(first.value, 0);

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

  // Minimum threshold 50 Coins
  assert.equal(validateWithdrawal(40, 100, 'upi', 'user@okaxis').valid, false);

  // Exceeds winnings balance
  assert.equal(validateWithdrawal(150, 100, 'upi', 'user@okaxis').valid, false);

  // Invalid UPI format
  assert.equal(validateWithdrawal(60, 100, 'upi', 'invalidupistring').valid, false);

  // Valid withdrawal
  assert.equal(validateWithdrawal(80, 100, 'upi', 'gamer@upi').valid, true);
});

test('calculateWithdrawalFee handles 0% standard free vs 4% instant fee', () => {
  // Normal withdrawal has zero charges (0% fee, full net payout)
  const standard = calculateWithdrawalFee(100, false);
  assert.equal(standard.fee, 0);
  assert.equal(standard.netAmount, 100);
  assert.equal(standard.ratePercent, 0);

  // Instant withdrawal has 4% fee
  const instant100 = calculateWithdrawalFee(100, true);
  assert.equal(instant100.fee, 4);
  assert.equal(instant100.netAmount, 96);
  assert.equal(instant100.ratePercent, 4);

  const instant500 = calculateWithdrawalFee(500, true);
  assert.equal(instant500.fee, 20);
  assert.equal(instant500.netAmount, 480);
  // admin-edited percentage
  assert.equal(calculateWithdrawalFee(500, true, false, 5).fee, 25);
});

test('validatePromoRecord validates admin-created cash codes', () => {
  const ok = validatePromoRecord('sahensha50', { type: 'cash', amount: 50, maxUses: 10, used: 3, active: true });
  assert.equal(ok.valid, true);
  assert.equal(ok.type, 'cash');
  assert.equal(ok.amount, 50);
  // 'bonus' codes go to the Bonus wallet, 'cash' codes to the Deposit wallet
  assert.equal(validatePromoRecord('OLD', { type: 'bonus', amount: 5 }).type, 'bonus');
  assert.equal(validatePromoRecord('CASH', { type: 'cash', amount: 5 }).type, 'cash');
  assert.equal(validatePromoRecord('X', null).valid, false);
  assert.equal(validatePromoRecord('X', { type: 'cash', amount: 5, maxUses: 2, used: 2, active: true }).valid, false);
  assert.equal(validatePromoRecord('X', { type: 'cash', amount: 5, maxUses: 2, used: 0, active: false }).valid, false);
  assert.equal(validatePromoRecord('X', { type: 'ticket', amount: 1 }).valid, false);
  assert.equal(validatePromoRecord('', { type: 'cash', amount: 5 }).valid, false);
});

test('computeFeeAllocation: no bonus pct => deposit first, then winnings', () => {
  assert.deepEqual(computeFeeAllocation(100, { deposit: 200, winnings: 0, bonus: 80 }), { bonus: 0, deposit: 100, winnings: 0 });
  assert.deepEqual(computeFeeAllocation(50, { deposit: 10, winnings: 100, bonus: 0 }), { bonus: 0, deposit: 10, winnings: 40 });
  assert.equal(computeFeeAllocation(100, { deposit: 0, winnings: 0, bonus: 100 }), null);
  assert.deepEqual(computeFeeAllocation(40, { deposit: 40, winnings: 0, bonus: 0 }), { bonus: 0, deposit: 40, winnings: 0 });
  assert.equal(computeFeeAllocation(0, { deposit: 10, winnings: 0, bonus: 0 }), null);
});

test('computeFeeAllocation: bonus pays at most 10%, rest deposit then winnings', () => {
  // 50 Coins entry, plenty of bonus -> 5 Coins bonus + 45 Coins deposit
  assert.deepEqual(computeFeeAllocation(50, { deposit: 100, winnings: 100, bonus: 100 }, 0.1), { bonus: 5, deposit: 45, winnings: 0 });
  // not enough deposit -> remaining from winnings
  assert.deepEqual(computeFeeAllocation(50, { deposit: 20, winnings: 100, bonus: 100 }, 0.1), { bonus: 5, deposit: 20, winnings: 25 });
  // bonus wallet smaller than the 10% cap -> only what exists
  assert.deepEqual(computeFeeAllocation(100, { deposit: 100, winnings: 0, bonus: 3 }, 0.1), { bonus: 3, deposit: 97, winnings: 0 });
  // no bonus -> deposit, then winnings
  assert.deepEqual(computeFeeAllocation(30, { deposit: 10, winnings: 50, bonus: 0 }, 0.1), { bonus: 0, deposit: 10, winnings: 20 });
  // 5 Coins entry: 10% = 0.5 Coins
  assert.deepEqual(computeFeeAllocation(5, { deposit: 10, winnings: 0, bonus: 10 }, 0.1), { bonus: 0.5, deposit: 4.5, winnings: 0 });
  // cannot afford (bonus cannot cover more than 10%)
  assert.equal(computeFeeAllocation(100, { deposit: 0, winnings: 0, bonus: 100 }, 0.1), null);
});

test('bonusCap rounds down to paise', () => {
  assert.equal(bonusCap(50, 0.1), 5);
  assert.equal(bonusCap(29, 0.1), 2.9);
  assert.equal(bonusCap(0, 0.1), 0);
});

test('VIP: no fee on instant withdrawal and lower minimum', () => {
  assert.equal(calculateWithdrawalFee(500, true).fee, 20);
  assert.equal(calculateWithdrawalFee(500, true, true).fee, 0);
  assert.equal(validateWithdrawal(45, 100, 'upi', 'a@upi').valid, false);
  assert.equal(validateWithdrawal(45, 100, 'upi', 'a@upi', true).valid, true);
  assert.equal(minWithdrawalFor(true), 40);
});


test('wheel: 50% No Luck, 1 Coins-4, Coins 1% mega jackpot of 7 Coins', () => {
  const pct = (f: (x: (typeof WHEEL_SEGMENTS)[number]) => boolean) => WHEEL_SEGMENTS.filter(f).reduce((a, x) => a + x.weight, 0);
  assert.equal(pct((x) => x.type === 'no_luck'), 50);
  assert.equal(pct((x) => x.type === 'mega_jackpot'), 1);
  assert.equal(pct((x) => x.value === 1), 22);
  assert.equal(pct((x) => x.value === 2), 15);
  assert.equal(pct((x) => x.value === 3), 8);
  assert.equal(pct((x) => x.value === 4), 4);
  assert.equal(Math.max(...WHEEL_SEGMENTS.map((x) => x.value)), 7);
  for (let i = 0; i < 200; i++) assert.ok(pickWheelSegment(i / 200).value <= 7);
});

test('bank withdrawals need a valid IFSC code', () => {
  assert.equal(validateWithdrawal(80, 100, 'bank', '123456789012').valid, false);
  assert.equal(validateWithdrawal(80, 100, 'bank', '123456789012', false, 'BADCODE').valid, false);
  assert.equal(validateWithdrawal(80, 100, 'bank', '123456789012', false, 'sbin0001234').valid, true);
});

test('instant payout: tax for normal users, none for VIP; standard has no tax', () => {
  assert.equal(calculateWithdrawalFee(100, true).fee, 4);
  assert.equal(calculateWithdrawalFee(100, true, true).fee, 0);
  assert.equal(calculateWithdrawalFee(100, false).fee, 0);
  assert.ok(calculateWithdrawalFee(100, true).etaText.includes('1-2 Hours'));
  assert.ok(calculateWithdrawalFee(100, false).etaText.includes('4 to 6 Hours'));
});
