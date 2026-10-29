# Sahensha e-Sport – Security + Tournament upgrade

## Deploy steps (IMPORTANT – do in this order)
1. Firebase Console → Realtime Database → **Rules** → paste the whole content of `database.rules.json` → Publish.
   (Without this, the new admin/matches features show "Permission denied".)
2. Firebase Console → Authentication → Sign-in method → Email/Password must be enabled.
3. Open the app, **register (or login) with `Sahenshaesports05@gmail.com`**, then open the verification email and click the link.
   In the app: Profile → Sahensha Admin Panel → "I verified – refresh". (Admin = login with the admin email (no verification step).
   If that email was already registered by someone else: use "Forgot password" on the login screen.
4. ZapUPI gateway: see the **ZapUPI setup** section below (server needs `ZAPUPI_KEY` + Firebase service account).
5. Old data: old orders (`orders`), old challenges and old wallet-based transactions are not deleted; old mock challenges are hidden.

## What changed (files)
New: database.rules.json, firebase.json, src/config/admin.ts, src/services/{wallet,matches,payments,challenges,notify}.ts,
src/hooks/useDb.ts, src/utils/format.ts, src/views/admin/*.tsx
Rewritten: src/context/AppContext.tsx, src/context/ChallengeContext.tsx, src/views/AdminView.tsx, MatchesView.tsx, LoginView.tsx
Edited: App.tsx, types/index.ts, types/challenges.ts, utils/rewards.ts (+tests), WalletView, ProfileView, HomeView, RegisterView,
SpinToWinView, ScratchCardView, EarnView, LuckyDrawView, ChallengeModeView, ChallengeDetailView, ChallengeAdminView
Removed: src/views/StaffPanelView.tsx (fake/duplicate of the admin panel)


## ZapUPI payment gateway (online deposits)
Deposit = tap Pay → ZapUPI page (same tab) → back to the site → wallet credited automatically (no UTR, no admin approval).

**Needs a Node server** (static hosting alone cannot do it). `npm install`, then `npm run dev` (local) or `npm run build && npm start` (live).

Environment variables (server only, `.env` is git-ignored):
- `ZAPUPI_KEY` – your ZapUPI key (already put in `.env` in this zip).
- `APP_URL` – public https URL of the site (for the webhook). Leave empty on localhost.
- `FIREBASE_SERVICE_ACCOUNT` – service-account JSON (one line or base64). Not needed on Google Cloud / Cloud Run.

Also: publish the new `database.rules.json` (adds `gatewayOrders`), and in the ZapUPI dashboard you can set the webhook to `https://YOUR-SITE/api/zapupi/webhook` (the app also sends it per order).

Files: NEW `server.ts`, `server/zapupi.ts`, `src/services/zapupi.ts`, `.env`. EDITED `package.json`, `.env.example`, `database.rules.json`, `src/types/index.ts`, `src/context/AppContext.tsx`, `src/views/WalletView.tsx`, `src/App.tsx`.


## Update: Product links, AI support, VIP pass, Bonus wallet
**Deploy order:** (1) publish `database.rules.json` in Firebase, (2) deploy to Vercel (new functions `api/bonus/[action].ts`, `api/vip/[action].ts` use the same `FIREBASE_SERVICE_ACCOUNT` as referral).

1. **Product redirect link** – Admin → Store → product → "Redirect link (optional)". If set, "Buy" opens Amazon/Flipkart/etc. directly; otherwise the normal order form is used.
2. **AI → customer support** – when the AI does not understand, it shows support buttons (Admin → Links → kind "support", Telegram if none).
3. **VIP pass** – Profile → VIP Membership. Weekly/monthly price + days + benefits text: Admin → Settings → VIP pass. Amount is cut from Deposit, then Winnings (server side). Enforced benefits: 0% instant withdrawal fee, ₹40 min withdrawal, crown/tag, Admin Contact unlock.
4. **Bonus wallet** – Wallet → Bonus (history of how it was earned/used). Sources: signup, referral (both sides), promo codes (type Bonus), spin/scratch, admin credit. Entry fee: Bonus pays up to 10% (Admin → Settings → Bonus), rest Deposit, then Winnings.

Files: NEW api/bonus/[action].ts, api/vip/[action].ts, src/services/{bonus,vip}.ts, src/views/{VipView,BonusView}.tsx. EDITED database.rules.json, api/referral/[action].ts, types, utils/{format,rewards,rewards.test}, services/{wallet,matches,payments,admin}, context/AppContext, App, and the views/components listed in the zip.
