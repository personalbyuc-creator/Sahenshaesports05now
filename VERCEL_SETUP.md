# Online deposits (ZapUPI) on Vercel – setup in 5 minutes

The payment code runs as a Vercel serverless function: `api/zapupi/[action].ts`.
(`server.ts` is only used by the Google AI Studio preview.)

## 1) Environment variables  (Vercel → Project → Settings → Environment Variables → add for *Production*)
| Name | Value |
|---|---|
| `ZAPUPI_KEY` | your ZapUPI key (starts with `zap…`) – paste it ONLY here, never in the code |
| `FIREBASE_SERVICE_ACCOUNT` | Firebase Console → ⚙ Project settings → Service accounts → **Generate new private key** → open the downloaded .json, copy EVERYTHING (or paste its base64) |
| `FIREBASE_DATABASE_URL` | optional – default is the database in `src/config/firebase.ts` |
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
