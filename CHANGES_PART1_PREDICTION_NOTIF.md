# PART 1 – Sahensha Adda icon + Notification ON/OFF + Fan Prediction (backend + admin)

## Done
1. Home: 5 round buttons -> Earn | Top Players | My Wallet | **Sahensha Adda** (bell, unread badge) | Support
2. Sahensha Adda page: **Notifications ON/OFF switch**. OFF = phone push stops. In-app notifications ALWAYS come (unchanged).
   - stored in `pushOff/<uid>`; server (api/push) skips those players for room / broadcast / grand-league pushes.
3. Fan Prediction: service, DB rules, auto reward, Super Admin control (ON/OFF + 10/20 coins + live vote count).

## Files
- src/views/HomeView.tsx
- src/views/NotificationsView.tsx
- src/services/push.ts
- src/services/grandLeague.ts
- src/views/admin/AdminGrandLeague.tsx
- src/types/index.ts
- api/push/[action].ts
- database.rules.json   (**publish these rules in Firebase** - new nodes: pushOff, glVotes)

## Remaining (Part 2)
- Fan voting UI in Grand League screen (Player A vs B, vote button, live %, "you voted", reward banner)
- Typecheck/build run (no node_modules in this sandbox)

# PART 2 – Fan voting UI (done)
- src/views/GrandLeagueView.tsx : "FAN PREDICTION • FREE VOTE" card (Player A vs B, live %, one free vote, "your pick", winner + reward banner)
- src/views/BonusView.tsx : label for the new "prediction" bonus source
