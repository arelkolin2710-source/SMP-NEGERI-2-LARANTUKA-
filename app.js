// Pintu masuk aplikasi: status login, profil, router hash, kerangka halaman.
import { auth, onAuthStateChanged, signOut } from "./firebase.js";
import { SEKOLAH } from "./config.js";
import { $, $$, esc, icon, toast, S, errMsg } from "./util.js";
import { loadProfile, renderLogin, renderSetup, ubahSandi } from "./auth.js";
import { viewBeranda, viewUjian, viewSimulasi, viewAbsen, viewRiwayat, mulaiDemo } from "./siswa.js";
import { viewBerandaStaf, viewUjianGuru, viewMonitor, viewAbsenGuru } from "./guru.js";
import { viewSiswa, viewGuru, viewKartu } from "./admin.js";
import { renderLayar } from "./layar.js";
import { renderPanduan } from "./panduan.js";

const app = document.getElementById("app");
const PUBLIK = ["login", "setup", "layar"];

const NAV = {
  siswa: [["beranda", "Beranda", "home"], ["ujian", "Ujian", "file"], ["simulasi", "Simulasi", "play"], ["absen", "Absensi", "check"], ["riwayat", "Riwayat nilai", "award"], ["panduan", "Panduan", "help"]],
  guru: [["beranda", "Beranda", "home"], ["ujian", "Ujian & Soal", "file"], ["absen", "Absensi", "check"], ["siswa", "Data Siswa", "users"], ["panduan", "Panduan", "help"]],
  admin: [["beranda", "Beranda", "home"], ["ujian", "Ujian & Soal", "file"], ["absen", "Absensi", "check"], ["siswa", "Data Siswa", "users"], ["guru", "Data Guru", "user"], ["kartu", "Kartu Login", "printer"], ["panduan", "Panduan", "help"]]
};

