# Changes
1. Banners: each banner now has "Show this banner on" (Home, Matches, Challenge Mode, Earn/Store, Wallet, Refer & Earn, Leaderboard, Profile) + optional redirect link. A page with no banner set shows nothing. Old banners stay on Home.
2. Challenge Mode: no more "6-12 digit UID" rule - any in-game name works. Fixed create failing (customNote undefined -> Firebase "set failed").
3. Free match (entry fee Rs 0): joins without "Invalid amount"; 1 slot per player.
Copy these files over your project (same paths). No new database rules needed.
