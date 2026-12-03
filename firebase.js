// Inisialisasi Firebase (Authentication + Firestore). Versi SDK disamakan dengan kode dari Firebase Console.
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import * as A from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import * as F from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig, EMAIL_DOMAIN } from "./config.js";

export const app = initializeApp(firebaseConfig);
export const auth = A.getAuth(app);

// Cache offline: jawaban ujian tetap aman bila internet putus-nyambung.
export const db = (() => {
  try {
    return F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  } catch (e) {
    return F.getFirestore(app);
  }
})();

export const {
  doc, collection, getDoc, getDocs, getDocFromServer, setDoc, updateDoc, deleteDoc, query, where, limit,
  writeBatch, onSnapshot, serverTimestamp, increment, Timestamp, getCountFromServer
} = F;

export const {
  signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, signOut, updatePassword, deleteUser
} = A;

export const toEmail = (id) => String(id || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "") + "@" + EMAIL_DOMAIN;

// Instance Auth kedua, supaya admin bisa membuat/mereset akun siswa tanpa ter-logout.
export async function withSecondaryAuth(fn) {
  const sec = getApps().find((x) => x.name === "secondary") || initializeApp(firebaseConfig, "secondary");
  const a2 = A.getAuth(sec);
  try {
    return await fn(a2);
  } finally {
    try { await A.signOut(a2); } catch (e) { /* abaikan */ }
  }
}