function parseHash() {
  const h = (location.hash || "").replace(/^#\/?/, "");
  const [name, ...rest] = h.split("/");
  return { name: name || "", param: decodeURIComponent(rest.join("/") || "") };
}

function jalankanCleanup() {
  const c = S.cleanup; S.cleanup = [];
  c.forEach((f) => { try { f(); } catch (e) { /* abaikan */ } });
}

function splash(msg = "Memuat…") {
  app.innerHTML = `<div class="splash"><div style="text-align:center"><img src="${esc(SEKOLAH.logoKecil)}" alt=""><p>${esc(msg)}</p></div></div>`;
}

function pesanBlok(judul, isi) {
  jalankanCleanup();
  app.innerHTML = `<div class="overlay-full"><div class="box card"><img src="${esc(SEKOLAH.logoKecil)}" width="80" alt=""><h2>${esc(judul)}</h2><p class="mut">${esc(isi)}</p><button class="btn primary" id="kb">Kembali ke halaman masuk</button></div></div>`;
  $("#kb").onclick = () => { location.hash = "#/login"; renderRoute(); };
}

function kerangka() {
  const role = S.me.role, nav = NAV[role] || NAV.siswa;
  const label = role === "admin" ? "Administrator" : role === "guru" ? "Guru" : `Kelas ${S.me.kelas || "-"}`;
  app.innerHTML = `<header class="app-head"><button class="icon-btn burger" id="bg" aria-label="Menu" style="color:#fff">${icon("menu", 22)}</button>
    <img src="${esc(SEKOLAH.logoKecil)}" alt=""><div class="t"><b>${esc(SEKOLAH.nama)}</b><span>Asesmen &amp; Absensi Digital</span></div>
    <div class="user"><div class="who"><b>${esc(S.me.nama)}</b><span>${esc(label)}</span></div>
    <button class="icon-btn" id="pw" title="Ganti kata sandi" style="color:#fff">${icon("key", 18)}</button>
    <button class="icon-btn" id="lo" title="Keluar" style="color:#fff">${icon("logout", 18)}</button></div></header>
    <div class="layout"><nav class="side" id="side">${nav.map(([k, t, ic]) => `<a href="#/${k}" data-nav="${k}">${icon(ic, 18)}<span>${esc(t)}</span></a>`).join("")}
      ${role !== "siswa" ? `<div class="sep">Kelas</div><a href="#/layar" target="_blank">${icon("monitor", 18)}<span>Layar siswa (QR)</span></a>` : ""}</nav>
    <main class="main"><div id="view"></div></main></div>`;
  $("#bg").onclick = () => $("#side").classList.toggle("open");
  $("#side").onclick = (e) => { if (e.target.closest("a")) $("#side").classList.remove("open"); };
  $("#pw").onclick = () => ubahSandi();
  $("#lo").onclick = async () => { try { await signOut(auth); } catch (e) { toast(errMsg(e), "err"); } };
}

const SISWA_VIEW = { beranda: viewBeranda, ujian: viewUjian, simulasi: viewSimulasi, absen: viewAbsen, riwayat: viewRiwayat, panduan: renderPanduan };
const STAF_VIEW = { beranda: viewBerandaStaf, ujian: viewUjianGuru, absen: viewAbsenGuru, siswa: viewSiswa, panduan: renderPanduan };

let routeSeq = 0;
async function renderRoute() {
  const seq = ++routeSeq;
  const { name, param } = parseHash();
  jalankanCleanup();
  if (name === "layar") { renderLayar(app); return; }
  if (!S.me) {
    if (name === "setup") { renderSetup(app, { onDone: (u) => masuk(u) }); return; }
    renderLogin(app, { onDemo: () => mulaiDemo(null) });
    return;
  }
  if (name === "login" || name === "setup" || name === "") { location.hash = "#/beranda"; return; }
  if (!$("#view")) kerangka();
  const role = S.me.role, staf = role !== "siswa";
  let fn;
  if (staf) {
    if (name === "pantau") fn = (r) => viewMonitor(r, param);
    else if (name === "guru" && role === "admin") fn = viewGuru;
    else if (name === "kartu" && role === "admin") fn = viewKartu;
    else fn = STAF_VIEW[name];
  } else fn = SISWA_VIEW[name];
  if (!fn) { location.hash = "#/beranda"; return; }
  const navKey = name === "pantau" ? "ujian" : name;
  $$("#side a[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === navKey));
  const old = $("#view"), view = document.createElement("div");
  view.id = "view"; old.replaceWith(view);
  window.scrollTo(0, 0);
  try { await fn(view); }
  catch (e) {
    if (seq !== routeSeq) return;
    console.error(e);
    view.innerHTML = `<div class="card"><div class="notice bad"><b>Gagal memuat halaman.</b><br>${esc(errMsg(e))}</div><div class="row gap-s"><button class="btn" onclick="location.reload()">Muat ulang</button></div></div>`;
  }
}

async function masuk(user) {
  splash("Memuat profil…");
  let p = null;
  try { p = await loadProfile(user.uid); }
  catch (e) { S.me = null; pesanBlok("Gagal memuat profil", errMsg(e)); try { await signOut(auth); } catch (x) { /* abaikan */ } return; }
  if (!p) { S.me = null; pesanBlok("Profil tidak ditemukan", "Akun ini belum terdaftar di sekolah. Hubungi admin untuk dibuatkan data."); try { await signOut(auth); } catch (x) { /* abaikan */ } return; }
  if (p.aktif === false) { S.me = null; pesanBlok("Akun dinonaktifkan", "Hubungi admin sekolah."); try { await signOut(auth); } catch (x) { /* abaikan */ } return; }
  S.user = user; S.uid = user.uid; S.me = p;
  if (!location.hash || /^#\/(login|setup)?$/.test(location.hash)) location.hash = "#/beranda";
  renderRoute();
}

window.addEventListener("hashchange", () => { if (!document.querySelector(".exam")) renderRoute(); });

splash();
onAuthStateChanged(auth, (user) => {
  if (S.settingUp) return;
  if (user) { masuk(user); return; }
  const blokir = document.querySelector(".overlay-full");
  S.user = null; S.uid = null; S.me = null; S.cache = {};
  if (blokir) return;
  const n = parseHash().name;
  if (!PUBLIK.includes(n)) location.hash = "#/login";
  renderRoute();
});
