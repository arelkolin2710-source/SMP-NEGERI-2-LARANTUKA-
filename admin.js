// Tampilan admin: data siswa (lengkap), impor massal, data guru, kartu login.
import {
  auth, db, doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, writeBatch, serverTimestamp,
  withSecondaryAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, updatePassword, deleteUser, toEmail
} from "./firebase.js";
import { SEKOLAH } from "./config.js";
import { $, $$, esc, icon, toast, modal, confirmBox, S, bindClicks, parseDelimited, toCSV, download, randomPw, sleep, errMsg, normKelas, normNama, fmtTgl, bust } from "./util.js";
import { semuaSiswa, semuaGuru, daftarKelas } from "./data.js";

const isAdmin = () => S.me.role === "admin";
const kelasId = (k) => k.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "kelas";

// ---------------------------------------------------------------- akun
async function buatAkun({ id, pw, profil }) {
  const email = toEmail(id);
  let uid;
  await withSecondaryAuth(async (a2) => {
    try {
      uid = (await createUserWithEmailAndPassword(a2, email, pw)).user.uid;
    } catch (e) {
      if (String(e.code).includes("email-already-in-use")) {
        try { uid = (await signInWithEmailAndPassword(a2, email, pw)).user.uid; }
        catch (x) { throw new Error(`ID ${id} sudah terdaftar di Firebase Authentication dengan kata sandi lain. Hapus dulu di Firebase Console > Authentication, atau gunakan ID lain.`); }
      } else throw e;
    }
  });
  const wb = writeBatch(db);
  wb.set(doc(db, "users", uid), { ...profil, username: id, aktif: true, email, dibuat: serverTimestamp() });
  wb.set(doc(db, "kredensial", uid), { pw, email, diperbarui: serverTimestamp() });
  if (profil.role === "siswa" && profil.kelas) wb.set(doc(db, "kelas", kelasId(profil.kelas)), { nama: profil.kelas });
  await wb.commit();
  return uid;
}

async function resetSandi(user, baru) {
  const k = await getDoc(doc(db, "kredensial", user.id));
  if (!k.exists()) throw new Error("Kata sandi lama tidak tercatat, sehingga tidak bisa direset otomatis. Hapus akun ini di Firebase Console > Authentication lalu tambahkan kembali.");
  const email = toEmail(user.username || user.nisn);
  await withSecondaryAuth(async (a2) => {
    let c;
    try { c = await signInWithEmailAndPassword(a2, email, k.data().pw); }
    catch (e) { throw new Error("Sandi tersimpan tidak cocok dengan akun di Authentication (mungkin diubah langsung di Console). Hapus akun di Console lalu tambahkan kembali."); }
    await updatePassword(c.user, baru);
  });
  await setDoc(doc(db, "kredensial", user.id), { pw: baru, email, diperbarui: serverTimestamp() });
}

async function hapusAkun(user) {
  let authOk = true;
  try {
    const k = await getDoc(doc(db, "kredensial", user.id));
    if (k.exists()) {
      await withSecondaryAuth(async (a2) => { const c = await signInWithEmailAndPassword(a2, toEmail(user.username || user.nisn), k.data().pw); await deleteUser(c.user); });
    } else authOk = false;
  } catch (e) { authOk = false; }
  const ps = await getDocs(query(collection(db, "peserta"), where("uid", "==", user.id)));
  const wb = writeBatch(db);
  ps.docs.forEach((d) => wb.delete(d.ref));
  wb.delete(doc(db, "users", user.id)); wb.delete(doc(db, "kredensial", user.id));
  await wb.commit();
  return authOk;
}

// ---------------------------------------------------------------- impor
const normJK = (v) => { const s = String(v || "").trim().toLowerCase(); return s.startsWith("l") ? "L" : s.startsWith("p") ? "P" : ""; };
function normTgl(v) {
  const s = String(v || "").trim(); let m;
  if ((m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s))) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  if ((m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s))) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}
