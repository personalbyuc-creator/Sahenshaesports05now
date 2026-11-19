# Sahensha Grand League – stage by stage

## Formats (defaults, every number is editable in Admin → Grand League)
- SOLO : 48 -> 24 -> 12 -> 2 -> Clash Squad 1v1 -> 1 Solo Emperor
- DUO  : 24 teams -> 14 -> 8 -> 2 -> Clash Squad 2v2 -> 1 Duo Champion Team
- SQUAD: 12 teams -> 6 -> 3 -> 2 -> Clash Squad 4v4 -> 1 Squad Champion Team
- More than one room (96/144 solo, 48/72 duo, 24/36 squad): extra "Mega Auditions" stage, every room sends the same number.

## Join form
- Solo: one in-game name. Duo: team name + 2 player names. Squad: team name + 4 player names.

## Stage by stage (each stage has its own time)
Admin -> Grand League -> "Stages & rooms":
1. Set the time of the stage (players of that stage get a notification).
2. Qualified players see a "JOIN STAGE n" button (free). Stage 1 is joined automatically.
3. Enter Room ID + Password (+ optional YouTube live link) -> "Send & notify". Only players who joined that stage can see it
   (stage 1 with several rooms: one Room ID per room A/B/C). Notification + phone push go out.
4. Press "Live" (registration of the stage closes, players are notified), play the match.
5. "Select qualifiers" -> tick the players -> Advance (+bonus XP, notification, JOIN STAGE button appears for them).
6. Press "Done" (everybody who did not advance sees "you did not qualify").
7. Last stage: "Declare Grand Finale result" pays 1st / 2nd.

## Files
- src/services/grandLeague.ts, src/views/GrandLeagueView.tsx, src/views/admin/AdminGrandLeague.tsx
- src/services/push.ts + api/push/[action].ts (new action `gl` = push to chosen players)
- database.rules.json (new: glConfirm, glRooms, crazyChampionships/qual) -> publish again in Firebase
- DELETE old files if still present: src/views/CrazyChampionshipView.tsx, src/views/admin/AdminCrazy.tsx
- Old test championships created before this update must be deleted and created again (they have no stage registration data).
