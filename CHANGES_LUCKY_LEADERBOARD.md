# Changes
1) Leaderboard minimum earning: normal ₹500 → ₹400, VIP ₹400 → ₹300
   (api/leaderboard/[action].ts, src/utils/leaderboard.ts). If config/leaderboard/minEarning or vipMinEarning
   is saved in Realtime Database, that value wins – edit/delete it there too.
2) Lucky draw auto draw now runs on the SERVER (api/lucky/[action].ts, cron "* * * * *" in vercel.json),
   at the set time, even if the admin panel is closed. Admin-panel draw stays only as a 3-minute-late backup.
   NOTE: Vercel Hobby plan allows only daily crons – use Pro, or ping GET /api/lucky/run every minute with
   header "Authorization: Bearer <CRON_SECRET>" from a free service like cron-job.org.
3) Lucky draw cancel/refund: every ticket of every player is refunded (also tickets stuck in "creating" after money was taken),
   one history line + notification per player with the TOTAL tickets and amount (src/services/payments.ts → adminCancelDraw).

# Matches (later update)
4) Matches tab → ⋮ menu: "Delete all cancelled" and "Delete all resulted" (separate buttons, respects selected category, asks confirm,
   never touches upcoming/ongoing). src/services/matches.ts → adminDeleteMatchesByStatus, src/views/admin/AdminMatches.tsx.
   NOTE: deleting resulted matches also removes them from leaderboard "total earning" / hall of fame (those read from matches).
5) Room ID/Password auto cancel: api/match/[action].ts (cron every minute in vercel.json). If match time + 20 min has passed,
   room never released and players joined → match cancelled + everyone refunded to the same wallets. Room released at any time
   within the 20 minutes (even 12:19) → nothing happens. No players → nothing happens. Same cron note as lucky draw (needs Pro / external pinger).

# Hobby plan note
Vercel Hobby only allows daily crons, so the every-minute crons were REMOVED from vercel.json.
Call these two URLs every minute from cron-job.org (free) with header  Authorization: Bearer <CRON_SECRET>
  https://YOUR-SITE.vercel.app/api/lucky/run
  https://YOUR-SITE.vercel.app/api/match/autocancel

# Challenge + Hall of Fame (update 3)
6) Challenge mode: NO time-based auto cancel any more (accepted challenge stays until creator/staff/admin cancels it or room is shared).
   api/cm/[action].ts, src/services/challenge.ts, ChallengeModeView.tsx.
7) Hall of Fame is now PERMANENT: deleting a RESULT match (single or "Delete all resulted") first saves its player results in
   matchArchive/<id> (server api/leaderboard/deletematches, atomic with the delete). Hall of Fame + weekly leaderboard payout add the archive.
8) Restore of already deleted results: Matches tab -> ⋮ -> "Restore Hall of Fame (old deleted results)" (admin only, press once).
   Rebuilds from matchParticipants (settled players). Old restored matches count in Most Matches / Top Earnings / total, not in "this week".

# Push via Firebase Cloud Messaging (update 4)
9) Room ID/Password push now uses FCM (free, unlimited). Needs: google-services.json + Median "Firebase Cloud Messaging" plugin + new APK,
   and the new "fcmTokens" block in database.rules.json published in Firebase console (Realtime Database -> Rules).
   OneSignal stays only as fallback for players on the OLD apk (its failure is ignored).
   Files: src/services/push.ts, src/context/AppContext.tsx, api/push/[action].ts, database.rules.json

# Broadcast push (update 5)
10) Admin "Broadcast to all players" now also sends a phone push (FCM) to every phone that has the app (api/push/broadcast).
    Files: api/push/[action].ts, src/services/push.ts, src/services/notify.ts, src/views/admin/AdminExtras.tsx
