export type ScreenType =
  | 'login'
  | 'register'
  | 'loading'
  | 'home'
  | 'matches'
  | 'match_detail'
  | 'hall_of_fame'
  | 'earn'
  | 'spin_to_win'
  | 'scratch_card'
  | 'refer_earn'
  | 'lucky_draw'
  | 'wallet'
  | 'profile'
  | 'ai_help'
  | 'vip'
  | 'bonus'
  | 'notifications'
  | 'live_chat'
  | 'challenge_mode'
  | 'challenge_detail'
  | 'challenge_admin'
  | 'grand_league'
  | 'admin_panel';

export type BottomTab = 'rank' | 'earn' | 'home' | 'wallet' | 'profile';

export interface UserProfile {
  name: string;
  email: string;
  inviteCode: string;
  isVip: boolean;
  vipDaysLeft: number;
  level: number;
  loginStreak: number;
  friendsInvited: number;
  bonusEarned: number;
  avatarUrl?: string;
  referredBy?: string;
  /** Epoch ms when the VIP pass ends. Written by the server (VIP purchase) or the admin only. */
  vipUntil?: number;
}

export type MatchStatus = 'upcoming' | 'ongoing' | 'results' | 'cancelled';

export interface MatchResultRow {
  uid: string;
  inGameName: string;
  rank: number;
  kills: number;
  killPrize: number;
  rankPrize: number;
  /** Final amount credited to the player's Winnings wallet. */
  prize: number;
}

export interface Match {
  id: string;
  gameId: string;
  title: string;
  map: string;
  matchType: 'Solo' | 'Duo' | 'Squad';
  perspective: 'TPP' | 'FPP';
  entryFee: number;
  perKill: number;
  totalPrize: number;
  /** Display text, e.g. "Today 08:30 PM" (auto generated from startAt when available). */
  scheduleTime: string;
  /** Epoch ms of the scheduled start. */
  startAt?: number;
  status: MatchStatus;
  totalSlots: number;
  filledSlots: number;
  /** Prize for rank 1, 2, 3 ... (used to pre-fill result sheet). */
  rankPrizes?: number[];
  /** Tournament rules shown on the match page (one rule per line). */
  rules?: string;
  /** Optional banner picture (upload or link). Shown in the match card under the time line and on the match page. */
  image?: string;
  /** True once the admin has released Room ID & Password to joined players. */
  roomReleased?: boolean;
  roomReleasedAt?: number;
  createdAt?: number;
  cancelReason?: string;
  cancelledAt?: number;
  resultsAt?: number;
  /** Prize sheet saved while results are being credited. */
  results?: Record<string, MatchResultRow> | MatchResultRow[];
  winner?: {
    playerName: string;
    kills: number;
    prizeWon: number;
  };
}

export interface MatchRoom {
  roomId: string;
  roomPassword: string;
  releasedAt: number;
  /** Optional YouTube live-stream link shown next to the Room ID / Password (tap = opens YouTube). */
  liveUrl?: string;
}

export type ParticipantStatus = 'joining' | 'joined' | 'settled' | 'refunded';

export interface WalletAlloc {
  bonus: number;
  deposit: number;
  winnings: number;
}

export interface MatchParticipant {
  uid: string;
  name: string;
  inGameName: string;
  inGameId?: string;
  fee: number;
  /** Exactly which wallets paid the entry fee (used to refund the same wallets). */
  paid?: WalletAlloc;
  status: ParticipantStatus;
  joinedAt: number;
  payKey?: string;
  slotReserved?: boolean;
  /** Seat number the player picked (1..totalSlots). */
  slot?: number;
  slots?: number[];
  slotCount?: number;
  /** In-game name of the player sitting on each seat: { s1: 'Name', s2: 'Name' }. */
  slotNames?: Record<string, string>;
  kills?: number;
  rank?: number;
  prize?: number;
  refundedAt?: number;
  refundReason?: string;
}

