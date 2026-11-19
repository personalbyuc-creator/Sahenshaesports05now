# Player Card (gold) + Crazy Championship

## Player Card
- src/components/PlayerCard.tsx : new gold card design (crown, hexagon photo, UID, 4 stats, ₹ TOTAL EARNED, Lv + XP bar, VIP / tier / TOP badges).
- "EGO BATTLE CHALLENGE" -> "BATTLE CHALLENGE".
- New "DOWNLOAD CARD IMAGE" button: saves the card as a PNG (drawn on a canvas, no new library).
- src/views/HallOfFameView.tsx : passes earned, weekly rank and (own card only) invite code to the card.

## Crazy Championship (no admin option yet)
- src/views/CrazyChampionshipView.tsx : Solo / Duo / Squad tabs, round flow, Match Join card, Slots grid.
- src/views/HomeView.tsx : "CRAZY CHAMPIONSHIP" card under My Contests.
- src/App.tsx, src/types/index.ts : new screen `crazy_championship`.
- database.rules.json : NEW rules for `crazyChampionships` (publish them in Firebase).
  Data shape: crazyChampionships/{id} = { mode:'solo'|'duo'|'squad', title, startAt(ms), totalSlots, prize, entryFee, status, slots:{1:{uid,name}} }

## Crazy Championship – complete version
- src/views/admin/AdminCrazy.tsx + AdminView.tsx : NEW admin tab "Crazy Champ" (admin only): create (Solo/Duo/Squad, title, date-time, slots, prize), Start / End / Cancel / Delete, players list, remove a player, ▲ move to next round (Semi -> Grand Final -> Champion; champion ends it).
- Player screen: Duo/Squad join asks team name + teammates, round tags (R2/R3/🏆) on slots, champion banner, ENDED state.
- Home card: trophy removed, smaller, text only.
- Entry is FREE only (no wallet deduction). Database rules are the same as the previous zip (crazyChampionships).
