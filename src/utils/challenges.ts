import {
  GameCategory,
  ChallengeType,
  ChallengeItem,
  ChallengeCategoryConfig,
  MatchRules,
} from '../types/challenges';

export const DEFAULT_COMMISSION_PERCENT = 20; // Default 20% commission (editable 10% - 30%)

export const DEFAULT_CATEGORY_CONFIGS: ChallengeCategoryConfig[] = [
  {
    id: 'CS',
    name: 'Clash Squad (CS)',
    shortName: 'CS',
    tagline: 'Intense Round-Based Close Combat',
    iconName: 'Flame',
    colorScheme: {
      primary: '#f97316',
      border: 'border-orange-500',
      bg: 'bg-orange-950/30',
      gradient: 'from-orange-600 via-amber-600 to-red-600',
    },
    types: [
      { type: 'CS_1V1', label: 'CS 1v1 Challenge', playersPerSide: 1, defaultMap: 'Bermuda', defaultRounds: 7, enabled: true },
      { type: 'CS_2V2', label: 'CS 2v2 Challenge', playersPerSide: 2, defaultMap: 'Bermuda', defaultRounds: 7, enabled: true },
      { type: 'CS_3V3', label: 'CS 3v3 Challenge', playersPerSide: 3, defaultMap: 'Kalahari', defaultRounds: 7, enabled: true },
      { type: 'CS_4V4', label: 'CS 4v4 Challenge', playersPerSide: 4, defaultMap: 'Bermuda', defaultRounds: 7, enabled: true },
      { type: 'CS_CUSTOM_TEAM', label: 'CS Custom Team Challenge', playersPerSide: 4, defaultMap: 'Alpine', defaultRounds: 9, enabled: true },
    ],
  },
  {
    id: 'BR',
    name: 'Battle Royale (BR)',
    shortName: 'BR',
    tagline: 'Last Man / Squad Standing Survival',
    iconName: 'Shield',
    colorScheme: {
      primary: '#eab308',
      border: 'border-yellow-500',
      bg: 'bg-yellow-950/30',
      gradient: 'from-amber-500 via-yellow-600 to-amber-700',
    },
    types: [
      { type: 'BR_SOLO', label: 'BR Solo Challenge', playersPerSide: 1, defaultMap: 'Bermuda Classic', defaultRounds: 1, enabled: true },
      { type: 'BR_DUO', label: 'BR Duo Challenge', playersPerSide: 2, defaultMap: 'Purgatory', defaultRounds: 1, enabled: true },
      { type: 'BR_SQUAD', label: 'BR Squad Challenge', playersPerSide: 4, defaultMap: 'Bermuda Classic', defaultRounds: 1, enabled: true },
      { type: 'BR_CUSTOM_TEAM', label: 'BR Custom Team Challenge', playersPerSide: 4, defaultMap: 'Kalahari', defaultRounds: 1, enabled: true },
    ],
  },
  {
    id: 'LONE_WOLF',
    name: 'Lone Wolf',
    shortName: 'Lone Wolf',
    tagline: 'Cage Match True Gunplay 1v1 & 2v2',
    iconName: 'Zap',
    colorScheme: {
      primary: '#06b6d4',
      border: 'border-cyan-500',
      bg: 'bg-cyan-950/30',
      gradient: 'from-cyan-600 via-teal-600 to-blue-700',
    },
    types: [
      { type: 'LONE_WOLF_1V1', label: 'Lone Wolf 1v1 Challenge', playersPerSide: 1, defaultMap: 'Iron Cage', defaultRounds: 5, enabled: true },
      { type: 'LONE_WOLF_2V2', label: 'Lone Wolf 2v2 Challenge', playersPerSide: 2, defaultMap: 'Iron Cage', defaultRounds: 5, enabled: true },
      { type: 'LONE_WOLF_CUSTOM', label: 'Lone Wolf Custom Challenge', playersPerSide: 1, defaultMap: 'Iron Cage', defaultRounds: 7, enabled: true },
    ],
  },
];

/**
 * Calculates prize pool for a 1v1 / Head-to-Head challenge.
 * Total Stake = EntryFee * 2
 * Platform Fee = 10%
 * Winner gets: Total Stake - Platform Fee
 */
