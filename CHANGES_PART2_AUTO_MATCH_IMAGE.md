# PART 2 – Auto match create + Match image

## 1. ⏱ Auto Create Matches (Admin → Matches → "⏱ Auto" button)
Sequence: 1) Category → 2) Match title → 3) Kitne match → 4) Gap (30 min / 1 hour / 1.5 hours / 2 hours / custom minutes) → Create.
- Title me number apne aap lagta hai: "BR SURVIVE MATCH NUMBER" → #126, #127 … (First match number tum set karo). `{n}` likhoge to number wahi lagega.
- Time window: "Time window use karo" tick karo → first match time se last match time tak har gap par match bante hain (count auto nikalta hai).
- Preview me har match ka naam + time dikhta hai, phir "Create N matches". Ek baar me max 48.
- Har match ki settings (map, type, TPP/FPP, slots, entry, per kill, prize pool, rank prizes, rules, image) ek hi baar bharni hain.

## 2. Match image
- Create / Edit / Copy form me "Match image" – photo upload ya URL link. Preview form me dikhta hai.
- Matches list card me image **"Today 07:00 PM • in 5h" line ke theek niche** dikhti hai (prize boxes se upar).
  Image nahi di to card bilkul pehle jaisa. Match detail page ke top banner me bhi yehi image aati hai.

## Files
Naye: `src/views/admin/AdminAutoMatches.tsx`
Badle: `src/types/index.ts`, `src/services/matches.ts`, `src/views/admin/AdminMatches.tsx`, `src/views/MatchesView.tsx`, `src/views/MatchDetailView.tsx`
Database rules me koi change nahi.
