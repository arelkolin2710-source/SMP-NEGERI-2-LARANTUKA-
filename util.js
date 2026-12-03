// Fungsi bantu umum: DOM, tampilan (toast/modal), format, CSV, gambar, penilaian.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Status global aplikasi
export const S = { user: null, uid: null, me: null, cleanup: [], cache: {}, settingUp: false };

export async function cached(key, ttlMs, fn) {
  const c = S.cache[key];
  if (c && Date.now() - c.t < ttlMs) return c.v;
  const v = await fn();
  S.cache[key] = { t: Date.now(), v };
  return v;
}
export const bust = (...keys) => keys.forEach((k) => { if (k === "*") S.cache = {}; else delete S.cache[k]; });

// ---------- ikon (gaya Feather, garis) ----------
const ICONS = {
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  check: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>',
  printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  play: '<polygon points="5 3 19 12 5 21 5 3"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  award: '<circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h3M20 17v4"/>'
};
export function icon(name, size = 18) {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;
}

// ---------- toast & modal ----------
export function toast(msg, type = "") {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.append(t); }
  t.textContent = msg;
  t.className = "show " + type;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.className = ""), type === "err" ? 5200 : 3200);
}

export function modal({ title = "", body = "", actions = [], wide = false, onClose } = {}) {
  const root = document.createElement("div");
  root.className = "modal-bg";
  root.innerHTML = `<div class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true"><div class="modal-h"><h3>${esc(title)}</h3><button class="icon-btn" data-x aria-label="Tutup">${icon("x")}</button></div><div class="modal-b"></div><div class="modal-f"></div></div>`;
  const b = $(".modal-b", root);
  if (typeof body === "string") b.innerHTML = body; else b.append(body);
  const f = $(".modal-f", root);
  const api = {
    el: root,
    body: b,
    close() {
      document.removeEventListener("keydown", onKey);
      root.remove();
      if (onClose) onClose();
    }
  };
  const onKey = (e) => { if (e.key === "Escape") api.close(); };
  document.addEventListener("keydown", onKey);
  $("[data-x]", root).addEventListener("click", api.close);
  root.addEventListener("mousedown", (e) => { if (e.target === root) api.close(); });
  actions.forEach((a) => {
    const btn = document.createElement("button");
    btn.className = "btn " + (a.cls || "");
    btn.textContent = a.label;
    btn.addEventListener("click", async () => {
      if (!a.onClick) return api.close();
      btn.disabled = true;
      try {
        const r = await a.onClick(api);
        if (r === false) btn.disabled = false; else api.close();
      } catch (e) {
        btn.disabled = false;
        toast(e.message || String(e), "err");
      }
    });
    f.append(btn);
  });
  document.body.append(root);
  const first = $("input:not([type=hidden]),select,textarea", b);
  if (first) setTimeout(() => first.focus(), 30);
  return api;
}

export function confirmBox(msg, { ok = "Ya", danger = false, title = "Konfirmasi" } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const fin = (v) => { if (!done) { done = true; resolve(v); } };
    modal({
      title,
      body: `<p style="margin:0;white-space:pre-line">${esc(msg)}</p>`,
      actions: [
        { label: "Batal", cls: "ghost", onClick: () => { fin(false); } },
        { label: ok, cls: danger ? "danger" : "primary", onClick: () => { fin(true); } }
      ],
      onClose: () => fin(false)
    });
  });
}

// Tombol dengan atribut data-act="nama" dipetakan ke fungsi.
export function bindClicks(root, handlers) {
  root.addEventListener("click", (ev) => {
    const el = ev.target.closest("[data-act]");
    if (!el || !root.contains(el)) return;
    const fn = handlers[el.dataset.act];
    if (fn) { ev.preventDefault(); fn(el, ev); }
  });
}

export function setPath(obj, path, val) {
  const p = path.split(".");
  let o = obj;
  for (let i = 0; i < p.length - 1; i++) o = o[p[i]];
  o[p[p.length - 1]] = val;
}
export function bindInputs(root, state, after) {
  const h = (ev) => {
    const el = ev.target.closest("[data-path]");
    if (!el) return;
    let v;
    if (el.type === "checkbox") v = el.checked;
    else if (el.type === "radio") { if (!el.checked) return; v = el.value; }
    else v = el.value;
    setPath(state, el.dataset.path, v);
    if (after) after(el, ev);
  };
  root.addEventListener("input", h);
  root.addEventListener("change", h);
}

// ---------- waktu ----------
export function tsMs(v) {
  if (v == null) return null;
  if (typeof v === "number") return v;
  if (typeof v.toMillis === "function") return v.toMillis();
  if (v instanceof Date) return v.getTime();
  return null;
}
const BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const p2 = (n) => String(n).padStart(2, "0");
export function fmtTime(v) { const m = tsMs(v); if (m == null) return ""; const d = new Date(m); return `${p2(d.getHours())}.${p2(d.getMinutes())}`; }
export function fmtDate(v) { const m = tsMs(v); if (m == null) return ""; const d = new Date(m); return `${d.getDate()} ${BLN[d.getMonth()]} ${d.getFullYear()}`; }
export function fmtDT(v) { const m = tsMs(v); return m == null ? "" : `${fmtDate(m)} ${fmtTime(m)}`; }
export function fmtTgl(iso) { // yyyy-mm-dd -> 5 Mei 2012
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? `${+m[3]} ${BLN[+m[2] - 1]} ${m[1]}` : "";
}
export function relTime(ms, now = Date.now()) {
  if (ms == null) return "";
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return s + " dtk lalu";
  if (s < 3600) return Math.floor(s / 60) + " mnt lalu";
  return Math.floor(s / 3600) + " jam lalu";
}
export function hariIni() { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }
export function mmss(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? h + ":" : "") + p2(m) + ":" + p2(s);
}