const KOLOM = ["nisn", "nama", "kelas", "jk", "nis", "tempat_lahir", "tgl_lahir", "password"];
function parseImpor(text) {
  const rows = parseDelimited(text);
  if (!rows.length) return [];
  let map = KOLOM.map((_, i) => i), start = 0;
  const h = rows[0].map((x) => x.toLowerCase().replace(/[\s-]+/g, "_"));
  if (h.some((x) => x === "nisn" || x === "nama" || x === "nama_lengkap")) {
    start = 1;
    const alias = { nama_lengkap: "nama", jenis_kelamin: "jk", tempat: "tempat_lahir", tanggal_lahir: "tgl_lahir", kata_sandi: "password", sandi: "password" };
    map = KOLOM.map((k) => h.findIndex((x) => (alias[x] || x) === k));
  }
  return rows.slice(start).map((r) => {
    const g = (k) => { const i = map[KOLOM.indexOf(k)]; return i >= 0 && i < r.length ? r[i].trim() : ""; };
    return { nisn: g("nisn").replace(/\s+/g, ""), nama: normNama(g("nama")), kelas: normKelas(g("kelas")), jk: normJK(g("jk")), nis: g("nis"), tempatLahir: g("tempat_lahir"), tglLahir: normTgl(g("tgl_lahir")), pw: g("password") };
  });
}

function dialogImpor(root, onDone) {
  const m = modal({
    title: "Impor banyak siswa", wide: true,
    body: `<p class="mut" style="margin-top:0">Tempel dari Excel/Google Sheets, atau pilih file CSV. Kolom (urut): <code>nisn, nama, kelas, jk, nis, tempat_lahir, tgl_lahir, password</code>. Hanya <b>nisn, nama, kelas</b> yang wajib. Baris judul boleh ada. Sandi kosong = dibuatkan acak.</p>
      <div class="row"><button class="btn sm" id="tpl">${icon("download", 14)} Unduh template CSV</button><label class="btn sm ghost" style="margin:0">${icon("upload", 14)} Pilih file CSV<input type="file" id="fcsv" accept=".csv,.txt,.tsv" class="hide"></label></div>
      <textarea id="imt" style="min-height:150px;font-family:ui-monospace,Menlo,monospace;font-size:13px" class="gap-s" placeholder="1234567890\tAndi Pratama\tVII A\tL\t2301\tLarantuka\t2012-05-14"></textarea>
      <div id="imp" class="gap-s"></div>`,
    actions: [{ label: "Tutup", cls: "ghost" }, { label: "Mulai impor", cls: "primary", onClick: () => { jalan(); return false; } }]
  });
  const area = $("#imt", m.body), info = $("#imp", m.body);
  $("#tpl", m.body).onclick = () => download("template-siswa.csv", toCSV([KOLOM, ["1234567890", "Andi Pratama", "VII A", "L", "2301", "Larantuka", "2012-05-14", ""], ["1234567891", "Siti Nurhaliza", "VII A", "P", "2302", "Waiwerang", "2012-08-02", ""]]));
  $("#fcsv", m.body).onchange = async (e) => { const f = e.target.files[0]; if (f) { area.value = await f.text(); prev(); } };
  const prev = () => { const r = parseImpor(area.value); info.innerHTML = r.length ? `<div class="notice info">${r.length} baris terbaca. Klik <b>Mulai impor</b>.</div>` : ""; };
  area.oninput = prev;
  let running = false;
  async function jalan() {
    if (running) return;
    const rows = parseImpor(area.value);
    if (!rows.length) { toast("Belum ada data untuk diimpor", "err"); return; }
    const ada = new Set((await semuaSiswa(true)).map((s) => String(s.nisn)));
    running = true;
    const btn = $$(".modal-f .btn", m.el)[1]; btn.disabled = true;
    const log = []; let ok = 0, skip = 0, gagal = 0;
    info.innerHTML = `<div class="notice info"><b id="pg">0 / ${rows.length}</b><div style="height:8px;background:#fff;border-radius:6px;margin-top:6px;overflow:hidden"><div id="pb" style="height:100%;width:0;background:var(--navy)"></div></div></div><div id="lg" class="small gap-s" style="max-height:170px;overflow:auto"></div>`;
    const upd = (i) => { $("#pg", m.body).textContent = `${i} / ${rows.length} (berhasil ${ok}, dilewati ${skip}, gagal ${gagal})`; $("#pb", m.body).style.width = (100 * i / rows.length) + "%"; $("#lg", m.body).innerHTML = log.slice(-60).map((x) => `<div>${x}</div>`).join(""); };
    let henti = false;
    for (let i = 0; i < rows.length && !henti; i++) {
      const r = rows[i], n = i + 1;
      const why = !/^\d{5,12}$/.test(r.nisn) ? "NISN harus angka 5–12 digit" : !r.nama ? "nama kosong" : !r.kelas ? "kelas kosong" : r.pw && r.pw.length < 6 ? "sandi minimal 6 karakter" : ada.has(r.nisn) ? "NISN sudah terdaftar" : "";
      if (why) { skip++; log.push(`Baris ${n} (${esc(r.nisn || "-")}): dilewati — ${why}`); upd(i + 1); continue; }
      try {
        await buatAkun({ id: r.nisn, pw: r.pw || randomPw(6), profil: { role: "siswa", nama: r.nama, nisn: r.nisn, nis: r.nis, kelas: r.kelas, jk: r.jk, tempatLahir: r.tempatLahir, tglLahir: r.tglLahir } });
        ada.add(r.nisn); ok++;
      } catch (e) {
        const c = String(e.code || "");
        if (c.includes("too-many-requests") || c.includes("quota")) { log.push(`<b>Dihentikan di baris ${n}:</b> batas pembuatan akun Firebase tercapai. Tunggu ±1 jam atau pindah jaringan, lalu impor lagi (data yang sudah masuk otomatis dilewati).`); henti = true; }
        else { gagal++; log.push(`Baris ${n} (${esc(r.nisn)}): gagal — ${esc(errMsg(e))}`); }
      }
      upd(i + 1);
      await sleep(250);
    }
    bust("siswa", "kelas");
    running = false; btn.disabled = false;
    toast(`Selesai: ${ok} siswa ditambahkan`, ok ? "ok" : "");
    onDone();
  }
}

