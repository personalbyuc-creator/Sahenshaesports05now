# Android native fix (white box + floating bottom bar)

Project zip me `android/` folder nahi tha, isliye ye 3 files template hain.
Apne Android Studio / Capacitor project me ye karo:

1. `capacitor.config.ts` -> `plugins.Keyboard.resize = 'none'` add karo.
2. `android/app/src/main/res/values/styles.xml` -> AppTheme me 3 marked lines add karo.
3. `AndroidManifest.xml` -> `<activity ...>` me ye rakho:
   `android:windowSoftInputMode="adjustResize"`
4. `MainActivity.java` me window/WebView background dark karo (file ke andar hai).
5. Terminal: `npm run build && npx cap sync android` phir app dobara build karo.

Agar Capacitor use nahi kar rahe (sirf WebView/APK wrapper), to bhi step 2-4 same hain.
