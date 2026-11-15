# Changes – leaderboard rewards, challenge auto-delete, YouTube live link

## 1) Hall of Fame: Top Deposit + Top Withdrawal (with prizes)
* New buttons **TOP DEPOSIT** and **TOP WITHDRAWAL** next to **TOP REFERRALS** (one row of 3).
* Both boards show the last 7 days (approved deposits / paid withdrawals). Built by the server because other players' money is private.
* Prizes (editable, default): Top Deposit ₹30 / ₹20 / ₹10, Top Withdrawal ₹30 / ₹20 / ₹10 → paid every Sunday midnight to the Deposit wallet.
* New: `api/leaderboard/[action].ts`, `src/utils/leaderboard.ts`.

## 2) Weekly leaderboard prize – minimum earning rule
* Prize is paid only to players with **₹400+ earning** (VIP players **₹300+**). Players below that get nothing; the prize ranks go to the next eligible players.
* "Earning" = match prize money (lifetime by default). Change to this-week-only with `config/leaderboard/eligibilityBy = "weekly"`.
* Prize goes **automatically to the Deposit wallet** (Rank 1 also gets a 7-day VIP pass). Runs by Vercel Cron every Sunday 00:00 IST (`vercel.json` → 18:30 UTC Sunday).
* IMPORTANT: the old app only *showed* "auto-credited" – nothing really paid. Now the server pays (once per week, no double payment, banned players skipped).
* Optional settings in Realtime Database `config/leaderboard` (all optional):
  `{ enabled, minEarning, vipMinEarning, eligibilityBy, weeklyPrizes:[100,50,30,10,10,10,10,10,10,10], rank1VipDays, depositPrizes:[30,20,10], withdrawPrizes:[30,20,10] }`
* Manual payout (admin only): `POST /api/leaderboard/payout` with the admin login token.

## 3) Challenge Mode – no more auto delete
* An OPEN challenge is never auto-cancelled / refunded now. Only the creator (Cancel & Refund) can remove it.
* Old scheduled time passed? Others can still accept – the match then starts immediately.
* Files: `src/services/challenge.ts`, `src/views/challenge/ChallengeModeView.tsx`, `api/cm/[action].ts`.

## 4) YouTube live link beside Room ID / Password
* Admin panel AND Staff panel (Matches → manage match): new field **YouTube live link (optional)**.
* Joined players see a red **Live – Watch** button next to Room ID / Password; tap opens YouTube. Link also goes in the private notification / push.
* Only youtube.com / youtu.be links are accepted (checked in admin and again on the player side).

## Firebase rules
* No change needed in `database.rules.json`. New server-only nodes (`leaderboardCache`, `leaderboardPayouts`) are written by the server (admin SDK); `config/leaderboard` is covered by the existing `config` rule; `matchRooms.liveUrl` is covered by the existing `matchRooms` rule.
* Vercel: `CRON_SECRET` + `FIREBASE_SERVICE_ACCOUNT` must already be set (same as cleanup).