// ---------------------------------------------------------------- data siswa
const FIELD_SISWA = (s = {}, edit = false) => `
  <div class="grid g2"><div style="grid-column:1/-1"><label class="f">Nama lengkap *</label><input id="fn" value="${esc(s.nama || "")}" placeholder="sesuai ijazah / data pokok"></div>
  <div><label class="f">NISN * ${edit ? "(tidak bisa diubah)" : ""}</label><input id="fi" inputmode="numeric" value="${esc(s.nisn || "")}" ${edit ? "disabled" : ""} placeholder="10 digit"></div>
  <div><label class="f">NIS (nomor induk sekolah)</label><input id="fs" value="${esc(s.nis || "")}"></div>
  <div><label class="f">Kelas *</label><input id="fk" list="kl" value="${esc(s.kelas || "")}" placeholder="mis. VII A"></div>
  <div><label class="f">Jenis kelamin</label><select id="fj"><option value="">–</option><option value="L" ${s.jk === "L" ? "selected" : ""}>Laki-laki</option><option value="P" ${s.jk === "P" ? "selected" : ""}>Perempuan</option></select></div>
  <div><label class="f">Tempat lahir</label><input id="ft" value="${esc(s.tempatLahir || "")}"></div>
  <div><label class="f">Tanggal lahir</label><input id="fl" type="date" value="${esc(s.tglLahir || "")}"></div></div>`;

