# PART 1 – Sahensha Grand League Champions + Sounds

## Kya naya hai
1. **Last stage = CLASH SQUAD GRAND FINALE (Top 2)** – 3, 4 ya 5 stages ho, admin form save karte waqt hamesha aakhiri stage
   "Clash Squad Grand Finale" (2 players/teams, Clash Squad) ban jata hai aur usse pichhli stage se Top 2 qualify hote hain.
2. **🏆 HALL OF CHAMPIONS (HISTORY)** – Grand League page par permanent section. Finale result declare hote hi
   `glChampions/<id>` me record save hota hai (championship delete karne par bhi nahi hatta):
   tournament name + mode, date, 🥇 name + prize (+ team ke saare members), 🥈 name + prize.
   Purane (pehle se ended) tournaments bhi automatically dikhte hain.
3. **Total Cups + Streak** – `🏆 1x/2x/3x CHAMPION`; lagatar jeetne par `🔥 2x STREAK`, `🔥 HAT-TRICK CHAMPION`,
   `👑 UNDEFEATED EMPEROR` (4-5+). Haarne par (jab player khela aur nahi jeeta) streak reset, cups rehte hain.
4. **Badge jaha dikhta hai**: Hall of Champions, Slots list, Leaderboard (naya `👑 Champions` tab + har row ke niche),
   Player Card (golden Grand Cup shield + streak + last win date + PNG card), Profile page.
5. **Share / Download Trophy** – har champion ke neeche button; golden "Sahensha Grand League Champion Certificate" PNG
   (phone me share sheet, warna download).
6. **Champion celebration** – jeetne wala player app khole to full-screen golden confetti + royal fanfare (ek baar). Hall of Champions
   kholne par bhi fanfare + confetti, chhota Mute/Unmute icon ke saath.
7. **Gaming sounds sirf 4 jagah**: App open (royal intro), Match join / slot book (lock sound), Spin/Scratch/Coins (reward sound),
   Level Up (celebration). Har button ka tap sound band kar diya. **Profile → Game Sounds ON/OFF** toggle (yaad rehta hai).

## Sound ke baare me
Server pe internet nahi tha, isliye Pixabay/Mixkit MP3 download nahi kar paya. Saari sounds app ke andar **Web Audio se bani hui hain
(100% copyright-free, koi MP3 file nahi, app size nahi badhta)**. Agar tum asli MP3 chahte ho: `src/utils/sound.ts` me
`playVictory()` ko `new Audio('/sounds/victory.mp3').play()` se badal do.

## Files
Naye: `src/utils/glChampions.ts`, `src/hooks/useGlChampions.ts`, `src/components/ChampionsHall.tsx`
Badle: `src/utils/sound.ts`, `src/services/grandLeague.ts`, `src/views/admin/AdminGrandLeague.tsx`, `src/views/GrandLeagueView.tsx`,
`src/views/HallOfFameView.tsx`, `src/views/ProfileView.tsx`, `src/components/PlayerCard.tsx`, `src/components/LoadingScreen.tsx`,
`src/App.tsx`, `src/context/AppContext.tsx`, `database.rules.json`

## ZAROORI
`database.rules.json` me naya node `glChampions` add hua hai → **Firebase Console → Realtime Database → Rules me publish karo**
(warna Hall of Champions save/read nahi hoga).
