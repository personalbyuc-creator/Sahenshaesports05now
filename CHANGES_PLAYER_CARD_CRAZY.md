# SAHENSHA GRAND LEAGUE + Player Card XP fix

## Grand League (old name: Crazy Championship)
- Royal Black & Gold UI: src/views/GrandLeagueView.tsx (gold header, Solo/Duo/Squad pills, stage bracket, winged-trophy finale, Match Join with live countdown + slots progress bar, JOIN TOURNAMENT).
- Formats: 48 players = 4 stages. 96 / 144 = 5 stages, stage 1 "Mega Auditions" in groups of 48 (Top 24+24 or 16+16 -> 48).
- Finale: Clash Squad 1v1 (Solo) / 2v2 (Duo) / 4v4 (Squad) or BR – set per stage in admin.
- Admin tab "Grand League" (src/views/admin/AdminGrandLeague.tsx): create/edit total (48/96/144), every stage (name, players, qualify, BR/Clash Squad), entry fee (0 = FREE), finale prize 1st/2nd, bonus XP per stage; Start / Cancel (refunds) / Delete; players list, move stage up/down, remove (refund); "Declare Grand Finale result" pays 1st & 2nd.
- Money: paid entry is taken from the player's wallet at join (same wallet order as matches). Cash prize ONLY for Grand Finale 1st & 2nd. Stages before the finale = free entry to next stage + bonus XP (+25 default), no cash.
- src/services/grandLeague.ts holds all the logic. Home card now "SAHENSHA GRAND LEAGUE".

## XP fix
- Player Card now uses the SAME XP rule as Profile: 10 XP / match, +20 / win, 50 XP per level (+ Grand League bonus XP). Profile, Hall of Fame levels and the card all match now.

## Firebase rules (publish database.rules.json again)
- crazyChampionships slots: player can only take a free slot while status = open, and for a paid league only after the entry payment exists in his ledger.
