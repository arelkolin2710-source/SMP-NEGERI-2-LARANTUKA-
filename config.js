// ============================================================
//  PENGATURAN UTAMA  -  ubah di sini bila perlu
// ============================================================

// Konfigurasi proyek Firebase (dari Firebase Console > Project settings).
// Catatan: nilai ini memang publik. Keamanan data dijaga oleh firestore.rules.
export const firebaseConfig = {
  apiKey: "AIzaSyC77rgeL_NH3IOwN98DkC9BgSpBFAmH63k",
  authDomain: "smpweb-7ae4f.firebaseapp.com",
  projectId: "smpweb-7ae4f",
  storageBucket: "smpweb-7ae4f.firebasestorage.app",
  messagingSenderId: "930368037558",
  appId: "1:930368037558:web:185011c1ff1eccd31c3c17",
  measurementId: "G-QQEGC0YLN7"
};

export const SEKOLAH = {
  nama: "SMP NEGERI 2 LARANTUKA",
  singkat: "SMPN 2 Larantuka",
  daerah: "Flores Timur, Nusa Tenggara Timur",
  motto: "Beriman, Berakhlak Mulia, Kreatif, Mandiri, Berwawasan Global, dan Berprestasi",
  logo: "assets/logo.png",
  logoKecil: "assets/logo-128.png"
};

// Login memakai NISN (siswa) atau username (guru/admin). Firebase Authentication butuh format email,
// jadi dibuat email internal. Domain example.com dipakai karena dicadangkan IANA: tidak dimiliki siapa pun.
export const EMAIL_DOMAIN = "smpn2larantuka.example.com";

// Batas aman ukuran satu dokumen soal (Firestore maksimum 1 MiB).
export const MAX_DOC_BYTES = 900000;
