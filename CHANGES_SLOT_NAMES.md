# Per-slot player names

1. Join screen (Confirm & Join): one In-Game Name box for EVERY selected slot (8 slots = 8 boxes, labelled T1 • S1 … T2 • S4). "Team Leader" text removed. Pay button stays disabled until every box has a name.
2. Match -> Joined Members: one row per slot, e.g. `T1·S1  Name`, `T2·S1  Name`, sorted by slot. Old bookings (one name for all seats) show that name on each seat.
3. Admin -> match players: shows every slot's name under the player.
4. Names are saved as `slotNames: { s1: "..", s2: ".." }` in matchParticipants, matchMembers and userMatches. No new database rules needed.

Copy these files over your project (same paths).
