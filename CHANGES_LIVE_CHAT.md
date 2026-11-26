# Live Chat, Friends, Block, Personal Chat + Withdrawal limit

## What changed
1. **TopBar** – notification bell removed, **Live Chat** icon (with red badge = friend requests + unread personal chats, green pulse dot when quiet). Notifications are still reachable from the bell on the Profile page.
2. **Live Chat screen** (`src/views/LiveChatView.tsx`)
   - everybody can chat, **1 message every 5 seconds** (countdown on the Send button; the 5 s gap is ALSO enforced by the database rules, so it cannot be bypassed)
   - text only (no photos / files), no links, 200 characters, emoji picker
   - "Chat Friends" button in the top corner + a top section with friend avatars / pending requests
   - online counter, day separators, "N new" jump button, own messages on the right, VIP crown, ADMIN badge
3. **Tap on a player** -> sheet: Add friend / Accept / Cancel request / Message / Remove friend / **Block**. A blocked player's messages are hidden for you, they cannot send requests or personal messages, and they are not told.
4. **Chat Friends panel** – Friends, Requests (accept / decline, sent requests with cancel), Blocked (unblock).
5. **Personal chat** with friends – text only, unread dot, clear chat, block.
6. **Admin tools** – delete any live message, mute / unmute a player (tap the player).
7. **Wallet** – "Daily withdrawal limit **1/1**" (VIP **x/3**) under Deposit / Withdraw and inside the Withdraw window; the confirm button locks when the limit is used.
8. **Cleanup cron** – live chat older than 12 h and personal chat older than 30 days are deleted automatically.

## Files
NEW: src/services/chat.ts, src/context/ChatContext.tsx, src/hooks/usePublicProfiles.ts, src/views/LiveChatView.tsx,
     src/components/chat/{shared,UserSheet,FriendsPanel,DmThread}.tsx
EDITED: src/types/index.ts, src/App.tsx, src/components/TopBar.tsx, src/components/AiHelpFab.tsx, src/views/WalletView.tsx,
        api/cleanup.ts, database.rules.json

## IMPORTANT – deploy step
Publish the new **database.rules.json** (Firebase Console -> Realtime Database -> Rules, or `firebase deploy --only database`).
Without it chat messages / friends will be refused (permission denied).
