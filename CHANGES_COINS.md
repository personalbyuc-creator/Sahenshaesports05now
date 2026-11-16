# Coins update (₹ removed)

- 1 Coin = 1 unit (old ₹1). All numbers/logic are unchanged; only display text changed.
- New file: `src/components/Coin.tsx` – custom SVG gold coin icon (sizes with the text, or `<Coin size={30} />`).
- Everywhere ₹ was shown in the UI it is now the coin icon (`<Coin />10`), and in toasts / notifications / admin
  messages / server notifications it is written as `10 Coins`.
- Admin form labels now say `(Coins)` instead of ₹.
- Copy this folder over your project (same paths) – no new packages needed.
