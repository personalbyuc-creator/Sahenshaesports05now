/**
 * Pure calculation logic for Sahensha e-Sport
 * Tickets progression, Spin Wheel math, Scratch cards, and Wallet rules.
 */

export interface WheelSegment {
  id: string;
  label: string;
  value: number;
  type: 'coins' | 'mini_jackpot' | 'mega_jackpot';
  color: string;
  weight: number; // probability weight
}

export const WHEEL_SEGMENTS: WheelSegment[] = [
  { id: 'mega', label: '500\nMEGA\nJACKPOT', value: 500, type: 'mega_jackpot', color: '#ec4899', weight: 1 },
  { id: '1', label: '1', value: 1, type: 'coins', color: '#64748b', weight: 40 },
  { id: '2', label: '2', value: 2, type: 'coins', color: '#06b6d4', weight: 25 },
  { id: '5', label: '5', value: 5, type: 'coins', color: '#10b981', weight: 20 },
  { id: '10', label: '10', value: 10, type: 'coins', color: '#f97316', weight: 10 },
  { id: 'mini', label: '50\nMINI\nJACKPOT', value: 50, type: 'mini_jackpot', color: '#eab308', weight: 4 },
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
  return WHEEL_SEGMENTS[1]; // fallback 1 coin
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

export function validateWithdrawal(
  amount: number,
  winningsBalance: number,
  payoutMethod: 'upi' | 'bank',
  payoutAddress: string
): { valid: boolean; error?: string } {
  if (isNaN(amount) || amount <= 0) {
    return { valid: false, error: 'Please enter a valid positive amount.' };
  }
  if (amount < 50) {
    return { valid: false, error: 'Minimum withdrawal limit is ₹50.' };
  }
  if (amount > winningsBalance) {
    return { valid: false, error: 'Cannot withdraw more than your Winnings Balance.' };
  }
  if (payoutMethod === 'upi') {
    if (!payoutAddress.includes('@') || payoutAddress.trim().length < 5) {
      return { valid: false, error: 'Invalid UPI ID format (e.g. mobile@upi).' };
    }
  } else {
    if (payoutAddress.trim().length < 9) {
      return { valid: false, error: 'Please enter a valid Bank Account Number.' };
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

/**
 * Calculates withdrawal charges:
 * Normal withdrawal: 0% fee (₹0 charges)
 * Instant withdrawal: 2% fee
 */
export function calculateWithdrawalFee(amount: number, isInstant: boolean): WithdrawalFeeCalculation {
  if (isNaN(amount) || amount <= 0) {
    return { fee: 0, netAmount: 0, ratePercent: 0, isInstant, etaText: 'N/A' };
  }
  if (!isInstant) {
    return {
      fee: 0,
      netAmount: amount,
      ratePercent: 0,
      isInstant: false,
      etaText: '2 to 4 Hours (100% Free - ₹0 Charges)',
    };
  }
  const fee = Math.max(1, Math.round(amount * 0.02));
  const netAmount = amount - fee;
  return {
    fee,
    netAmount,
    ratePercent: 2,
    isInstant: true,
    etaText: '⚡ Within 5-10 Minutes (Instant)',
  };
}

/**
 * Entry-fee allocation: Bonus can pay at most `bonusPct` of a fee, the rest comes from
 * Deposit first, then Winnings. Returns null when the player cannot afford it.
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
  bonusPct = 0.25
): FeeAllocation | null {
  const fee = Math.round(amount * 100) / 100;
  if (!(fee > 0)) return null;
  const bonus = Math.min(Math.max(0, wallet.bonus), Math.floor(fee * bonusPct));
  let rest = +(fee - bonus).toFixed(2);
  const deposit = Math.min(Math.max(0, wallet.deposit), rest);
  rest = +(rest - deposit).toFixed(2);
  if (rest > Math.max(0, wallet.winnings) + 1e-9) return null;
  return { bonus, deposit, winnings: rest };
}

/**
 * Promo / gift code validation. Codes now live in Firebase (`promoCodes/<CODE>`) and are
 * created by the admin, so nothing is hard-coded in the app bundle any more.
 */
export interface PromoResult {
  valid: boolean;
  type?: 'bonus' | 'ticket' | 'scratch';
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
  const type = record.type as PromoResult['type'];
  const amount = Number(record.amount) || 0;
  if (!type || amount <= 0) return { valid: false, message: 'Invalid or expired code. Please verify.' };
  const label =
    type === 'ticket'
      ? `${amount} Free Spin ticket(s) granted!`
      : type === 'scratch'
      ? `${amount} Free Scratch Card(s) added!`
      : `₹${amount} credited to your Bonus wallet!`;
  return { valid: true, type, amount, message: label };
}
