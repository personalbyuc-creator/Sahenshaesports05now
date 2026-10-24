import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { getDatabase, ref, get, set } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyAiJwPWkXgvVky0Ad3bq21DrN7Ut9yxurc",
  authDomain: "sahensha-e-sport-5e2f7.firebaseapp.com",
  databaseURL: "https://sahensha-e-sport-5e2f7-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "sahensha-e-sport-5e2f7",
  storageBucket: "sahensha-e-sport-5e2f7.firebasestorage.app",
  messagingSenderId: "765869121626",
  appId: "1:765869121626:web:67603c37ed08cea6793863",
  measurementId: "G-F3QS9NMEKX"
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
