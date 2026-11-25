# Part 1 (50%) - Withdrawal limit + New logo

1. Withdrawal limit: Normal = 1/day, VIP = 3/day (rejected requests don't count).
   - src/utils/rewards.ts (constants + helper), src/services/payments.ts (check), WalletView (shows "x/day"),
     VipView (new perk card + limit box above Buy button), types/index.ts (VIP benefits list).
2. New Sahensha eSports logo everywhere (TopBar, Login, Register, Loading, Home banner, Profile) via CrestLogo.tsx
   + public/sahensha-logo.png, favicon.png, icon-512.png, index.html favicon.
Copy over project (same paths). No new packages.