export async function viewSiswa(root) {
  const admin = isAdmin();
  root.innerHTML = `<div class="page-h between"><div><h2>Data Siswa</h2><p id="cnt">Memuat…</p></div>${admin ? `<div class="row">
    <button class="btn primary" data-act="tambah">${icon("plus", 16)} Tambah siswa</button><button class="btn" data-act="impor">${icon("upload", 16)} Impor massal</button>
    <a class="btn" href="#/kartu">${icon("printer", 16)} Kartu login</a></div>` : ""}</div>
    <div class="toolbar"><div class="search">${icon("search", 16)}<input id="q" placeholder="Cari nama / NISN…"></div><select id="kf"><option value="">Semua kelas</option></select>
    <button class="btn ghost" data-act="csv">${icon("download", 16)} Unduh CSV</button><button class="btn ghost" data-act="muat">${icon("refresh", 16)}</button></div>
    <datalist id="kl"></datalist><div class="card"><div class="table-wrap"><table><thead><tr><th>#</th><th>Nama lengkap</th><th>NISN</th><th>NIS</th><th>Kelas</th><th>L/P</th><th>Tempat, tgl lahir</th>${admin ? "<th>Status</th><th></th>" : ""}</tr></thead><tbody id="tb"></tbody></table></div></div>`;
  let data = [], kelas = [];
  async function muat(force) {
    data = await semuaSiswa(force);
    kelas = await daftarKelas(force).catch(() => []);
    const kf = $("#kf", root), cur = kf.value;
    kf.innerHTML = `<option value="">Semua kelas</option>` + kelas.map((k) => `<option ${k === cur ? "selected" : ""}>${esc(k)}</option>`).join("");
    $("#kl", root).innerHTML = kelas.map((k) => `<option value="${esc(k)}">`).join("");
    tampil();
  }
  function saring() {
    const q = $("#q", root).value.trim().toLowerCase(), k = $("#kf", root).value;
    return data.filter((s) => (!k || s.kelas === k) && (!q || (s.nama + " " + s.nisn + " " + (s.nis || "")).toLowerCase().includes(q)));
  }
  function tampil() {
    const rows = saring(), MAX = 200;
    $("#cnt", root).textContent = `${data.length} siswa terdaftar${rows.length !== data.length ? ` · ${rows.length} cocok dengan filter` : ""}`;
    $("#tb", root).innerHTML = rows.slice(0, MAX).map((s, i) => `<tr><td>${i + 1}</td><td><b>${esc(s.nama)}</b></td><td>${esc(s.nisn)}</td><td>${esc(s.nis || "")}</td><td>${esc(s.kelas || "")}</td><td>${esc(s.jk || "")}</td>
      <td class="small">${esc([s.tempatLahir, fmtTgl(s.tglLahir)].filter(Boolean).join(", "))}</td>
      ${admin ? `<td>${s.aktif ? '<span class="badge ok">Aktif</span>' : '<span class="badge bad">Nonaktif</span>'}</td><td class="num" style="white-space:nowrap">
        <button class="btn sm ghost" data-act="edit" data-id="${s.id}" title="Edit">${icon("edit", 14)}</button><button class="btn sm ghost" data-act="sandi" data-id="${s.id}" title="Reset kata sandi">${icon("key", 14)}</button>
        <button class="btn sm ghost" data-act="aktif" data-id="${s.id}" title="${s.aktif ? "Nonaktifkan" : "Aktifkan"}">${icon("lock", 14)}</button><button class="btn sm ghost" data-act="hapus" data-id="${s.id}" title="Hapus">${icon("trash", 14)}</button></td>` : ""}</tr>`).join("")
      + (rows.length > MAX ? `<tr><td colspan="9" class="empty">Menampilkan ${MAX} dari ${rows.length}. Persempit dengan pencarian atau filter kelas.</td></tr>` : "") || `<tr><td colspan="9" class="empty">Belum ada siswa.</td></tr>`;
  }
  const cari = () => tampil();
  $("#q", root).oninput = cari; $("#kf", root).onchange = cari;
  const by = (id) => data.find((x) => x.id === id);

  function bacaForm(edit, lama) {
    const g = (id) => $("#" + id).value.trim();
    const nama = normNama(g("fn")), nisn = edit ? lama.nisn : g("fi").replace(/\s+/g, ""), kelasV = normKelas(g("fk"));
    if (!nama) throw new Error("Nama lengkap wajib diisi.");
    if (!edit && !/^\d{5,12}$/.test(nisn)) throw new Error("NISN harus berupa angka (5–12 digit, biasanya 10).");
    if (!kelasV) throw new Error("Kelas wajib diisi.");
    return { role: "siswa", nama, nisn, nis: g("fs"), kelas: kelasV, jk: g("fj"), tempatLahir: g("ft"), tglLahir: g("fl") };
  }

  bindClicks(root, {
    muat: () => muat(true).catch((e) => toast(errMsg(e), "err")),
    csv: () => download("data-siswa.csv", toCSV([["NISN", "Nama", "NIS", "Kelas", "JK", "Tempat lahir", "Tanggal lahir", "Status"], ...saring().map((s) => [s.nisn, s.nama, s.nis || "", s.kelas || "", s.jk || "", s.tempatLahir || "", s.tglLahir || "", s.aktif ? "Aktif" : "Nonaktif"])])),
    impor: () => dialogImpor(root, () => muat(false)),
    tambah: () => modal({
      title: "Tambah siswa", wide: true,
      body: FIELD_SISWA() + `<label class="f">Kata sandi (kosong = dibuatkan acak)</label><input id="fp" autocomplete="off" placeholder="min. 6 karakter">`,
      actions: [{ label: "Batal", cls: "ghost" }, { label: "Simpan", cls: "primary", onClick: async () => {
        let p; try { p = bacaForm(false); } catch (e) { toast(e.message, "err"); return false; }
        if (data.some((s) => String(s.nisn) === p.nisn)) { toast("NISN sudah terdaftar.", "err"); return false; }
        const pw = $("#fp").value.trim() || randomPw(6);
        if (pw.length < 6) { toast("Kata sandi minimal 6 karakter.", "err"); return false; }
        await buatAkun({ id: p.nisn, pw, profil: p });
        bust("siswa", "kelas"); await muat(true);
        modal({ title: "Siswa ditambahkan", body: `<p><b>${esc(p.nama)}</b> (NISN ${esc(p.nisn)}) berhasil dibuat.</p><div class="notice">Kata sandi: <b style="font:800 20px ui-monospace,monospace;letter-spacing:2px">${esc(pw)}</b><br><span class="small">Bisa dilihat lagi di menu Kartu login.</span></div>`, actions: [{ label: "OK", cls: "primary" }] });
      } }]
    }),
    edit: (el) => { const s = by(el.dataset.id); modal({
      title: "Edit data siswa", wide: true, body: FIELD_SISWA(s, true),
      actions: [{ label: "Batal", cls: "ghost" }, { label: "Simpan", cls: "primary", onClick: async () => {
        let p; try { p = bacaForm(true, s); } catch (e) { toast(e.message, "err"); return false; }
        const { role, nisn, ...ubah } = p;
        const wb = writeBatch(db); wb.update(doc(db, "users", s.id), ubah); wb.set(doc(db, "kelas", kelasId(p.kelas)), { nama: p.kelas }); await wb.commit();
        bust("siswa", "kelas"); await muat(true); toast("Tersimpan", "ok");
      } }]
    }); },
    sandi: (el) => { const s = by(el.dataset.id); modal({
      title: `Reset kata sandi`, body: `<p style="margin-top:0"><b>${esc(s.nama)}</b> · NISN ${esc(s.nisn)}</p><label class="f">Kata sandi baru (kosong = dibuatkan acak)</label><input id="np" autocomplete="off" placeholder="min. 6 karakter">`,
      actions: [{ label: "Batal", cls: "ghost" }, { label: "Reset", cls: "primary", onClick: async () => {
        const pw = $("#np").value.trim() || randomPw(6);
        if (pw.length < 6) { toast("Minimal 6 karakter", "err"); return false; }
        await resetSandi(s, pw);
        modal({ title: "Kata sandi diganti", body: `<div class="notice ok">Kata sandi baru untuk <b>${esc(s.nama)}</b>:<div style="font:800 24px ui-monospace,monospace;letter-spacing:3px;margin-top:6px">${esc(pw)}</div></div>`, actions: [{ label: "OK", cls: "primary" }] });
      } }]
    }); },
    aktif: async (el) => { const s = by(el.dataset.id); try { await updateDoc(doc(db, "users", s.id), { aktif: !s.aktif }); bust("siswa"); await muat(true); toast(s.aktif ? "Akun dinonaktifkan" : "Akun diaktifkan", "ok"); } catch (e) { toast(errMsg(e), "err"); } },
    hapus: async (el) => { const s = by(el.dataset.id);
      if (!(await confirmBox(`Hapus ${s.nama} (NISN ${s.nisn})? Data profil dan hasil ujiannya ikut terhapus. Tindakan ini tidak bisa dibatalkan.`, { danger: true, ok: "Hapus permanen" }))) return;
      try { const authOk = await hapusAkun(s); bust("siswa", "kelas"); await muat(true); toast(authOk ? "Siswa dihapus" : "Data dihapus. Akun login di Firebase Authentication perlu dihapus manual di Console.", authOk ? "ok" : ""); } catch (e) { toast(errMsg(e), "err"); }
    }
  });
  await muat(false);
}

