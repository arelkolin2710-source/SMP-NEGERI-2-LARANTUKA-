// Halaman layar proyektor: alamat + QR agar semua siswa terhubung. Tidak butuh login.
import { SEKOLAH } from "./config.js";
import { $, esc, icon } from "./util.js";
import { qrSvg } from "./qr.js";

export function renderLayar(root) {
  const url = location.origin + location.pathname.replace(/index\.html$/, "");
  let wifi = "";
  try { wifi = localStorage.getItem("layar_wifi") || ""; } catch (e) { /* abaikan */ }
  root.innerHTML = `<div class="layar">
    <img class="logo" src="${esc(SEKOLAH.logo)}" alt="">
    <h1>${esc(SEKOLAH.nama)}</h1><div class="sub">Asesmen &amp; Absensi Digital</div>
    <div class="cols">
      <div id="qr" aria-label="Kode QR alamat website"></div>
      <div class="steps">
        <div class="step"><b>1</b><div>Sambungkan HP/laptop ke internet<span id="wf">${wifi ? ` (WiFi: <u>${esc(wifi)}</u>)` : ""}</span></div></div>
        <div class="step"><b>2</b><div>Pindai QR atau buka alamat:<br><span class="addr">${esc(url)}</span></div></div>
        <div class="step"><b>3</b><div>Masuk dengan <u>NISN</u> dan kata sandi dari kartu login</div></div>
      </div>
    </div>
    <div class="bar"><input id="wi" placeholder="Nama WiFi (opsional)" value="${esc(wifi)}"><button class="btn" id="fs">${icon("grid", 16)} Layar penuh</button><a class="btn" href="#/login">← Kembali</a></div>
  </div>`;
  try { $("#qr", root).innerHTML = qrSvg(url); } catch (e) { $("#qr", root).textContent = url; }
  $("#wi", root).oninput = (e) => {
    const v = e.target.value.trim();
    $("#wf", root).innerHTML = v ? ` (WiFi: <u>${esc(v)}</u>)` : "";
    try { localStorage.setItem("layar_wifi", v); } catch (x) { /* abaikan */ }
  };
  $("#fs", root).onclick = () => { const d = document.documentElement; (d.requestFullscreen || d.webkitRequestFullscreen || (() => {})).call(d); };
}