export function calculateChallengePrizePool(entryFee: number, commissionPercent = DEFAULT_COMMISSION_PERCENT): number {
  if (entryFee <= 0) return 0;
  const totalStake = entryFee * 2;
  const commission = (totalStake * commissionPercent) / 100;
  return Math.floor(totalStake - commission);
}

export function calculateChallengeFinancials(entryFee: number, commissionPercent = DEFAULT_COMMISSION_PERCENT): {
  totalStake: number;
  commissionPercent: number;
  adminCommission: number;
  winnerPrize: number;
} {
  const totalStake = Math.max(0, entryFee * 2);
  const adminCommission = Math.floor((totalStake * commissionPercent) / 100);
  const winnerPrize = totalStake - adminCommission;
  return {
    totalStake,
    commissionPercent,
    adminCommission,
    winnerPrize,
  };
}

/**
 * Validates the in-game name / ID (any text, just not empty)
 */
export function isValidFreeFireUid(uid: string): boolean {
  // Any in-game name / ID is accepted now (no 6-12 digit rule) – only must not be empty
  return uid.trim().length > 0;
}

/**
 * Validates challenge creation parameters
 */
export function validateChallengeCreation(params: {
  category: GameCategory;
  challengeType: ChallengeType;
  challengerUid: string;
  isPublicOpen: boolean;
  targetUid?: string;
  entryFee: number;
  userBalance: number;
}): { valid: boolean; error?: string } {
  if (!isValidFreeFireUid(params.challengerUid)) {
    return { valid: false, error: 'Enter your in-game name.' };
  }

  if (!params.isPublicOpen) {
    if (!params.targetUid || !isValidFreeFireUid(params.targetUid)) {
      return { valid: false, error: 'Enter the opponent’s in-game name.' };
    }
    if (params.targetUid.trim().toLowerCase() === params.challengerUid.trim().toLowerCase()) {
      return { valid: false, error: 'You cannot challenge yourself.' };
    }
  }

  if (isNaN(params.entryFee) || params.entryFee < 10) {
    return { valid: false, error: 'Minimum challenge entry fee is 10. Coins' };
  }

  if (params.userBalance < params.entryFee) {
    return { valid: false, error: `Insufficient wallet balance (${params.userBalance} Coins). Please deposit funds first.` };
  }

  return { valid: true };
}

/**
 * Evaluates dual results to check if match can be auto-completed or needs admin dispute resolution
 */
export function evaluateMatchResults(challenge: ChallengeItem): {
  status: 'COMPLETED' | 'DISPUTED' | 'AWAITING_OPPONENT';
  winnerUserId?: string;
  isDisputed?: boolean;
} {
  const { challengerResult, opponentResult, challenger, opponent } = challenge;

  if (!challengerResult && !opponentResult) {
    return { status: 'AWAITING_OPPONENT' };
  }

  // Only one side submitted yet
  if (!challengerResult || !opponentResult) {
    return { status: 'AWAITING_OPPONENT' };
  }

  // Both sides submitted: check for consensus
  const chClaimedWinner = challengerResult.claimedWinner === 'challenger' ? challenger.userId : opponent?.userId;
  const opClaimedWinner = opponentResult.claimedWinner === 'opponent' ? opponent?.userId : challenger.userId;

  if (chClaimedWinner === opClaimedWinner && chClaimedWinner) {
    return {
      status: 'COMPLETED',
      winnerUserId: chClaimedWinner,
      isDisputed: false,
    };
  }

  // Conflict in claim: both claim they won!
  return {
    status: 'DISPUTED',
    isDisputed: true,
  };
}

/**
 * Creates a rematch challenge object
 */
export function createRematchChallenge(original: ChallengeItem): ChallengeItem {
  const newId = 'CH-' + Math.floor(1000 + Math.random() * 9000);
  return {
    ...original,
    id: newId,
    title: `Rematch: ${original.title}`,
    status: 'ACCEPTED', // Already agreed by both players
    createdAt: 'Just now',
    scheduledTime: 'Starts in 10 minutes',
    roomId: undefined,
    roomPassword: undefined,
    challengerResult: undefined,
    opponentResult: undefined,
    verifiedWinnerId: undefined,
    dispute: undefined,
    originalChallengeId: original.id,
    hasRematchRequested: true,
  };
}