/** The player's own lightweight mirror of a participation (powers "My Contests"). */
export interface MyMatchEntry {
  matchId: string;
  status: ParticipantStatus;
  fee: number;
  inGameName: string;
  joinedAt: number;
  slot?: number;
  slots?: number[];
  slotNames?: Record<string, string>;
  prize?: number;
  kills?: number;
  rank?: number;
}

export interface GameItem {
  id: string;
  name: string;
  tagline: string;
  bannerColor: string;
  activeMatches: number;
  thumbnail: string;
  image?: string;
  kind?: string;
}

export interface Transaction {
  id: string;
  type: 'deposit' | 'withdrawal' | 'match_fee' | 'match_win' | 'match_refund' | 'spin_win' | 'scratch_win' | 'bonus' | 'referral' | 'refund' | 'adjustment';
  title: string;
  amount: number;
  isCredit: boolean;
  timestamp: string;
  createdAt?: number;
  status: 'SUCCESS' | 'PENDING' | 'FAILED';
  referenceId: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  createdAt?: number;
  read: boolean;
  type?: 'system' | 'match' | 'reward';
}

export interface LeaderboardPlayer {
  uid?: string;
  rank: number;
  name: string;
  metric: string;
  metricValue: string | number;
  avatarBg: string;
  isCurrentUser?: boolean;
  /** profile photo (public) */
  avatarUrl?: string;
  /** true while the player's VIP pass is active */
  isVip?: boolean;
  /** weekly-reward text for this rank, e.g. "100 Coins + VIP" */
  prizeText?: string;
  /** small hint under the name (e.g. "Min 400 Coins earning needed for the prize") – replaces the metric label */
  note?: string;
}

export interface ChatMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  time: string;
  /** Optional buttons under a bot message (e.g. customer support links). */
  links?: { label: string; url: string }[];
}

export interface LuckyDrawItem {
  id: string;
  title: string;
  prizePool: number;
  ticketPrice: number;
  totalTickets: number;
  soldTickets: number;
  endTime: string;
  /** Auto-draw time (ms). Jab ye time aayega draw khud ho jayega. */
  endAt?: number;
  status: 'upcoming' | 'resulted';
  winnersCount: number; // Configurable number of winners who will share/receive prize
  prizePerWinner?: number;
  winnerName?: string;
  winnersList?: string[];
  createdAt?: number;
}

export interface ProductItem {
  id: string;
  title: string;
  category: 'diamonds' | 'merch' | 'pass' | 'accessories';
  price: number;
  originalPrice?: number;
  thumbnail: string;
  /** Optional product picture URL (https). Shown instead of the emoji icon when set. */
  imageUrl?: string;
  description: string;
  inStock: boolean;
  tag?: string;
  /** Optional. When set, "Buy" opens this website (Amazon, Flipkart …) instead of the in-app order form. */
  linkUrl?: string;
}

export interface ProductOrder {
  id: string;
  productId: string;
  productTitle: string;
  productPrice: number;
  userId: string;
  userName: string;
  playerUid: string;
  inGameName: string;
  whatsappNumber: string;
  deliveryAddress: string;
  notes?: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
  createdAtMs?: number;
  refunded?: boolean;
}

export type RequestStatus = 'pending' | 'approved' | 'rejected';

/** Online (ZapUPI) deposit. Written ONLY by the server – the wallet is credited when status becomes 'success'. */
export interface GatewayOrder {
  id: string;
  uid: string;
  amount: number;
  status: 'created' | 'pending' | 'success' | 'failed' | 'mismatch';
  createdAt: number;
  paidAt?: number;
  paymentUrl?: string;
  utr?: string;
  txnId?: string;
  note?: string;
  /** with a promo code: money the player really pays, money credited, and the code used */
  payAmount?: number;
  creditAmount?: number;
  promoCode?: string;
}

export interface DepositRequest {
  id: string;
  uid: string;
  name: string;
  email: string;
  amount: number;
  /** UPI reference / UTR number typed by the player after paying. */
  utr: string;
  method: string;
  status: RequestStatus;
  createdAt: number;
  resolvedAt?: number;
  adminNote?: string;
}

