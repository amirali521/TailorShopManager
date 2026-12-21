import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";

// Firebase Web App configuration for Tailorshopmanager (tailorflow-17625)
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyBzm02B_6KaHll-aOtMARnW1vxkoRTgS5s",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "tailorflow-17625.firebaseapp.com",
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || "https://tailorflow-17625-default-rtdb.firebaseio.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "tailorflow-17625",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "tailorflow-17625.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "995723418350",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:995723418350:web:d11fb38c6ed8077abbf1ff"
};

// Prevent duplicate initialization in dev HMR environment
const firebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(firebaseApp);

// Enable robust, multi-tab offline cache persistence
export const db = initializeFirestore(firebaseApp, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
});

export const googleProvider = new GoogleAuthProvider();

export { signInWithPopup, signOut };
