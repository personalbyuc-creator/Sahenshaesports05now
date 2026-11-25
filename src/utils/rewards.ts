/**
 * Pure calculation logic for Sahensha e-Sport
 * Tickets progression, Spin Wheel math, Scratch cards, and Wallet rules.
 */

export interface WheelSegment {
  id: string;
  label: string;
  value: number;
  type: 'no_luck' | 'coins' | 'mini_jackpot' | 'mega_jackpot';
  color: string;
  weight: number; // probability weight (all weights add up to 100 = percent chance)
}

/**
 * Spin wheel (8 slices). The SERVER picks the result (api/bonus/spin) with the same weights, so keep both lists identical.
 *   No Luck 50%  |  1 Coins 22%  |  2 Coins 15%  |  3 Coins 8%  |  4 Coins 4%  |  Mega Jackpot 7 Coins only 1%
 * Average payout = 0.99 Coins per spin. Everything is credited to the Bonus wallet.
 */
export const WHEEL_SEGMENTS: WheelSegment[] = [
  { id: 'nl1', label: 'NO LUCK', value: 0, type: 'no_luck', color: '#334155', weight: 17 },
  { id: 'r1', label: '1', value: 1, type: 'coins', color: '#10b981', weight: 22 },
  { id: 'nl2', label: 'NO LUCK', value: 0, type: 'no_luck', color: '#475569', weight: 17 },
  { id: 'r2', label: '2', value: 2, type: 'coins', color: '#06b6d4', weight: 15 },
  { id: 'nl3', label: 'NO LUCK', value: 0, type: 'no_luck', color: '#334155', weight: 16 },
  { id: 'r3', label: '3', value: 3, type: 'coins', color: '#eab308', weight: 8 },
  { id: 'r4', label: '4', value: 4, type: 'coins', color: '#f97316', weight: 4 },
  { id: 'mega', label: 'JACKPOT 7', value: 7, type: 'mega_jackpot', color: '#ec4899', weight: 1 },
];

/**
 * Calculates spin ticket progress and newly earned tickets based on declared matches with entryFee >= 10.
 */
export function calculateSpinProgress(validMatchesCount: number): { tickets: number; progress: number; needed: number } {
  const needed = 5;
  const tickets = Math.floor(validMatchesCount / needed);
  const progress = validMatchesCount % needed;
  return { tickets, progress, needed };
}

/**
 * Calculates scratch card progress and newly earned cards based on declared matches with entryFee >= 5.
 */
export function calculateScratchProgress(validMatchesCount: number): { cards: number; progress: number; needed: number } {
  const needed = 7;
  const cards = Math.floor(validMatchesCount / needed);
  const progress = validMatchesCount % needed;
  return { cards, progress, needed };
}

/**
 * Picks a random segment according to weights
 */
export function pickWheelSegment(randomFloat = Math.random()): WheelSegment {
  const totalWeight = WHEEL_SEGMENTS.reduce((sum, s) => sum + s.weight, 0);
  let threshold = randomFloat * totalWeight;

  for (const segment of WHEEL_SEGMENTS) {
    if (threshold < segment.weight) {
      return segment;
    }
    threshold -= segment.weight;
  }
  return WHEEL_SEGMENTS[0]; // fallback: No Luck
}

/**
 * Calculates angle for chosen segment index (6 segments = 60 deg each)
 */
export function getSegmentCenterAngle(segmentIndex: number): number {
  const count = WHEEL_SEGMENTS.length;
  const sliceAngle = 360 / count;
  // Segment index 0 is at top (offset by half slice)
  return segmentIndex * sliceAngle + sliceAngle / 2;
}

/**
 * Wallet balances logic
 */
export interface WalletState {
  deposit: number;
  winnings: number;
  bonus: number;
}

export function calculateTotalBalance(wallet: WalletState): number {
  return +(wallet.deposit + wallet.winnings + wallet.bonus).toFixed(2);
}