// ---------------------------------------------------------------- data guru
export async function viewGuru(root) {
  root.innerHTML = `<div class="page-h between"><div><h2>Data Guru &amp; Admin</h2><p>Akun untuk membuat soal, memantau ujian, dan mengelola sistem.</p></div><button class="btn primary" data-act="tambah">${icon("plus", 16)} Tambah guru</button></div>
    <div class="card"><div class="table-wrap"><table><thead><tr><th>Nama</th><th>Username</th><th>Peran</th><th>NIP / Mapel</th><th>Status</th><th></th></tr></thead><tbody id="tb"></tbody></table></div></div>`;
  let data = [];
  async function muat(force) {
    data = await semuaGuru(force);
    $("#tb", root).innerHTML = data.map((g) => `<tr><td><b>${esc(g.nama)}</b></td><td>${esc(g.username || "")}</td><td><span class="badge ${g.role === "admin" ? "gold" : "blue"}">${g.role}</span></td><td class="small">${esc([g.nip, g.mapel].filter(Boolean).join(" · "))}</td>
      <td>${g.aktif ? '<span class="badge ok">Aktif</span>' : '<span class="badge bad">Nonaktif</span>'}</td><td class="num" style="white-space:nowrap">
      <button class="btn sm ghost" data-act="sandi" data-id="${g.id}" title="Reset kata sandi">${icon("key", 14)}</button>
      ${g.id !== S.uid ? `<button class="btn sm ghost" data-act="aktif" data-id="${g.id}" title="${g.aktif ? "Nonaktifkan" : "Aktifkan"}">${icon("lock", 14)}</button><button class="btn sm ghost" data-act="hapus" data-id="${g.id}" title="Hapus">${icon("trash", 14)}</button>` : '<span class="small mut">(Anda)</span>'}</td></tr>`).join("") || `<tr><td colspan="6" class="empty">Belum ada data.</td></tr>`;
  }
  const by = (id) => data.find((x) => x.id === id);
  bindClicks(root, {
    tambah: () => modal({
      title: "Tambah guru / admin",
      body: `<label class="f">Nama lengkap *</label><input id="gn"><div class="grid g2"><div><label class="f">Username * (huruf kecil/angka)</label><input id="gu" autocapitalize="off" placeholder="mis. budi.s"></div>
        <div><label class="f">Peran</label><select id="gr"><option value="guru">Guru</option><option value="admin">Admin</option></select></div>
        <div><label class="f">NIP (opsional)</label><input id="gp"></div><div><label class="f">Mata pelajaran (opsional)</label><input id="gm"></div></div>
        <label class="f">Kata sandi (kosong = dibuatkan acak, min. 6)</label><input id="gw" autocomplete="off">`,
      actions: [{ label: "Batal", cls: "ghost" }, { label: "Simpan", cls: "primary", onClick: async () => {
        const nama = normNama($("#gn").value), un = $("#gu").value.trim().toLowerCase(), pw = $("#gw").value.trim() || randomPw(8);
        if (!nama) { toast("Nama wajib diisi", "err"); return false; }
        if (!/^[a-z0-9._-]{3,30}$/.test(un)) { toast("Username 3–30 karakter: huruf kecil, angka, titik, strip", "err"); return false; }
        if (pw.length < 6) { toast("Kata sandi minimal 6 karakter", "err"); return false; }
        await buatAkun({ id: un, pw, profil: { role: $("#gr").value, nama, nip: $("#gp").value.trim(), mapel: $("#gm").value.trim() } });
        bust("guru"); await muat(true);
        modal({ title: "Akun dibuat", body: `<div class="notice ok"><b>${esc(nama)}</b><br>Username: <b>${esc(un)}</b><br>Kata sandi: <b style="font:800 20px ui-monospace,monospace">${esc(pw)}</b><div class="small gap-s">Catat dan serahkan ke yang bersangkutan. Mereka dapat menggantinya setelah masuk.</div></div>`, actions: [{ label: "OK", cls: "primary" }] });
      } }]
    }),
    sandi: (el) => { const g = by(el.dataset.id); modal({
      title: "Reset kata sandi", body: `<p style="margin-top:0"><b>${esc(g.nama)}</b> (${esc(g.username || "")})</p><label class="f">Kata sandi baru (kosong = acak)</label><input id="np" autocomplete="off">`,
      actions: [{ label: "Batal", cls: "ghost" }, { label: "Reset", cls: "primary", onClick: async () => {
        const pw = $("#np").value.trim() || randomPw(8);
        if (pw.length < 6) { toast("Minimal 6 karakter", "err"); return false; }
        await resetSandi(g, pw);
        modal({ title: "Kata sandi diganti", body: `<div class="notice ok">Kata sandi baru: <b style="font:800 20px ui-monospace,monospace">${esc(pw)}</b></div>`, actions: [{ label: "OK", cls: "primary" }] });
      } }]
    }); },
    aktif: async (el) => { const g = by(el.dataset.id); try { await updateDoc(doc(db, "users", g.id), { aktif: !g.aktif }); await muat(true); } catch (e) { toast(errMsg(e), "err"); } },
    hapus: async (el) => { const g = by(el.dataset.id);
      if (!(await confirmBox(`Hapus akun ${g.nama}? Ujian yang pernah dibuatnya tetap ada.`, { danger: true, ok: "Hapus" }))) return;
      try { const ok = await hapusAkun(g); await muat(true); toast(ok ? "Akun dihapus" : "Data dihapus. Hapus akun login di Firebase Console > Authentication.", ok ? "ok" : ""); } catch (e) { toast(errMsg(e), "err"); }
    }
  });
  await muat(false);
}

