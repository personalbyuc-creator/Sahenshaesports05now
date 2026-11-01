## Promo code / Gift code fix

- **Promo (%) codes** – made in Admin → Codes → "Promo %". Player types them inside **Deposit** or **Withdraw** (not in Redeem). Admin sets percent, discount/extra, where it works (deposit / withdrawal / both), max ₹ benefit, min amount, total uses, uses per player and expiry date. Deposit discount: player pays less on UPI but the full amount lands in the Deposit wallet. Withdrawal discount: % off the instant tax. "Extra": % more on top. All maths happens on the server (`api/zapupi`, `api/bonus`).
- **Gift codes** – made in Admin → Codes → "Gift". Player types them in Wallet → Redeem Gift Code and gets the normal bonus only. They are refused in Deposit / Withdraw.
- Codes are **always generated randomly** (GF… for gift, PR… for promo). Nothing is typed by hand.
- Fixed: promo code worked in Redeem and redeem code worked in Promo (server now checks the code type). A crash inside redeem can no longer burn a use. Wallet had one shared handler for both boxes – promo box removed from Wallet, promo now lives in Deposit / Withdraw.
- Profile → new Developer card under Rules & Policies (opens WhatsApp 8878206589).
- Fixed: AI help crashed on "withdraw" questions (`vipActive` was not defined).

# Changes
1. Banners: each banner now has "Show this banner on" (Home, Matches, Challenge Mode, Earn/Store, Wallet, Refer & Earn, Leaderboard, Profile) + optional redirect link. A page with no banner set shows nothing. Old banners stay on Home.
2. Challenge Mode: no more "6-12 digit UID" rule - any in-game name works. Fixed create failing (customNote undefined -> Firebase "set failed").
3. Free match (entry fee Rs 0): joins without "Invalid amount"; 1 slot per player.
Copy these files over your project (same paths). No new database rules needed.