/** IFSC: 4 letters, a zero, then 6 letters/digits (e.g. SBIN0001234). */
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export const MIN_WITHDRAWAL = 50;
/** Withdrawal requests allowed per day: normal players 1, VIP players 3. */
export const WITHDRAW_LIMIT_NORMAL = 1;
export const WITHDRAW_LIMIT_VIP = 3;
export const dailyWithdrawLimitFor = (isVip: boolean): number => (isVip ? WITHDRAW_LIMIT_VIP : WITHDRAW_LIMIT_NORMAL);
/** Start (00:00 local time) of the current day, in ms. */
export const startOfToday = (now = Date.now()): number => {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
/** VIP members get a 20% lower minimum withdrawal. */
export const minWithdrawalFor = (isVip: boolean): number => (isVip ? Math.round(MIN_WITHDRAWAL * 0.8) : MIN_WITHDRAWAL);

export function validateWithdrawal(
  amount: number,
  winningsBalance: number,
  payoutMethod: 'upi' | 'bank' | 'redeem',
  payoutAddress: string,
  isVip = false,
  ifsc = '',
  contact: { whatsapp?: string; telegram?: string } = {}
): { valid: boolean; error?: string } {
  if (isNaN(amount) || amount <= 0) {
    return { valid: false, error: 'Please enter a valid positive amount.' };
  }
  const min = minWithdrawalFor(isVip);
  if (amount < min) {
    return { valid: false, error: `Minimum withdrawal limit is ${min} Coins.` };
  }
  if (amount > winningsBalance) {
    return { valid: false, error: 'Cannot withdraw more than your Winnings Balance.' };
  }
  if (payoutMethod === 'redeem') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(payoutAddress.trim())) return { valid: false, error: 'Enter a valid e-mail address for the redeem code.' };
    if (!/^[0-9]{10,15}$/.test(String(contact.whatsapp || '').replace(/[\s+-]/g, ''))) return { valid: false, error: 'Enter a valid WhatsApp number (10-15 digits).' };
    const tg = String(contact.telegram || '').trim();
    if (tg && !/^@?[A-Za-z0-9_]{5,32}$/.test(tg)) return { valid: false, error: 'Telegram username is not valid (leave it empty if you do not have one).' };
    return { valid: true };
  }
  if (payoutMethod === 'upi') {
    if (!payoutAddress.includes('@') || payoutAddress.trim().length < 5) {
      return { valid: false, error: 'Invalid UPI ID format (e.g. mobile@upi).' };
    }
  } else {
    if (payoutAddress.trim().length < 9) {
      return { valid: false, error: 'Please enter a valid Bank Account Number.' };
    }
    if (!IFSC_REGEX.test(ifsc.trim().toUpperCase())) {
      return { valid: false, error: 'Enter a valid 11-character IFSC code (e.g. SBIN0001234).' };
    }
  }
  return { valid: true };
}

export interface WithdrawalFeeCalculation {
  fee: number;
  netAmount: number;
  ratePercent: number;
  isInstant: boolean;
  etaText: string;
}

/** Tax (in %) taken from an Instant withdrawal. VIP members never pay it. Change the number here to change the tax. */
export const INSTANT_TAX_PERCENT = 4;

/** Keeps a (possibly admin-edited) tax % inside a safe range. */
export const safeTaxPercent = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(50, Math.max(0, n)) : INSTANT_TAX_PERCENT;
};

/**
 * Calculates withdrawal charges:
 * Standard withdrawal: 0 Coins tax, paid in 4-6 hours (never later than 24 hours)
 * Instant withdrawal: tax of INSTANT_TAX_PERCENT for normal users (0 Coins for VIP), paid in 1-2 hours
 */
