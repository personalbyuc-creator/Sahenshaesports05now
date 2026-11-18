# Leaderboard redesign + Player Profile Card
- src/views/HallOfFameView.tsx : "Top Players" list (rank, avatar, VIP crown + blue tick, tier | level, coins, "Tap for Card"). Board chips on top (Overall, Weekly, Earnings, Matches, Levels, Deposit, Withdrawal, Referrals, Streak). Same real data as before.
- src/components/PlayerCard.tsx : new Player Profile Card (hexagon avatar, UID, matches / wins / top 3 / best kills, XP bar, badges, prev/next arrows). No download button.
- EGO BATTLE CHALLENGE opens Challenge Mode's create form with that player as target (src/views/challenge/ChallengeModeView.tsx).
- Level rule: XP = matches + wins*2, 10 XP per level. Tiers: Bronze 1-4, Silver 5-9, Gold 10-19, Platinum 20-34, Diamond 35+. Change in PlayerCard.tsx (XP_PER_LEVEL, tierForLevel).
