# Sahensha e-Sport – Security + Tournament upgrade

## Deploy steps (IMPORTANT – do in this order)
1. Firebase Console → Realtime Database → **Rules** → paste the whole content of `database.rules.json` → Publish.
   (Without this, the new admin/matches features show "Permission denied".)
2. Firebase Console → Authentication → Sign-in method → Email/Password must be enabled.
3. Open the app, **register (or login) with `Sahenshaesports05@gmail.com`**, then open the verification email and click the link.
   In the app: Profile → Sahensha Admin Panel → "I verified – refresh". (Admin = login with the admin email (no verification step).
   If that email was already registered by someone else: use "Forgot password" on the login screen.
4. Edit `src/config/admin.ts` → set `PAYMENT_UPI_ID` to your real UPI ID.
5. Old data: old orders (`orders`), old challenges and old wallet-based transactions are not deleted; old mock challenges are hidden.

## What changed (files)
New: database.rules.json, firebase.json, src/config/admin.ts, src/services/{wallet,matches,payments,challenges,notify}.ts,
src/hooks/useDb.ts, src/utils/format.ts, src/views/admin/*.tsx
Rewritten: src/context/AppContext.tsx, src/context/ChallengeContext.tsx, src/views/AdminView.tsx, MatchesView.tsx, LoginView.tsx
Edited: App.tsx, types/index.ts, types/challenges.ts, utils/rewards.ts (+tests), WalletView, ProfileView, HomeView, RegisterView,
SpinToWinView, ScratchCardView, EarnView, LuckyDrawView, ChallengeModeView, ChallengeDetailView, ChallengeAdminView
Removed: src/views/StaffPanelView.tsx (fake/duplicate of the admin panel)