// ---------- teks ----------
export const normKelas = (s) => String(s || "").trim().replace(/\s+/g, " ").toUpperCase();
export const normNama = (s) => { const t = String(s || "").trim().replace(/\s+/g, " "); return t === t.toLowerCase() || t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s.'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : t; };
const SAFE = "abcdefghjkmnpqrstuvwxyz23456789"; // tanpa huruf/angka yang mudah tertukar
export function randomPw(len = 6) {
  const a = new Uint32Array(len); crypto.getRandomValues(a);
  return Array.from(a, (x) => SAFE[x % SAFE.length]).join("");
}
export function randomToken(len = 6) {
  const a = new Uint32Array(len); crypto.getRandomValues(a);
  return Array.from(a, (x) => SAFE[x % SAFE.length]).join("").toUpperCase();
}
export function randomKode4() { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(a[0] % 10000).padStart(4, "0"); }
export function withTimeout(p, ms, msg = "Waktu tunggu habis. Periksa koneksi internet.") {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(Object.assign(new Error(msg), { code: "timeout" })), ms); })]).finally(() => clearTimeout(t));
}

// ---------- CSV ----------
export function parseDelimited(text) {
  text = String(text || "").replace(/^﻿/, "").replace(/\r/g, "");
  const first = text.split("\n").find((l) => l.trim()) || "";
  const cand = ["\t", ";", ","].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0];
  const delim = cand[1] > 1 ? cand[0] : ",";
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cur.trim()); cur = ""; }
    else if (c === "\n") { row.push(cur.trim()); cur = ""; if (row.some((x) => x !== "")) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur.trim()); if (row.some((x) => x !== "")) rows.push(row);
  return rows;
}
export function toCSV(rows) {
  return rows.map((r) => r.map((v) => { const s = String(v ?? ""); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",")).join("\r\n");
}
export function download(name, text, mime = "text/csv;charset=utf-8") {
  const blob = new Blob(["﻿" + text], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- gambar ----------
// Gambar dikecilkan lalu disimpan langsung di Firestore (tanpa Firebase Storage).
export async function compressImage(file, { max = 900, maxBytes = 200000 } = {}) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error("File bukan gambar yang valid")); im.src = url; });
    let scale = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    let q = 0.82, out = "";
    for (let i = 0; i < 8; i++) {
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
      cv.height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
      const cx = cv.getContext("2d");
      cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
      cx.drawImage(img, 0, 0, cv.width, cv.height);
      out = cv.toDataURL("image/jpeg", q);
      if (out.length * 0.75 <= maxBytes) return out;
      if (q > 0.55) q -= 0.12; else scale *= 0.8;
    }
    return out;
  } finally { URL.revokeObjectURL(url); }
}
export function pickImage() {
  return new Promise((resolve) => {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = "image/*";
    inp.onchange = () => resolve(inp.files[0] || null);
    inp.click();
  });
}

// ---------- acak & penilaian ----------
export function seededRng(str) {
  let h = 1779033703 ^ String(str).length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = (h ^= h >>> 16) >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const normT = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const numOf = (s) => { const t = String(s).trim().replace(",", "."); return t !== "" && /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : null; };
export function cekIsian(jawab, kunci) {
  const j = normT(jawab);
  if (!j) return false;
  return String(kunci || "").split("|").some((k) => {
    k = normT(k);
    if (!k) return false;
    if (j === k) return true;
    const a = numOf(j), b = numOf(k);
    return a !== null && b !== null && Math.abs(a - b) < 1e-9;
  });
}
// Mengembalikan {ok: true|false|null, got, max}. ok=null artinya esai (dinilai manual).
export function nilaiSoal(soal, kunciEntry, jawab, skorEsai) {
  const max = Number(soal.bobot) || 1;
  const k = kunciEntry ? kunciEntry.kunci : "";
  if (soal.tipe === "essay") {
    const sk = skorEsai ? skorEsai[soal.id] : undefined;
    if (typeof sk === "number") return { ok: null, got: Math.min(Math.max(sk, 0), max), max, dinilai: true };
    return { ok: null, got: 0, max, dinilai: false, adaJawab: !!String(jawab ?? "").trim() };
  }
  const ok = soal.tipe === "pg" ? jawab === k : cekIsian(jawab, k);
  return { ok, got: ok ? max : 0, max };
}
export function hitungSkor(soalList, kunci, jawaban, skorEsai) {
  let tot = 0, got = 0, benar = 0, perlu = 0;
  for (const s of soalList) {
    const r = nilaiSoal(s, kunci[s.id], (jawaban || {})[s.id], skorEsai);
    tot += r.max; got += r.got;
    if (r.ok === true) benar++;
    if (s.tipe === "essay" && !r.dinilai && r.adaJawab) perlu++;
  }
  return { nilai: tot ? Math.round((1000 * got) / tot) / 10 : 0, benar, perlu };
}
export const terisi = (v) => String(v ?? "").trim() !== "";

export function errMsg(e) {
  const c = e && e.code ? String(e.code) : "";
  if (c.includes("permission-denied")) return "Tidak diizinkan oleh aturan keamanan (Firestore Rules). Pastikan rules terbaru sudah dipublikasikan dan akun Anda aktif.";
  if (c.includes("unavailable") || c.includes("network") || c === "timeout") return "Koneksi internet bermasalah. Coba lagi.";
  if (c.includes("too-many-requests")) return "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.";
  if (c.includes("quota") || c.includes("resource-exhausted")) return "Kuota Firebase hari ini habis. Coba lagi besok atau upgrade paket (lihat PANDUAN).";
  return (e && e.message) || String(e);
}
