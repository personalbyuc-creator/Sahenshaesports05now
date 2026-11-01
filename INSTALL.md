# Challenge Mode v3 (with wallet money) – install

1. Copy every file from this zip over your project (same paths).
2. Firebase Console -> Realtime Database -> Rules: paste the full `database.rules.json` from this zip -> Publish.
   (Only added: cm/presence, moderator chat/final rights, and `treasury` (admin read). Everything else unchanged.)
3. Vercel: `api/cm/[action].ts` is a new serverless function. It uses the SAME `FIREBASE_SERVICE_ACCOUNT` env variable
   your other api routes already use – nothing new to add. Redeploy.
4. `npm run build` and test with 2 phones/accounts (one with wallet balance on both).

## Money flow
- Create challenge  -> entry fee is deducted from the challenger's wallet (deposit/winnings, never bonus) = escrow.
- Accept            -> fee is deducted from the opponent's wallet. Not enough balance -> "Add Coins to Accept" button.
- Cancel / timeout  -> both fees refunded 100% automatically by the server.
- Result agreed (one WON, one LOST) or admin/staff declares winner ->
    Admin_Revenue = (fee x 2) x commission%  -> treasury/ledger/<challenge>
    Winner_Payout = (fee x 2) - Admin_Revenue -> winner's Winnings wallet
- Both claim WON -> Disputed, money stays frozen, shows in Admin/Staff "Action Queue".
Settings (admin): Profile -> Challenge Admin Panel -> Settings (min/max fee, daily limit, simultaneous limit, commission 10/15/20%).
Proof images are URLs (imgbb.com) – no Firebase Storage needed.
