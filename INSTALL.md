# Challenge Mode v2 – install

1. Copy every file in this zip over your project (same paths).
2. Firebase Console -> Realtime Database -> Rules: paste the full database.rules.json from this zip and Publish. It is built on YOUR live rules; only the cm block and one $nid rule in userNotifs were added.
   (Only the new `cm` block and one `$nid` rule inside `userNotifs` were added. Everything else is unchanged.)
3. `npm run build`, then test on Android.
4. Old challenge files (ChallengeModeView/ChallengeDetailView/ChallengeAdminView in src/views, ChallengeContext, services/challenges.ts)
   are no longer used by App.tsx. Delete them only after you are happy with the new one.
Staff need the "duels" permission to see the Challenge Staff Panel.