// ---------------------------------------------------------------- kartu login
export async function viewKartu(root) {
  const kelas = await daftarKelas(true).catch(() => []);
  root.innerHTML = `<div class="page-h between no-print"><div><h2>Kartu Login Siswa</h2><p>Cetak lalu potong. Simpan dengan aman: kartu berisi kata sandi.</p></div>
    <div class="row"><select id="kk" style="width:auto"><option value="">Pilih kelas…</option>${kelas.map((k) => `<option>${esc(k)}</option>`).join("")}</select><button class="btn primary" data-act="cetak">${icon("printer", 16)} Cetak</button></div></div><div id="kg" class="kartu-grid"><div class="card empty" style="grid-column:1/-1">Pilih kelas untuk menampilkan kartu.</div></div>`;
  const url = location.origin + location.pathname.replace(/index\.html$/, "");
  $("#kk", root).onchange = async (e) => {
    const k = e.target.value; if (!k) return;
    $("#kg", root).innerHTML = `<div class="card empty" style="grid-column:1/-1">Memuat…</div>`;
    try {
      const siswa = (await semuaSiswa(true)).filter((s) => s.kelas === k);
      const pw = await Promise.all(siswa.map((s) => getDoc(doc(db, "kredensial", s.id)).then((x) => (x.exists() ? x.data().pw : "—")).catch(() => "—")));
      $("#kg", root).innerHTML = siswa.map((s, i) => `<div class="kartu"><div class="kh"><img src="${esc(SEKOLAH.logoKecil)}" alt=""><div><b>${esc(SEKOLAH.nama)}</b><span>Kartu Login Asesmen Digital</span></div></div>
        <table><tr><td>Nama</td><td><b>${esc(s.nama)}</b></td></tr><tr><td>Kelas</td><td>${esc(s.kelas)}</td></tr><tr><td>Username</td><td><b>${esc(s.nisn)}</b> <span style="color:#777">(NISN)</span></td></tr><tr><td>Kata sandi</td><td class="pw">${esc(pw[i])}</td></tr></table>
        <div class="url">Alamat: ${esc(url)}</div></div>`).join("") || `<div class="card empty" style="grid-column:1/-1">Belum ada siswa di kelas ini.</div>`;
    } catch (ex) { toast(errMsg(ex), "err"); }
  };
  bindClicks(root, { cetak: () => window.print() });
}
