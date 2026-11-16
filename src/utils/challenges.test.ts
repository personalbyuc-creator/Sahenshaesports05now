import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateChallengePrizePool,
  calculateChallengeFinancials,
  isValidFreeFireUid,
  validateChallengeCreation,
  evaluateMatchResults,
  createRematchChallenge,
  DEFAULT_CATEGORY_CONFIGS,
  DEFAULT_COMMISSION_PERCENT,
} from './challenges';
import { ChallengeItem } from '../types/challenges';

test('calculateChallengePrizePool applies 20% default and 25% editable platform commission', () => {
  // Default 20% commission:
  // 50 Coins entry -> total stake 100 Coins -> 20% fee = 20 Coins -> winner prize = 80 Coins
  assert.equal(calculateChallengePrizePool(50), 80);
  // 100 Coins entry -> total stake 200 Coins -> 20% fee = 40 Coins -> winner prize = 160 Coins
  assert.equal(calculateChallengePrizePool(100), 160);
  // 0 Coins entry -> 0
  assert.equal(calculateChallengePrizePool(0), 0);

  // Custom 25% commission:
  // 100 Coins entry -> total stake 200 Coins -> 25% fee = 50 Coins -> winner prize = 150 Coins
  assert.equal(calculateChallengePrizePool(100, 25), 150);

  // Financials breakdown
  const fin20 = calculateChallengeFinancials(50, 20);
  assert.equal(fin20.totalStake, 100);
  assert.equal(fin20.adminCommission, 20);
  assert.equal(fin20.winnerPrize, 80);

  const fin25 = calculateChallengeFinancials(100, 25);
  assert.equal(fin25.totalStake, 200);
  assert.equal(fin25.adminCommission, 50);
  assert.equal(fin25.winnerPrize, 150);
});

test('isValidFreeFireUid accepts any non-empty in-game name', () => {
  assert.equal(isValidFreeFireUid('12345678'), true);
  assert.equal(isValidFreeFireUid('98765432101'), true);
  assert.equal(isValidFreeFireUid('Sahensha420'), true);
  assert.equal(isValidFreeFireUid('   '), false);
  assert.equal(isValidFreeFireUid(''), false);
});

test('validateChallengeCreation checks balance, UIDs, and minimum entry fee', () => {
  // Valid public challenge
  const res1 = validateChallengeCreation({
    category: 'CS',
    challengeType: 'CS_1V1',
    challengerUid: '519283741',
    isPublicOpen: true,
    entryFee: 50,
    userBalance: 120,
  });
  assert.equal(res1.valid, true);

  // Insufficient balance
  const res2 = validateChallengeCreation({
    category: 'CS',
    challengeType: 'CS_1V1',
    challengerUid: '519283741',
    isPublicOpen: true,
    entryFee: 150,
    userBalance: 120,
  });
  assert.equal(res2.valid, false);

  // Target UID same as challenger UID
  const res3 = validateChallengeCreation({
    category: 'CS',
    challengeType: 'CS_1V1',
    challengerUid: '519283741',
    isPublicOpen: false,
    targetUid: '519283741',
    entryFee: 50,
    userBalance: 120,
  });
  assert.equal(res3.valid, false);

  // Fee below 10 Coins minimum
  const res4 = validateChallengeCreation({
    category: 'LONE_WOLF',
    challengeType: 'LONE_WOLF_1V1',
    challengerUid: '519283741',
    isPublicOpen: true,
    entryFee: 5,
    userBalance: 120,
  });
  assert.equal(res4.valid, false);
});

test('evaluateMatchResults detects consensus vs disputes', () => {
  const baseChallenge: ChallengeItem = {
    id: 'CH-1001',
    category: 'CS',
    challengeType: 'CS_1V1',
    title: 'CS 1v1 High Stakes',
    challenger: { userId: 'u1', displayName: 'Player1', freeFireUid: '11111111' },
    opponent: { userId: 'u2', displayName: 'Player2', freeFireUid: '22222222' },
    isPublicOpen: false,
    entryFee: 50,
    prizePool: 90,
    rules: {
      gunAttributes: 'OFF',
      characterSkill: 'YES',
      limitedAmmo: 'YES',
      loadout: 'NO',
      headshotOnly: false,
      rounds: 7,
      mapName: 'Bermuda',
    },
    scheduledTime: 'Today 18:00',
    status: 'SUBMITTED',
    createdAt: '17:30',
  };

  // Case 1: Both agree challenger won
  const consensusMatch: ChallengeItem = {
    ...baseChallenge,
    challengerResult: {
      submittedBy: 'u1',
      claimedWinner: 'challenger',
      scoreChallenger: 7,
      scoreOpponent: 3,
      screenshotUrl: 'proof1.png',
      submittedAt: '18:15',
    },
    opponentResult: {
      submittedBy: 'u2',
      claimedWinner: 'challenger',
      scoreChallenger: 7,
      scoreOpponent: 3,
      screenshotUrl: 'proof2.png',
      submittedAt: '18:16',
    },
  };
  const consensusRes = evaluateMatchResults(consensusMatch);
  assert.equal(consensusRes.status, 'COMPLETED');
  assert.equal(consensusRes.winnerUserId, 'u1');

  // Case 2: Conflict - both claim they won!
  const disputedMatch: ChallengeItem = {
    ...baseChallenge,
    challengerResult: {
      submittedBy: 'u1',
      claimedWinner: 'challenger',
      scoreChallenger: 7,
      scoreOpponent: 2,
      screenshotUrl: 'proof1.png',
      submittedAt: '18:15',
    },
    opponentResult: {
      submittedBy: 'u2',
      claimedWinner: 'opponent', // u2 claims they won!
      scoreChallenger: 2,
      scoreOpponent: 7,
      screenshotUrl: 'proof2.png',
      submittedAt: '18:16',
    },
  };
  const disputedRes = evaluateMatchResults(disputedMatch);
  assert.equal(disputedRes.status, 'DISPUTED');
  assert.equal(disputedRes.isDisputed, true);
});

test('createRematchChallenge sets up fresh accepted match', () => {
  const original: ChallengeItem = {
    id: 'CH-9999',
    category: 'LONE_WOLF',
    challengeType: 'LONE_WOLF_1V1',
    title: 'Lone Wolf 1v1',
    challenger: { userId: 'u1', displayName: 'Player1', freeFireUid: '11111111' },
    opponent: { userId: 'u2', displayName: 'Player2', freeFireUid: '22222222' },
    isPublicOpen: false,
    entryFee: 25,
    prizePool: 45,
    rules: {
      gunAttributes: 'OFF',
      characterSkill: 'NO',
      limitedAmmo: 'YES',
      loadout: 'NO',
      headshotOnly: true,
      rounds: 5,
      mapName: 'Iron Cage',
    },
    scheduledTime: 'Done',
    status: 'COMPLETED',
    createdAt: '12:00',
  };

  const rematch = createRematchChallenge(original);
  assert.equal(rematch.status, 'ACCEPTED');
  assert.equal(rematch.originalChallengeId, 'CH-9999');
  assert.equal(rematch.entryFee, 25);
  assert.equal(rematch.rules.mapName, 'Iron Cage');
});