export interface WithdrawalRequest {
  id: string;
  uid: string;
  name: string;
  email: string;
  amount: number;
  fee: number;
  netAmount: number;
  method: 'upi' | 'bank' | 'redeem';
  /** UPI id / bank account number / (redeem code) the player's e-mail. */
  address: string;
  /** Redeem-code payout: where the admin should send the code. */
  whatsapp?: string;
  telegram?: string;
  /** Bank IFSC code (only for bank payouts). */
  ifsc?: string;
  isInstant: boolean;
  /** pending → paid (admin sent money) | rejected (money returned to winnings wallet) */
  status: 'pending' | 'paid' | 'rejected';
  createdAt: number;
  resolvedAt?: number;
  adminNote?: string;
  payoutRef?: string;
  /** promo code used on this withdrawal (tax discount or extra payout) and what it gave in Coins */
  promoCode?: string;
  promoMode?: 'discount' | 'extra';
  promoBenefit?: number;
}

export interface PromoCode {
  code: string;
  /**
   * 'promo' = % code used in Deposit / Withdraw (never in Redeem).
   * 'gift'  = fixed Coin reward code used in Wallet → Redeem Gift Code (never in Deposit / Withdraw).
   * Missing = old fixed-amount code, treated like a gift code.
   */
  kind?: 'promo' | 'gift';
  /** gift codes: which wallet gets the reward */
  type: 'cash' | 'bonus';
  /** gift codes: reward in Coins */
  amount: number;
  /** promo codes: percent set by admin (e.g. 10 = 10%) */
  percent?: number;
  /** promo codes: 'discount' = player pays less / pays less tax, 'extra' = player gets extra on top */
  mode?: 'discount' | 'extra';
  /** promo codes: where it works */
  applyOn?: 'deposit' | 'withdrawal' | 'both';
  /** promo codes: biggest benefit in Coins one use can give (0 = no limit) */
  maxBenefit?: number;
  /** promo codes: smallest deposit / withdrawal amount the code works on (0 = any) */
  minAmount?: number;
  /** how many times ONE player can use it (default 1) */
  perUserLimit?: number;
  /** last moment the code works (ms timestamp, 0 / missing = never expires) */
  expiresAt?: number;
  maxUses: number;
  used: number;
  active: boolean;
  createdAt?: number;
}

/** What the server says a promo code gives on one deposit / withdrawal. */
export interface PromoQuote {
  ok: boolean;
  message?: string;
  code?: string;
  mode?: 'discount' | 'extra';
  percent?: number;
  benefit?: number;
  /** deposit: money the player pays / money added to the Deposit wallet */
  pay?: number;
  credit?: number;
  /** withdrawal: tax after the promo / money the player receives */
  fee?: number;
  net?: number;
}

export type BannerTheme = 'emerald' | 'cyan' | 'amber' | 'purple' | 'rose';
export type BannerLinkType = 'none' | 'url' | 'match' | 'category' | 'screen';
/** Where the banner is shown. Missing = 'home' (old banners). */
export type BannerSection = 'home' | 'matches' | 'earn' | 'wallet' | 'challenge_mode' | 'refer_earn' | 'hall_of_fame' | 'profile';
export const BANNER_SECTIONS: [BannerSection, string][] = [
  ['home', 'Home'],
  ['matches', 'Matches'],
  ['challenge_mode', 'Challenge Mode'],
  ['earn', 'Earn / Store'],
  ['wallet', 'Wallet'],
  ['refer_earn', 'Refer & Earn'],
  ['hall_of_fame', 'Leaderboard'],
  ['profile', 'Profile'],
];

