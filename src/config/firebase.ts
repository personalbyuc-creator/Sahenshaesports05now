import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getDatabase } from "firebase/database";

// Web app's Firebase configuration provided by user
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

// Initialize Firebase
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);