export function calculateWithdrawalFee(amount: number, isInstant: boolean, isVip = false, taxPercent: number = INSTANT_TAX_PERCENT, vipTaxDiscountPct = 100): WithdrawalFeeCalculation {
  const pct = safeTaxPercent(taxPercent);
  if (isNaN(amount) || amount <= 0) {
    return { fee: 0, netAmount: 0, ratePercent: 0, isInstant, etaText: 'N/A' };
  }
  if (!isInstant) {
    return {
      fee: 0,
      netAmount: amount,
      ratePercent: 0,
      isInstant: false,
      etaText: '4 to 6 Hours (Max 24 Hours • 0 Coins Tax)',
    };
  }
  const cut = isVip ? Math.max(0, Math.min(100, Number(vipTaxDiscountPct))) : 0; // % of the tax a VIP does not pay
  if (isVip && cut >= 100) {
    return { fee: 0, netAmount: amount, ratePercent: 0, isInstant: true, etaText: '⚡ Within 1-2 Hours (Instant • VIP: 0% tax)' };
  }
  if (isVip && pct > 0) {
    const vipPct = Math.round(pct * (100 - cut)) / 100;
    const vfee = vipPct > 0 ? Math.max(1, Math.round((amount * vipPct) / 100)) : 0;
    return { fee: vfee, netAmount: amount - vfee, ratePercent: vipPct, isInstant: true, etaText: `⚡ Within 1-2 Hours (Instant • VIP: ${vipPct}% tax)` };
  }
  const fee = pct > 0 ? Math.max(1, Math.round((amount * pct) / 100)) : 0;
  const netAmount = amount - fee;
  return {
    fee,
    netAmount,
    ratePercent: pct,
    isInstant: true,
    etaText: '⚡ Within 1-2 Hours (Instant)',
  };
}

/** Most that the Bonus wallet may pay of one entry fee (e.g. 10% of 50 Coins = 5 Coins). Rounded DOWN to paise. */
export const bonusCap = (fee: number, bonusPct: number): number => Math.floor(Math.max(0, fee) * Math.max(0, bonusPct) * 100 + 1e-6) / 100;

/**
 * Entry-fee allocation: the Bonus wallet pays at most `bonusPct` of a fee (default rule: 10%), the rest
 * comes from the Deposit wallet first and then the Winnings wallet. If there is no bonus the whole fee
 * is Deposit → Winnings. Returns null when the player cannot afford it.
 * (Old code compared against the TOTAL balance, which let winnings go negative.)
 */
export interface FeeAllocation {
  bonus: number;
  deposit: number;
  winnings: number;
}

export function computeFeeAllocation(
  amount: number,
  wallet: WalletState,
  bonusPct = 0
): FeeAllocation | null {
  const fee = Math.round(amount * 100) / 100;
  if (!(fee > 0)) return null;
  const bonus = Math.min(Math.max(0, wallet.bonus), bonusCap(fee, bonusPct));
  let rest = +(fee - bonus).toFixed(2);
  const deposit = Math.min(Math.max(0, wallet.deposit), rest);
  rest = +(rest - deposit).toFixed(2);
  if (rest > Math.max(0, wallet.winnings) + 1e-9) return null;
  return { bonus, deposit, winnings: rest };
}

/**
 * Promo / gift code validation. Codes live in Firebase (`promoCodes/<CODE>`) and are created by the
 * admin. A code gives BONUS (Bonus wallet – the default) or CASH (Deposit wallet).
 */
export interface PromoResult {
  valid: boolean;
  type?: 'cash' | 'bonus';
  amount?: number;
  message: string;
}

export function validatePromoRecord(
  code: string,
  record: { type?: string; amount?: number; maxUses?: number; used?: number; active?: boolean } | null
): PromoResult {
  const clean = code.trim().toUpperCase();
  if (!clean) return { valid: false, message: 'Please enter a code.' };
  if (!record || record.active === false) {
    return { valid: false, message: 'Invalid or expired code. Please verify.' };
  }
  if ((record.maxUses ?? 0) > 0 && (record.used ?? 0) >= (record.maxUses ?? 0)) {
    return { valid: false, message: 'This code has reached its usage limit.' };
  }
  const amount = Number(record.amount) || 0;
  if ((record.type !== 'cash' && record.type !== 'bonus') || amount <= 0) {
    return { valid: false, message: 'Invalid or expired code. Please verify.' };
  }
  return record.type === 'cash'
    ? { valid: true, type: 'cash', amount, message: `${amount} Coins added to your Deposit wallet!` }
    : { valid: true, type: 'bonus', amount, message: `${amount} Coins bonus added to your Bonus wallet!` };
}