export interface BannerItem {
  id: string;
  /** image banner (picture URL) or text banner (coloured card with title + subtitle) */
  type: 'image' | 'text';
  image?: string;
  title?: string;
  subtitle?: string;
  theme?: BannerTheme;
  /** which page shows this banner (default home) */
  section?: BannerSection;
  linkType: BannerLinkType;
  /** url | match id | category id | screen name (wallet, refer_earn, challenge_mode, spin_to_win …) */
  linkValue?: string;
  active: boolean;
  order: number;
  createdAt?: number;
}

export interface SocialLink {
  id: string;
  title: string;
  url: string;
  /** preset icon id (youtube, telegram …) */
  icon: string;
  /** custom logo (image link or a small uploaded image as data URL) */
  iconUrl?: string;
  /** channel = "join / follow us" , support = help & contact */
  kind: 'channel' | 'support';
  note?: string;
  active: boolean;
  order: number;
}

export interface ReferralConfig {
  enabled: boolean;
  /** Coin the new player gets (Bonus wallet) the moment he joins with a referral code */
  welcomeAmount: number;
  /** Coin the referrer gets after the friend has deposited minDeposit AND joined minMatches match(es) */
  referrerReward: number;
  minDeposit: number;
  minMatches: number;
}

export const DEFAULT_REFERRAL: ReferralConfig = { enabled: true, welcomeAmount: 5, referrerReward: 10, minDeposit: 20, minMatches: 1 };

export interface ReferralStats {
  invited: number;
  rewarded: number;
  earned: number;
}

/* ------------------------------ Bonus wallet ------------------------------ */

export interface BonusConfig {
  /** Coin every new account gets once in the Bonus wallet (0 = off) */
  signupAmount: number;
  /** % of every tournament entry fee that may be paid from the Bonus wallet */
  matchPct: number;
}

export const DEFAULT_BONUS: BonusConfig = { signupAmount: 10, matchPct: 10 };

export type BonusSource = 'signup' | 'referral_welcome' | 'referral_reward' | 'code' | 'spin' | 'scratch' | 'admin' | 'match_entry' | 'match_refund' | 'prediction';

export interface BonusEntry {
  id: string;
  /** credit = money added, used = paid an entry fee, refund = entry fee given back */
  kind: 'credit' | 'used' | 'refund';
  source: BonusSource;
  amount: number;
  title: string;
  createdAt: number;
}

/* -------------------------------- VIP pass -------------------------------- */

export interface VipConfig {
  enabled: boolean;
  weeklyPrice: number;
  weeklyDays: number;
  monthlyPrice: number;
  monthlyDays: number;
  /** VIP perks (all editable by the admin): % off the entry fee of every tournament. */
  entryDiscountPct: number;
  /** % extra bonus on every deposit (credited to the Deposit wallet). */
  depositBonusPct: number;
  /** % of the instant-withdrawal tax that VIP does NOT pay (100 = no tax at all, 50 = half tax). */
  taxDiscountPct: number;
  /** One benefit per line (shown on the VIP page). */
  benefits: string[];
}

export const VIP_MIN_WITHDRAWAL = 40;

export const DEFAULT_VIP_BENEFITS: string[] = [
  `Lower minimum withdrawal (${VIP_MIN_WITHDRAWAL} Coins instead of 50 Coins)`,
  'Withdraw up to 3 times per day (normal players: 1 per day)',
  'VIP tag & crown on your profile',
  'Direct admin support contact unlocked',
];

/** Admin-editable withdrawal settings (config/withdrawal). */
export interface WithdrawalConfig {
  /** Tax (in %) on Instant withdrawals for normal players. VIP never pays it. */
  instantTaxPercent: number;
}
export const DEFAULT_WITHDRAWAL: WithdrawalConfig = { instantTaxPercent: 4 };

export const DEFAULT_VIP: VipConfig = {
  enabled: true,
  weeklyPrice: 99,
  weeklyDays: 7,
  monthlyPrice: 349,
  monthlyDays: 30,
  entryDiscountPct: 5,
  depositBonusPct: 5,
  taxDiscountPct: 100,
  benefits: DEFAULT_VIP_BENEFITS,
};
