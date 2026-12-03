// Layar login, setup awal, ganti sandi, dan pemuatan profil.
import {
  auth, db, doc, getDoc, setDoc, writeBatch, serverTimestamp, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  deleteUser, updatePassword, signOut, toEmail
} from "./firebase.js";
import { SEKOLAH } from "./config.js";
import { $, esc, icon, toast, modal, S } from "./util.js";

export async function loadProfile(uid) {
  const s = await getDoc(doc(db, "users", uid));
  return s.exists() ? { id: s.id, ...s.data() } : null;
}

export function pesanLogin(e) {
  const c = String((e && e.code) || "");
  if (/invalid-credential|wrong-password|user-not-found|invalid-email|missing-password/.test(c)) return "NISN/username atau kata sandi salah.";
  if (c.includes("too-many-requests")) return "Terlalu banyak percobaan gagal. Tunggu beberapa menit lalu coba lagi.";
  if (c.includes("network")) return "Tidak ada koneksi internet. Periksa WiFi/data lalu coba lagi.";
  if (c.includes("operation-not-allowed")) return "Metode login Email/Password belum diaktifkan di Firebase Authentication (lihat PANDUAN, langkah 2).";
  if (c.includes("user-disabled")) return "Akun ini dinonaktifkan. Hubungi admin sekolah.";
  return (e && e.message) || "Gagal masuk.";
}

export async function sudahSetup() {
  try { return (await getDoc(doc(db, "pengaturan", "sistem"))).exists(); } catch (e) { return false; }
}

export function renderLogin(root, { onDemo }) {
  root.innerHTML = `
  <div class="login-wrap">
    <section class="hero">
      <img class="logo" src="${esc(SEKOLAH.logo)}" alt="Logo ${esc(SEKOLAH.nama)}">
      <h1>${esc(SEKOLAH.nama)}</h1>
      <div class="daerah">${esc(SEKOLAH.daerah)}</div>
      <p class="motto">“${esc(SEKOLAH.motto)}”</p>
      <span class="pill">Asesmen &amp; Absensi Digital</span>
    </section>
    <section class="login-side">
      <div class="login-card">
        <div class="mini"><img src="${esc(SEKOLAH.logoKecil)}" alt=""><b>${esc(SEKOLAH.nama)}</b></div>
        <h2>Masuk</h2>
        <p class="sub">Siswa masuk dengan <b>NISN</b>. Guru &amp; admin dengan <b>username</b>.</p>
        <form id="lf" autocomplete="on">
          <label class="f" for="lu">NISN / Username</label>
          <input id="lu" name="username" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" required>
          <label class="f" for="lp">Kata sandi</label>
          <div class="pw-wrap"><input id="lp" name="password" type="password" autocomplete="current-password" required>
            <button type="button" class="icon-btn" id="pwt" aria-label="Tampilkan kata sandi">${icon("eye")}</button></div>
          <div id="lerr" class="notice bad hide gap-s" role="alert"></div>
          <button class="btn primary lg block gap" id="lb" type="submit">Masuk</button>
        </form>
        <div class="links">
          <button class="sim-btn" id="demo" type="button">${icon("play", 22)}<div><b>Coba simulasi ujian</b><span>Contoh soal tanpa login. Kenali tampilan ujian lebih dulu.</span></div></button>
          <a id="setupLink" class="small hide" href="#/setup">Pertama kali memasang sistem? Lakukan setup awal</a>
          <a class="small" href="#/layar">Tampilkan alamat &amp; QR untuk siswa (layar proyektor)</a>
        </div>
        <div class="foot">© ${new Date().getFullYear()} ${esc(SEKOLAH.nama)}</div>
      </div>
    </section>
  </div>`;
  $("#pwt").onclick = () => { const p = $("#lp"); p.type = p.type === "password" ? "text" : "password"; };
  $("#demo").onclick = onDemo;
  $("#lf").onsubmit = async (e) => {
    e.preventDefault();
    const btn = $("#lb"), err = $("#lerr");
    err.classList.add("hide");
    const id = $("#lu").value.trim(), pw = $("#lp").value;
    if (!id || !pw) return;
    btn.disabled = true; btn.textContent = "Memeriksa…";
    try {
      await signInWithEmailAndPassword(auth, toEmail(id), pw);
      // selanjutnya ditangani onAuthStateChanged di app.js
    } catch (ex) {
      err.textContent = pesanLogin(ex); err.classList.remove("hide");
      btn.disabled = false; btn.textContent = "Masuk";
    }
  };
  sudahSetup().then((ok) => { if (!ok) $("#setupLink")?.classList.remove("hide"); });
}

