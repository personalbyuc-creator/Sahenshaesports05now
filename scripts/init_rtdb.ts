import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { getDatabase, ref, get, set } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyBLgKgSH1fWICGHwdPx_YYScS8chzXy3Vo",
  authDomain: "sahenshaesports05-b3e70.firebaseapp.com",
  databaseURL: "https://sahenshaesports05-b3e70-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "sahenshaesports05-b3e70",
  storageBucket: "sahenshaesports05-b3e70.firebasestorage.app",
  messagingSenderId: "335894386907",
  appId: "1:335894386907:web:c9880609b42727b9ed54fe",
  measurementId: "G-VPXS9H4LY3"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

async function testConnection() {
  console.log("--------------------------------------------------");
  console.log("Firebase Realtime Database Connection Verification");
  console.log("Database URL:", firebaseConfig.databaseURL);
  console.log("--------------------------------------------------");

  // 1. Unauthenticated test
  try {
    console.log("1. Testing unauthenticated read at root '/'...");
    const snap = await get(ref(db, "/"));
    console.log("SUCCESS: Unauthenticated read allowed!");
    console.log("Top level keys:", snap.exists() ? Object.keys(snap.val()) : "(empty root)");
  } catch (err: any) {
    console.log("UNAUTHENTICATED READ RESULT:", err.message);
  }

  // 2. Testing Firebase Auth service
  const testEmail = "Sahenshaesports05@gmail.com";
  console.log(`\n2. Testing Firebase Auth with admin email (${testEmail})...`);
  try {
    await signInWithEmailAndPassword(auth, testEmail, "check_credentials").catch((authErr: any) => {
      console.log("Auth response:", authErr.code, "-", authErr.message);
      if (authErr.code === "auth/invalid-credential" || authErr.code === "auth/user-not-found") {
        console.log("Firebase Auth service connection is ONLINE and working!");
      }
    });
  } catch (authErr: any) {
    console.log("Auth check error:", authErr.message);
  }

  console.log("--------------------------------------------------");
  process.exit(0);
}

testConnection();
