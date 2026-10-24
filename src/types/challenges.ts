export type GameCategory = 'CS' | 'BR' | 'LONE_WOLF';

export type ChallengeType =
  // CS (Clash Squad)
  | 'CS_1V1'
  | 'CS_2V2'
  | 'CS_3V3'
  | 'CS_4V4'
  | 'CS_CUSTOM_TEAM'
  // BR (Battle Royale)
  | 'BR_SOLO'
  | 'BR_DUO'
  | 'BR_SQUAD'
  | 'BR_CUSTOM_TEAM'
  // Lone Wolf
  | 'LONE_WOLF_1V1'
  | 'LONE_WOLF_2V2'
  | 'LONE_WOLF_CUSTOM';

export type ChallengeStatus =
  | 'OPEN'        // In public lobby, waiting for opponent
  | 'PENDING'     // Sent directly to a specific UID, waiting for accept/reject
  | 'ACCEPTING'   // Seat claimed, stake being locked
  | 'ACCEPTED'    // Accepted, waiting for Room ID / start time
  | 'ONGOING'     // Room ID released, match in progress
  | 'SUBMITTED'   // Result submitted by one or both, awaiting verification
  | 'DISPUTED'    // Conflict in results, pending Admin review
  | 'COMPLETED'   // Verified by admin or accepted, prize credited
  | 'CANCELLED'   // Cancelled or rejected, stakes refunded
  | 'REJECTED';   // Direct invite rejected

export interface ChallengePlayer {
  userId: string;
  displayName: string;
  freeFireUid: string;
  avatarBg?: string;
  isHost?: boolean;
}

export interface MatchRules {
  gunAttributes: 'ON' | 'OFF';
  characterSkill: 'YES' | 'NO';
  limitedAmmo: 'YES' | 'NO';
  loadout: 'YES' | 'NO';
  headshotOnly: boolean;
  rounds: number; // e.g. 7, 9, 11 for CS, or Lone Wolf
  mapName: string; // e.g. Bermuda, Kalahari, Iron Cage
  customNote?: string;
}

export interface ChallengeResult {
  submittedBy: string; // userId
  claimedWinner: 'challenger' | 'opponent';
  scoreChallenger: number;
  scoreOpponent: number;
  screenshotUrl: string;
  proofNote?: string;
  submittedAt: string;
}

export interface ChallengeDispute {
  disputedBy: string;
  reason: string;
  evidenceUrl?: string;
  adminRuling?: 'challenger_won' | 'opponent_won' | 'refund_both' | 'cancelled';
  adminNotes?: string;
  resolvedAt?: string;
}

export interface ChallengeItem {
  id: string; // e.g. "CH-4091"
  category: GameCategory;
  challengeType: ChallengeType;
  title: string;
  challenger: ChallengePlayer;
  opponent?: ChallengePlayer;
  isPublicOpen: boolean;
  targetUid?: string;
  entryFee: number; // per player / team
  prizePool: number; // total prize for winner (after platform commission)
  rules: MatchRules;
  scheduledTime: string;
  status: ChallengeStatus;
  createdAt: string;
  
  // Room credentials (strictly visible to participants & admin)
  roomId?: string;
  roomPassword?: string;
  roomReleasedAt?: string;

  // Results & Disputes
  challengerResult?: ChallengeResult;
  opponentResult?: ChallengeResult;
  verifiedWinnerId?: string;
  dispute?: ChallengeDispute;

  // Rematch reference
  originalChallengeId?: string;
  hasRematchRequested?: boolean;
}

export interface ChallengeCategoryConfig {
  id: GameCategory;
  name: string;
  shortName: string;
  tagline: string;
  iconName: string;
  colorScheme: {
    primary: string;
    border: string;
    bg: string;
    gradient: string;
  };
  types: {
    type: ChallengeType;
    label: string;
    playersPerSide: number;
    defaultMap: string;
    defaultRounds: number;
    enabled: boolean;
  }[];
}
