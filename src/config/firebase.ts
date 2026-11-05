import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getDatabase } from "firebase/database";
import { getStorage } from "firebase/storage";

// Web app's Firebase configuration provided by user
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

// Initialize Firebase
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);
export const storage = getStorage(app);