export function renderSetup(root, { onDone }) {
  root.innerHTML = `
  <div class="login-wrap">
    <section class="hero"><img class="logo" src="${esc(SEKOLAH.logo)}" alt=""><h1>Setup Awal</h1><p class="motto">Buat akun administrator pertama. Langkah ini hanya bisa dilakukan satu kali.</p></section>
    <section class="login-side"><div class="login-card">
      <h2>Buat akun admin</h2>
      <div class="notice gap-s">Lakukan <b>segera</b> setelah Firestore Rules dipublikasikan. Setelah admin pertama dibuat, halaman ini terkunci otomatis.</div>
      <form id="sf">
        <label class="f">Nama lengkap admin</label><input id="sn" required>
        <label class="f">Username</label><input id="su" value="admin" autocapitalize="off" required pattern="[A-Za-z0-9._\\-]{3,30}" title="3-30 karakter: huruf, angka, titik, strip">
        <label class="f">Kata sandi (min. 8 karakter)</label><input id="sp" type="password" minlength="8" required autocomplete="new-password">
        <label class="f">Ulangi kata sandi</label><input id="sp2" type="password" minlength="8" required autocomplete="new-password">
        <div id="serr" class="notice bad hide gap-s"></div>
        <button class="btn primary lg block gap" id="sb">Buat akun admin</button>
      </form>
      <div class="links"><a href="#/login">← Kembali ke halaman masuk</a></div>
    </div></section>
  </div>`;
  $("#sf").onsubmit = async (e) => {
    e.preventDefault();
    const err = $("#serr"), btn = $("#sb");
    err.classList.add("hide");
    const nama = $("#sn").value.trim(), username = $("#su").value.trim().toLowerCase(), pw = $("#sp").value;
    if (pw !== $("#sp2").value) { err.textContent = "Kata sandi tidak sama."; err.classList.remove("hide"); return; }
    btn.disabled = true; btn.textContent = "Membuat akun…";
    S.settingUp = true;
    let user = null;
    try {
      try {
        user = (await createUserWithEmailAndPassword(auth, toEmail(username), pw)).user;
      } catch (ex) {
        if (String(ex.code).includes("email-already-in-use")) user = (await signInWithEmailAndPassword(auth, toEmail(username), pw)).user;
        else throw ex;
      }
      const b = writeBatch(db);
      b.set(doc(db, "users", user.uid), { role: "admin", nama, username, aktif: true, dibuat: serverTimestamp() });
      b.set(doc(db, "pengaturan", "sistem"), { setup: true, sekolah: SEKOLAH.nama, dibuat: serverTimestamp(), oleh: user.uid });
      try { await b.commit(); }
      catch (ex) {
        if (String(ex.code).includes("permission-denied")) {
          try { await deleteUser(user); } catch (x) { /* abaikan */ }
          throw new Error("Setup sudah pernah dilakukan (atau Firestore Rules belum dipasang). Minta admin sekolah membuatkan akun, atau periksa PANDUAN langkah 4.");
        }
        throw ex;
      }
      await setDoc(doc(db, "kredensial", user.uid), { pw, email: toEmail(username), diperbarui: serverTimestamp() });
      toast("Akun admin dibuat. Selamat datang!", "ok");
      S.settingUp = false;
      await onDone(user);
    } catch (ex) {
      S.settingUp = false;
      const c = String(ex.code || "");
      err.textContent = c.includes("operation-not-allowed") ? pesanLogin(ex) : c.includes("weak-password") ? "Kata sandi terlalu lemah (min. 6 karakter, disarankan 8+)." : (ex.message || String(ex));
      err.classList.remove("hide");
      btn.disabled = false; btn.textContent = "Buat akun admin";
      try { if (auth.currentUser && !S.me) await signOut(auth); } catch (x) { /* abaikan */ }
    }
  };
}

export function ubahSandi() {
  const m = modal({
    title: "Ganti kata sandi",
    body: `<label class="f">Kata sandi baru (min. 8 karakter)</label><input id="np1" type="password" minlength="8" autocomplete="new-password">
           <label class="f">Ulangi kata sandi baru</label><input id="np2" type="password" autocomplete="new-password">`,
    actions: [
      { label: "Batal", cls: "ghost" },
      {
        label: "Simpan", cls: "primary", onClick: async () => {
          const a = $("#np1").value, b = $("#np2").value;
          if (a.length < 8) { toast("Minimal 8 karakter", "err"); return false; }
          if (a !== b) { toast("Kata sandi tidak sama", "err"); return false; }
          try {
            await updatePassword(auth.currentUser, a);
          } catch (e) {
            if (String(e.code).includes("requires-recent-login")) throw new Error("Demi keamanan, keluar lalu masuk lagi, kemudian ulangi ganti kata sandi.");
            throw e;
          }
          await setDoc(doc(db, "kredensial", S.uid), { pw: a, email: auth.currentUser.email, diperbarui: serverTimestamp() });
          toast("Kata sandi diganti", "ok");
        }
      }
    ]
  });
  return m;
}
