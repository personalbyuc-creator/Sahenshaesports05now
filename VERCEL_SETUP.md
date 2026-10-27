# Online deposits (ZapUPI) on Vercel – setup in 5 minutes

The payment code runs as a Vercel serverless function: `api/zapupi/[action].ts`.
(`server.ts` is only used by the Google AI Studio preview.)

## 1) Environment variables  (Vercel → Project → Settings → Environment Variables → add for *Production*)
| Name | Value |
|---|---|
| `ZAPUPI_KEY` | your ZapUPI key (starts with `zap…`) – paste it ONLY here, never in the code |
| `FIREBASE_SERVICE_ACCOUNT` | Firebase Console → ⚙ Project settings → Service accounts → **Generate new private key** → open the downloaded .json, copy EVERYTHING (or paste its base64) |
| `FIREBASE_DATABASE_URL` | optional – default is the database in `src/config/firebase.ts` |
| `CRON_SECRET` | any long random text (e.g. 30 random letters/digits). Needed so the nightly auto-cleanup can run |
| `APP_URL` | optional – e.g. `https://your-site.vercel.app` |

After adding / changing variables: **Deployments → ⋯ → Redeploy**.

## 2) Check it works
Open `https://YOUR-SITE.vercel.app/api/zapupi/health`
- `{"ok":true,"ready":true,"zapKeySet":true}`  → ready ✅
- `"problem": "..."` → it tells you which variable is missing.

## 3) Firebase rules
Publish the updated `database.rules.json` (Realtime Database → Rules). Players can no longer create or edit gateway orders – only the server can.

## 4) ZapUPI dashboard
If ZapUPI asks for a webhook URL, use `https://YOUR-SITE.vercel.app/api/zapupi/webhook`. (The order also sets its own webhook URL, and the wallet re-checks pending payments by itself.)

## Safety notes
- The key and service account live only in Vercel environment variables.
- The wallet is credited only after the server asks ZapUPI itself, the amount matches, and only once per order.
- If your key was ever shared in a chat/screenshot, create a new key in the ZapUPI dashboard and put the new one in Vercel.

## Payment popup
The deposit now opens the ZapUPI payment window INSIDE the app (browser kit `https://zapupi.com/single-html-web-kit.js`). The popup only tells the app "go and check" – the wallet is credited by the server after it asks ZapUPI itself, so nobody can fake a payment. If the popup cannot open, the app falls back to the normal redirect.

## Auto cleanup (keeps Realtime Database small)
`api/cleanup.ts` runs every night (03:00 India time, see `crons` in `vercel.json`) and from Admin → Overview → "Clean now".
| What | Deleted after |
|---|---|
| Notifications (broadcast + personal) | 24 hours |
| Players' wallet history, admin audit logs, unpaid gateway orders | 7 days |
| Finished deposit / withdrawal records, paid gateway orders, settled challenges | 30 days |
| Internal wallet markers | 45 days |
**Never deleted:** matches (any status), joined players, results, wallets, pending requests, users, bans, staff.
To change the times edit `RETENTION` at the top of `api/cleanup.ts`.

## Referral (api/referral/[action].ts)
Uses the same `FIREBASE_SERVICE_ACCOUNT` variable. Rules (Admin → Settings → Referral): new player gets welcome cash (default ₹5, Deposit wallet) the moment he registers with a friend's link/code; the friend who invited gets the referrer reward (default ₹10) only after the new player deposited ₹20+ AND joined 1 match. Invite link format: `https://YOUR-SITE.vercel.app/?ref=CODE`.

## Admin sections
Banners (Home carousel, 3-second slide), Links (social channels + support, on/off), Settings (referral), Staff (permissions per section: Matches, Categories, Money, Players, Store, Duels, Lucky Draw, Codes, Broadcast, Banners & Links). Staff Management, Settings and Auto-cleanup stay admin-only.
