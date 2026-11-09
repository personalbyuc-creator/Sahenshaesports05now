# New changes (this zip)
1. **Slot selection on Join** – Join now opens a full-screen "Select Your Slot" page (1..total slots). Booked slots are locked (live), pick a slot → Confirm Slot → enter in-game name → Pay & Join. One slot per player. Slot number is shown in the members list, "You are registered", and in the admin player list.
2. **Redeem Code withdrawal** – Wallet → Withdraw → 🎁 Redeem Code. Player enters e-mail + WhatsApp number (+ optional Telegram username). Admin sees all three in Admin → Money → Withdrawals.
3. **VIP perks (all editable)** – Admin → Settings → VIP pass: Tournament entry discount %, Deposit extra bonus %, Withdraw tax cut %. Defaults 5 / 5 / 100.
4. **Empty matches** – a match with 0 players moves to the same time next day (15 min after start). Fixed: refunded-only matches also move, seats are cleared, check runs every 2 min.
Database rules: NEW node `matchSlots` added -> publish database.rules.json.
