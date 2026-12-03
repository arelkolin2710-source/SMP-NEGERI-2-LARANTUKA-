// Tampilan guru/admin: beranda, ujian & pembuat soal, pantau & hasil, absensi.
import {
  db, doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, limit, writeBatch, onSnapshot, serverTimestamp
} from "./firebase.js";
import { SEKOLAH, MAX_DOC_BYTES } from "./config.js";
import {
  $, $$, esc, icon, toast, modal, confirmBox, S, bindClicks, setPath, fmtDT, fmtTime, fmtDate, tsMs, relTime, hariIni,
  randomToken, randomKode4, compressImage, pickImage, parseDelimited, toCSV, download, hitungSkor, terisi, errMsg, normKelas, bust
} from "./util.js";
import { semuaSiswa, siswaByKelas, daftarKelas, hitung } from "./data.js";
import { jalankanSimulasi } from "./siswa.js";

const unsubLater = (fn) => S.cleanup.push(fn);
const isAdmin = () => S.me.role === "admin";

// ---------------------------------------------------------------- beranda
export async function viewBerandaStaf(root) {
  root.innerHTML = `<div class="hero-card"><img src="${esc(SEKOLAH.logoKecil)}" alt=""><div><h2>Selamat datang, ${esc(S.me.nama)}</h2><p>${isAdmin() ? "Administrator" : "Guru"} · ${esc(SEKOLAH.nama)}</p></div></div>
    <div class="grid g4 gap" id="st"><div class="card empty">Memuat…</div></div>
    <div class="card gap"><h3>Mulai dari sini</h3><div class="row">
      ${isAdmin() ? `<a class="btn primary" href="#/siswa">${icon("users", 16)} Data siswa</a>` : ""}
      <a class="btn primary" href="#/ujian">${icon("file", 16)} Buat / kelola ujian</a><a class="btn" href="#/absen">${icon("check", 16)} Buka absensi</a>
      <a class="btn" href="#/layar" target="_blank">${icon("monitor", 16)} Layar proyektor (alamat &amp; QR)</a><a class="btn ghost" href="#/panduan">${icon("help", 16)} Panduan</a></div></div>`;
  try {
    const [ns, ng, nu, nb] = await Promise.all([
      hitung("users", ["role", "==", "siswa"]), hitung("users", ["role", "==", "guru"]),
      hitung("ujian"), hitung("ujian", ["status", "==", "buka"])
    ]);
    const t = (ico, n, l, c = "") => `<div class="card stat"><div class="ico" ${c}>${icon(ico, 22)}</div><div><b>${n}</b><span>${l}</span></div></div>`;
    $("#st", root).innerHTML = t("users", ns, "Siswa") + t("user", ng, "Guru", 'style="background:var(--warn-50);color:var(--warn)"') + t("file", nu, "Ujian & simulasi", 'style="background:var(--ok-50);color:var(--ok)"') + t("play", nb, "Sedang dibuka", 'style="background:var(--bad-50);color:var(--bad)"');
  } catch (e) { $("#st", root).innerHTML = `<div class="card empty">${esc(errMsg(e))}</div>`; }
}

// ---------------------------------------------------------------- pembuat soal
let BLD = null, KELAS = [];
const newQ = (tipe) => ({ id: null, tipe, wacana: "", teks: "", gambar: "", opsi: { a: { t: "", img: "" }, b: { t: "", img: "" }, c: { t: "", img: "" }, d: { t: "", img: "" } }, kunci: "", pembahasan: "", bobot: 1 });

function parseSoalTeks(text) {
  const items = []; let cur = null, last = null;
  for (const line of String(text).replace(/\r/g, "").split("\n")) {
    const s = line.trim(); if (!s) continue;
    const mk = /^(?:jawaban|kunci)\s*[:=]\s*([A-Da-d])\s*$/i.exec(s), mo = /^([A-Da-d])\s*[.)]\s*(.+)$/.exec(s), mq = /^(\d+)\s*[.)]\s*(.+)$/.exec(s);
    if (mk && cur) { cur.kunci = mk[1].toLowerCase(); last = null; }
    else if (mo && cur) { last = mo[1].toLowerCase(); cur.opsi[last].t = mo[2].trim(); }
    else if (mq) { cur = newQ("pg"); cur.teks = mq[2].trim(); items.push(cur); last = "teks"; }
    else if (cur && last) { if (last === "teks") cur.teks += " " + s; else cur.opsi[last].t += " " + s; }
  }
  return items;
}

function qHtml(q, i) {
  const T = { pg: "Pilihan ganda", isian: "Isian singkat", essay: "Uraian (esai)" }[q.tipe];
  const img = (path, val, label, small) => `<span class="imgf">${val ? `<img src="${esc(val)}" class="${small ? "thumb" : "thumb-b"}" alt=""><button class="btn sm ghost" data-act="imgx" data-path="${path}" title="Hapus gambar">${icon("x", 14)}</button>` : ""}<button class="btn sm ghost" data-act="img" data-path="${path}">${icon("image", 14)} ${val ? "Ganti" : label}</button></span>`;
  return `<div class="card qb"><div class="qh"><b>Soal ${i + 1} · ${T}</b><div class="row"><span class="small mut">Bobot</span>
    <input type="number" min="0.1" step="0.5" value="${esc(q.bobot)}" data-path="soal.${i}.bobot" style="width:74px;padding:6px">
    <button class="btn sm ghost" data-act="up" data-i="${i}" title="Naik">↑</button><button class="btn sm ghost" data-act="down" data-i="${i}" title="Turun">↓</button>
    <button class="btn sm danger" data-act="delq" data-i="${i}">${icon("trash", 14)}</button></div></div>
    <label class="f">Teks bacaan / wacana (opsional, tampil di atas pertanyaan)</label><textarea data-path="soal.${i}.wacana" style="min-height:54px">${esc(q.wacana)}</textarea>
    <label class="f">Pertanyaan</label><textarea data-path="soal.${i}.teks">${esc(q.teks)}</textarea>
    <div class="gap-s">${img(`soal.${i}.gambar`, q.gambar, "Tambah gambar soal")}</div>
    ${q.tipe === "pg" ? ["a", "b", "c", "d"].map((k) => `<div class="opr"><label class="kl"><input type="radio" name="kunci${i}" value="${k}" ${q.kunci === k ? "checked" : ""} data-path="soal.${i}.kunci">${k.toUpperCase()}</label>
      <input type="text" value="${esc(q.opsi[k].t)}" placeholder="Pilihan ${k.toUpperCase()} (teks)" data-path="soal.${i}.opsi.${k}.t">${img(`soal.${i}.opsi.${k}.img`, q.opsi[k].img, "Gambar", true)}</div>`).join("")
      + `<div class="small mut gap-s">Pilih bulatan di kiri huruf untuk menandai kunci jawaban. Pilihan boleh berisi teks, gambar, atau keduanya (kosongkan C/D bila hanya 2 pilihan).</div>` : ""}
    ${q.tipe === "isian" ? `<label class="f">Jawaban yang benar (beberapa jawaban benar dipisah tanda |)</label><input value="${esc(q.kunci)}" placeholder="mis. 144   atau   newton|N" data-path="soal.${i}.kunci">
      <div class="small mut gap-s">Huruf besar/kecil dan spasi berlebih diabaikan. Angka 2,5 dan 2.5 dianggap sama.</div>` : ""}
    ${q.tipe === "essay" ? `<label class="f">Pedoman penilaian / contoh jawaban (hanya terlihat guru)</label><textarea data-path="soal.${i}.kunci" style="min-height:54px">${esc(q.kunci)}</textarea>
      <div class="small mut gap-s">Uraian dinilai manual oleh guru di menu Pantau &amp; Hasil.</div>` : ""}
    <label class="f">Pembahasan (opsional; dipakai di simulasi)</label><textarea data-path="soal.${i}.pembahasan" style="min-height:48px">${esc(q.pembahasan)}</textarea></div>`;
}

function drawBuilder(root) {
  const el = $("#bld", root); if (!el) return;
  if (!BLD) { el.innerHTML = ""; return; }
  const b = BLD;
  el.innerHTML = `<div class="card"><h3>${b.id ? "Edit" : "Buat"} ${b.jenis === "simulasi" ? "simulasi" : "ujian"}</h3>
    <div class="grid g2"><div><label class="f">Judul</label><input data-path="judul" value="${esc(b.judul)}" placeholder="mis. Asesmen Matematika Semester 1"></div>
    <div><label class="f">Mata pelajaran</label><input data-path="mapel" value="${esc(b.mapel)}" placeholder="mis. Matematika"></div>
    <div><label class="f">Jenis</label><select data-path="jenis"><option value="ujian" ${b.jenis === "ujian" ? "selected" : ""}>Ujian resmi (pakai token, nilai oleh guru)</option><option value="simulasi" ${b.jenis === "simulasi" ? "selected" : ""}>Simulasi / latihan (nilai &amp; pembahasan langsung)</option></select></div>
    <div><label class="f">Durasi (menit)</label><input type="number" min="1" max="600" data-path="durasi" value="${esc(b.durasi)}"></div></div>
    <label class="f">Untuk kelas</label><div class="chips">${KELAS.map((k) => `<span class="chip ${b.kelas.includes(k) ? "on" : ""}" data-act="kelas" data-k="${esc(k)}">${esc(k)}</span>`).join("") || '<span class="mut small">Belum ada kelas. Tambahkan siswa dulu atau ketik kelas di bawah.</span>'}</div>
    <div class="row gap-s"><input id="kb" placeholder="Tambah kelas lain, mis. VII A" style="max-width:220px"><button class="btn sm" data-act="kelasbaru">Tambah</button></div>
    <div class="row gap"><label class="check"><input type="checkbox" data-path="acak" ${b.acak ? "checked" : ""}> Acak urutan soal &amp; pilihan jawaban</label>
    ${b.jenis === "ujian" ? `<label class="check"><input type="checkbox" data-path="tampilNilai" ${b.tampilNilai ? "checked" : ""}> Tampilkan nilai ke siswa (bisa diubah nanti)</label>` : ""}</div>
    <label class="f">Petunjuk pengerjaan (opsional; satu poin per baris. Kosongkan untuk memakai petunjuk standar)</label><textarea data-path="petunjuk" style="min-height:60px">${esc(b.petunjuk)}</textarea></div>
    ${b.soal.map(qHtml).join("")}
    <div class="card"><div class="row"><button class="btn primary sm" data-act="addq" data-t="pg">${icon("plus", 14)} Pilihan ganda</button><button class="btn primary sm" data-act="addq" data-t="isian">${icon("plus", 14)} Isian singkat</button>
    <button class="btn primary sm" data-act="addq" data-t="essay">${icon("plus", 14)} Uraian</button><button class="btn sm" data-act="impor">${icon("upload", 14)} Impor teks pilihan ganda</button></div>
    <div id="imp" class="hide"><label class="f">Tempel soal: nomor + pertanyaan, opsi A–D, lalu "Jawaban: B"</label><textarea id="imt" placeholder="1. Ibu kota Indonesia?&#10;A. Bandung&#10;B. Jakarta&#10;C. Medan&#10;D. Solo&#10;Jawaban: B"></textarea><button class="btn sm primary gap-s" data-act="imporok">Tambahkan ke daftar</button></div></div>
    <div class="row" style="margin:14px 0 22px"><button class="btn ok lg" data-act="simpan">${icon("check", 16)} Simpan</button><button class="btn ghost lg" data-act="batal">Batal</button></div>`;
}

function validasi() {
  const b = BLD, e = [];
  if (!b.judul.trim()) e.push("Judul belum diisi.");
  if (!b.kelas.length) e.push("Pilih minimal satu kelas.");
  const d = Number(b.durasi);
  if (!Number.isInteger(d) || d < 1 || d > 600) e.push("Durasi harus bilangan bulat 1–600 menit.");
  if (!b.soal.length) e.push("Belum ada soal.");
  b.soal.forEach((q, i) => {
    const n = i + 1;
    if (!q.teks.trim() && !q.gambar) e.push(`Soal ${n}: pertanyaan masih kosong.`);
    if (!(Number(q.bobot) > 0)) e.push(`Soal ${n}: bobot harus lebih dari 0.`);
    if (q.tipe === "pg") {
      const ada = ["a", "b", "c", "d"].filter((k) => q.opsi[k].t.trim() || q.opsi[k].img);
      if (ada.length < 2) e.push(`Soal ${n}: minimal 2 pilihan jawaban.`);
      else if (!ada.includes(q.kunci)) e.push(`Soal ${n}: kunci jawaban belum dipilih (atau menunjuk pilihan kosong).`);
    }
    if (q.tipe === "isian" && !q.kunci.trim()) e.push(`Soal ${n}: jawaban yang benar belum diisi.`);
  });
  return e;
}

async function simpanBld(root) {
  const errs = validasi();
  if (errs.length) { modal({ title: "Periksa kembali", body: `<ul style="margin:0;padding-left:20px">${errs.slice(0, 12).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`, actions: [{ label: "Mengerti", cls: "primary" }] }); return; }
  const b = BLD, edit = !!b.id;
  const uref = edit ? doc(db, "ujian", b.id) : doc(collection(db, "ujian"));
  const uid = uref.id;
  if (edit && b.jenis === "ujian") {
    const p = await getDocs(query(collection(db, "peserta"), where("ujianId", "==", uid), limit(1)));
    if (!p.empty) { toast("Ujian ini sudah dikerjakan siswa sehingga tidak bisa diedit. Gunakan Duplikat.", "err"); return; }
  }
  const docs = b.soal.map((q, i) => {
    const opsi = {};
    if (q.tipe === "pg") ["a", "b", "c", "d"].forEach((k) => { if (q.opsi[k].t.trim() || q.opsi[k].img) opsi[k] = { t: q.opsi[k].t.trim(), img: q.opsi[k].img || "" }; });
    const sid = q.id || doc(collection(db, "ujian", uid, "soal")).id;
    return { sid, data: { no: i + 1, tipe: q.tipe, wacana: q.wacana.trim(), teks: q.teks.trim(), gambar: q.gambar || "", opsi, bobot: Number(q.bobot) }, kunci: { kunci: q.tipe === "pg" ? q.kunci : q.kunci.trim(), pembahasan: q.pembahasan.trim() } };
  });
  for (const [i, x] of docs.entries()) if (JSON.stringify(x.data).length > MAX_DOC_BYTES) { toast(`Soal ${i + 1} terlalu besar (gambar). Kecilkan atau hapus sebagian gambar.`, "err"); return; }
  const meta = { judul: b.judul.trim(), mapel: b.mapel.trim(), jenis: b.jenis, kelas: [...b.kelas], durasi: Number(b.durasi), acak: !!b.acak, tampilNilai: !!b.tampilNilai, petunjuk: b.petunjuk.trim(), jumlahSoal: docs.length, diubah: serverTimestamp() };
  const btn = $('[data-act="simpan"]', root); if (btn) btn.disabled = true;
  try {
    const wb = writeBatch(db);
    if (edit) {
      wb.update(uref, meta);
      const old = await getDocs(collection(db, "ujian", uid, "soal"));
      const keep = new Set(docs.map((x) => x.sid));
      old.docs.forEach((d) => { if (!keep.has(d.id)) wb.delete(d.ref); });
    } else {
      wb.set(uref, { ...meta, status: "draft", guruId: S.uid, guruNama: S.me.nama, dibuat: serverTimestamp() });
    }
    docs.forEach((x) => wb.set(doc(db, "ujian", uid, "soal", x.sid), x.data));
    wb.set(doc(db, "kunci", uid), { k: Object.fromEntries(docs.map((x) => [x.sid, x.kunci])) });
    if (b.jenis === "ujian") {
      const t = edit ? await getDoc(doc(db, "token", uid)) : null;
      if (!t || !t.exists()) wb.set(doc(db, "token", uid), { token: randomToken() });
    }
    await wb.commit();
    toast(`${docs.length} soal tersimpan${edit ? "" : ". Status: Draft. Tekan Buka agar siswa bisa mulai."}`, "ok");
    BLD = null; await viewUjianGuru(root);
  } catch (e) { if (btn) btn.disabled = false; toast(errMsg(e), "err"); }
}

// ---------------------------------------------------------------- daftar ujian
const ST = { draft: ["Draft", "warn"], buka: ["Dibuka", "ok"], tutup: ["Ditutup", ""] };

export async function viewUjianGuru(root) {
  root.innerHTML = `<div class="page-h between"><div><h2>Ujian &amp; Simulasi</h2><p>Buat soal (teks, gambar, isian, uraian), buka untuk siswa, lalu pantau hasilnya.</p></div>
    <div class="row"><button class="btn primary" data-act="baru">${icon("plus", 16)} Ujian baru</button><button class="btn gold" data-act="baru-sim">${icon("play", 16)} Simulasi baru</button></div></div><div id="bld"></div><div id="ul"><div class="empty">Memuat…</div></div>`;
  KELAS = await daftarKelas().catch(() => []);
  const q = isAdmin() ? collection(db, "ujian") : query(collection(db, "ujian"), where("guruId", "==", S.uid));
  const s = await getDocs(q);
  const list = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (tsMs(b.dibuat) || 0) - (tsMs(a.dibuat) || 0));
  root._list = list;
  $("#ul", root).innerHTML = list.length ? list.map((u) => `<div class="card"><div class="between"><div style="min-width:0"><h4 style="font-size:17px">${esc(u.judul)}</h4>
    <div class="row gap-s"><span class="badge ${u.jenis === "simulasi" ? "gold" : "blue"}">${u.jenis === "simulasi" ? "Simulasi" : "Ujian resmi"}</span><span class="badge ${ST[u.status][1]}">${ST[u.status][0]}</span>
    ${u.mapel ? `<span class="badge">${esc(u.mapel)}</span>` : ""}${(u.kelas || []).map((k) => `<span class="badge">${esc(k)}</span>`).join("")}</div>
    <div class="small mut gap-s">${u.jumlahSoal || 0} soal · ${u.durasi} menit${isAdmin() && u.guruNama ? " · " + esc(u.guruNama) : ""} · dibuat ${esc(fmtDate(u.dibuat))}</div></div></div>
    <div class="row gap-s">
      ${u.status !== "buka" ? `<button class="btn sm ok" data-act="status" data-id="${u.id}" data-s="buka">${icon("play", 14)} ${u.status === "tutup" ? "Buka lagi" : "Buka"}</button>` : `<button class="btn sm danger" data-act="status" data-id="${u.id}" data-s="tutup">Tutup</button>`}
      ${u.jenis === "ujian" ? `<button class="btn sm gold" data-act="token" data-id="${u.id}">${icon("key", 14)} Token</button><a class="btn sm primary" href="#/pantau/${u.id}">${icon("monitor", 14)} Pantau &amp; hasil</a>` : ""}
      <button class="btn sm" data-act="pratinjau" data-id="${u.id}">${icon("eye", 14)} Pratinjau</button><button class="btn sm ghost" data-act="edit" data-id="${u.id}">${icon("edit", 14)} Edit</button>
      <button class="btn sm ghost" data-act="dup" data-id="${u.id}">${icon("copy", 14)} Duplikat</button><button class="btn sm ghost" data-act="hapus" data-id="${u.id}">${icon("trash", 14)} Hapus</button></div></div>`).join("")
    : `<div class="card empty">Belum ada ujian. Klik <b>Ujian baru</b> untuk membuat soal pertama.</div>`;
  if (BLD) drawBuilder(root);
  if (!root._bound) { root._bound = true; bindUjianGuru(root); }
}

function bindUjianGuru(root) {
  // input teks/angka/radio/checkbox langsung ke state BLD (tanpa render ulang)
  const onIn = (ev) => {
    if (!BLD) return;
    const el = ev.target.closest("[data-path]"); if (!el) return;
    let v = el.type === "checkbox" ? el.checked : el.value;
    if (el.type === "radio" && !el.checked) return;
    setPath(BLD, el.dataset.path, v);
    if (el.dataset.path === "jenis") drawBuilder(root);
  };
  root.addEventListener("input", onIn); root.addEventListener("change", onIn);

  const byId = (id) => (root._list || []).find((x) => x.id === id);
  bindClicks(root, {
    baru: () => { BLD = { id: null, judul: "", mapel: "", jenis: "ujian", kelas: [], durasi: 60, acak: true, tampilNilai: false, petunjuk: "", soal: [newQ("pg")] }; drawBuilder(root); $("#bld", root).scrollIntoView({ behavior: "smooth" }); },
    "baru-sim": () => { BLD = { id: null, judul: "", mapel: "", jenis: "simulasi", kelas: [], durasi: 30, acak: false, tampilNilai: false, petunjuk: "", soal: [newQ("pg")] }; drawBuilder(root); $("#bld", root).scrollIntoView({ behavior: "smooth" }); },
    kelas: (el) => { const k = el.dataset.k, i = BLD.kelas.indexOf(k); if (i >= 0) BLD.kelas.splice(i, 1); else BLD.kelas.push(k); el.classList.toggle("on"); },
    kelasbaru: () => { const k = normKelas($("#kb", root).value); if (!k) return; if (!KELAS.includes(k)) KELAS.push(k); if (!BLD.kelas.includes(k)) BLD.kelas.push(k); drawBuilder(root); },
    addq: (el) => { BLD.soal.push(newQ(el.dataset.t)); drawBuilder(root); const cards = $$(".qb", root); cards[cards.length - 1]?.scrollIntoView({ behavior: "smooth" }); },
    delq: async (el) => { if (await confirmBox("Hapus soal ini?", { danger: true, ok: "Hapus" })) { BLD.soal.splice(+el.dataset.i, 1); drawBuilder(root); } },
    up: (el) => { const i = +el.dataset.i; if (i > 0) { [BLD.soal[i - 1], BLD.soal[i]] = [BLD.soal[i], BLD.soal[i - 1]]; drawBuilder(root); } },
    down: (el) => { const i = +el.dataset.i; if (i < BLD.soal.length - 1) { [BLD.soal[i + 1], BLD.soal[i]] = [BLD.soal[i], BLD.soal[i + 1]]; drawBuilder(root); } },
    img: async (el) => {
      const f = await pickImage(); if (!f) return;
      try { toast("Memproses gambar…"); setPath(BLD, el.dataset.path, await compressImage(f)); drawBuilder(root); toast("Gambar terpasang", "ok"); } catch (e) { toast(errMsg(e), "err"); }
    },
    imgx: (el) => { setPath(BLD, el.dataset.path, ""); drawBuilder(root); },
    impor: () => $("#imp", root).classList.toggle("hide"),
    imporok: () => { const it = parseSoalTeks($("#imt", root).value); if (!it.length) { toast('Tidak ada soal terbaca. Mulai tiap soal dengan "1." lalu opsi "A." sampai "D."', "err"); return; }
      if (BLD.soal.length === 1 && !BLD.soal[0].teks && !BLD.soal[0].gambar) BLD.soal = []; BLD.soal.push(...it); drawBuilder(root); toast(it.length + " soal ditambahkan", "ok"); },
    simpan: () => simpanBld(root),
    batal: async () => { if (await confirmBox("Batalkan? Perubahan yang belum disimpan akan hilang.", { ok: "Ya, batalkan" })) { BLD = null; drawBuilder(root); } },

    status: async (el) => {
      const u = byId(el.dataset.id), st = el.dataset.s;
      if (st === "tutup" && !(await confirmBox("Tutup ujian ini? Siswa yang masih mengerjakan akan otomatis dikumpulkan.", { danger: true, ok: "Tutup ujian" }))) return;
      try {
        await updateDoc(doc(db, "ujian", u.id), { status: st });
        if (st === "tutup" && u.jenis === "ujian") await paksaKumpulSemua(u.id);
        toast(st === "buka" ? "Ujian dibuka" : "Ujian ditutup", "ok"); await viewUjianGuru(root);
      } catch (e) { toast(errMsg(e), "err"); }
    },
    token: async (el) => { try { await tampilToken(byId(el.dataset.id)); } catch (e) { toast(errMsg(e), "err"); } },
    pratinjau: (el) => jalankanSimulasi(byId(el.dataset.id), "pratinjau"),
    edit: async (el) => {
      try {
        const u = byId(el.dataset.id);
        if (u.jenis === "ujian") {
          const p = await getDocs(query(collection(db, "peserta"), where("ujianId", "==", u.id), limit(1)));
          if (!p.empty) { toast("Ujian ini sudah dikerjakan siswa sehingga tidak bisa diedit. Gunakan Duplikat.", "err"); return; }
        }
        const [ss, ks] = await Promise.all([getDocs(collection(db, "ujian", u.id, "soal")), getDoc(doc(db, "kunci", u.id))]);
        const kunci = ks.exists() ? ks.data().k || {} : {};
        const soal = ss.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.no || 0) - (b.no || 0)).map((s) => {
          const q = newQ(s.tipe); q.id = s.id; q.wacana = s.wacana || ""; q.teks = s.teks || ""; q.gambar = s.gambar || ""; q.bobot = s.bobot || 1;
          ["a", "b", "c", "d"].forEach((k) => { if (s.opsi && s.opsi[k]) q.opsi[k] = { t: s.opsi[k].t || "", img: s.opsi[k].img || "" }; });
          q.kunci = (kunci[s.id] || {}).kunci || ""; q.pembahasan = (kunci[s.id] || {}).pembahasan || ""; return q;
        });
        BLD = { id: u.id, judul: u.judul, mapel: u.mapel || "", jenis: u.jenis, kelas: [...(u.kelas || [])], durasi: u.durasi, acak: !!u.acak, tampilNilai: !!u.tampilNilai, petunjuk: u.petunjuk || "", soal };
        drawBuilder(root); $("#bld", root).scrollIntoView({ behavior: "smooth" });
      } catch (e) { toast(errMsg(e), "err"); }
    },
    dup: async (el) => {
      try {
        const u = byId(el.dataset.id);
        const [ss, ks] = await Promise.all([getDocs(collection(db, "ujian", u.id, "soal")), getDoc(doc(db, "kunci", u.id))]);
        const nref = doc(collection(db, "ujian")), wb = writeBatch(db);
        wb.set(nref, { judul: u.judul + " (salinan)", mapel: u.mapel || "", jenis: u.jenis, kelas: u.kelas || [], durasi: u.durasi, acak: !!u.acak, tampilNilai: false, petunjuk: u.petunjuk || "", jumlahSoal: ss.size, status: "draft", guruId: S.uid, guruNama: S.me.nama, dibuat: serverTimestamp(), diubah: serverTimestamp() });
        ss.docs.forEach((d) => wb.set(doc(db, "ujian", nref.id, "soal", d.id), d.data()));
        wb.set(doc(db, "kunci", nref.id), ks.exists() ? ks.data() : { k: {} });
        if (u.jenis === "ujian") wb.set(doc(db, "token", nref.id), { token: randomToken() });
        await wb.commit(); toast("Disalin sebagai Draft", "ok"); await viewUjianGuru(root);
      } catch (e) { toast(errMsg(e), "err"); }
    },
    hapus: async (el) => {
      const u = byId(el.dataset.id);
      if (!(await confirmBox(`Hapus "${u.judul}" beserta soal dan seluruh hasil siswa? Tindakan ini tidak bisa dibatalkan.`, { danger: true, ok: "Hapus permanen" }))) return;
      try { await hapusUjian(u.id); toast("Ujian dihapus", "ok"); await viewUjianGuru(root); } catch (e) { toast(errMsg(e), "err"); }
    }
  });
}

async function hapusUjian(id) {
  const [ss, ps] = await Promise.all([getDocs(collection(db, "ujian", id, "soal")), getDocs(query(collection(db, "peserta"), where("ujianId", "==", id)))]);
  const refs = ps.docs.map((d) => d.ref);
  for (let i = 0; i < refs.length; i += 400) { const wb = writeBatch(db); refs.slice(i, i + 400).forEach((r) => wb.delete(r)); await wb.commit(); }
  const sr = ss.docs.map((d) => d.ref);
  for (let i = 0; i < sr.length; i += 400) { const wb = writeBatch(db); sr.slice(i, i + 400).forEach((r) => wb.delete(r)); await wb.commit(); }
  const wb = writeBatch(db);
  wb.delete(doc(db, "kunci", id)); wb.delete(doc(db, "token", id)); wb.delete(doc(db, "ujian", id));
  await wb.commit();
}

async function paksaKumpulSemua(id) {
  const ps = await getDocs(query(collection(db, "peserta"), where("ujianId", "==", id)));
  const todo = ps.docs.filter((d) => !d.data().selesai);
  for (let i = 0; i < todo.length; i += 400) { const wb = writeBatch(db); todo.slice(i, i + 400).forEach((d) => wb.update(d.ref, { selesai: serverTimestamp() })); await wb.commit(); }
}

export async function tampilToken(u) {
  const t = await getDoc(doc(db, "token", u.id));
  let token = t.exists() ? t.data().token : null;
  const m = modal({
    title: "Token ujian", wide: false,
    body: `<div class="center"><div class="mut">${esc(u.judul)}</div><div class="token-big gap" id="tkv">${esc(token || "—")}</div>
      <p class="small mut gap">Tulis di papan / bacakan kepada siswa saat ujian akan dimulai.</p></div>`,
    actions: [
      { label: "Ganti token", cls: "ghost", onClick: async () => { token = randomToken(); await setDoc(doc(db, "token", u.id), { token }); $("#tkv").textContent = token; toast("Token diganti. Siswa yang sudah mulai tidak terpengaruh.", "ok"); return false; } },
      { label: "Tampilkan layar penuh", cls: "gold", onClick: () => { m.close(); layarToken(u, token); } },
      { label: "Tutup", cls: "primary" }
    ]
  });
}
function layarToken(u, token) {
  const el = document.createElement("div");
  el.className = "overlay-full"; el.style.background = "linear-gradient(160deg,#0b1d52,#14327f)"; el.style.color = "#fff"; el.style.zIndex = 250;
  el.innerHTML = `<div class="box" style="max-width:none"><img src="${esc(SEKOLAH.logoKecil)}" width="110" style="border-radius:50%" alt=""><h2 style="margin-top:14px;font-size:clamp(22px,4vw,44px)">${esc(u.judul)}</h2><div class="mut" style="color:#ffe08a;font-size:clamp(16px,2.4vw,26px)">TOKEN UJIAN</div>
    <div style="font:800 clamp(56px,14vw,190px)/1.1 ui-monospace,Menlo,monospace;letter-spacing:.12em;background:#fff;color:#0b1d52;border-radius:24px;padding:.1em .3em;margin-top:18px;display:inline-block">${esc(token)}</div><p style="margin-top:22px;opacity:.8">Klik di mana saja untuk menutup</p></div>`;
  el.onclick = () => el.remove();
  document.body.append(el);
}

// ---------------------------------------------------------------- pantau & hasil
export async function viewMonitor(root, ujianId) {
  root.innerHTML = `<div class="empty">Memuat…</div>`;
  const us = await getDoc(doc(db, "ujian", ujianId));
  if (!us.exists()) { root.innerHTML = `<div class="card empty">Ujian tidak ditemukan. <a href="#/ujian">Kembali</a></div>`; return; }
  const u = { id: us.id, ...us.data() };
  const [ss, ks, siswa] = await Promise.all([getDocs(collection(db, "ujian", u.id, "soal")), getDoc(doc(db, "kunci", u.id)), siswaByKelas(u.kelas || [])]);
  const soal = ss.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.no || 0) - (b.no || 0));
  const kunci = ks.exists() ? ks.data().k || {} : {};
  const essay = soal.filter((s) => s.tipe === "essay");
  let P = {};
  const fin = new Set(), grd = new Set();

  root.innerHTML = `<div class="page-h between"><div><a href="#/ujian" class="small">← Semua ujian</a><h2>${esc(u.judul)}</h2><p>Kelas ${esc((u.kelas || []).join(", "))} · ${u.durasi} menit · ${soal.length} soal · <span id="stt"></span></p></div>
    <div class="row" id="mact"></div></div><div class="grid g4" id="msum"></div><div class="card gap"><div class="table-wrap"><table><thead><tr><th>#</th><th>Nama</th><th>NISN</th><th>Kelas</th><th>Status</th><th>Terjawab</th><th>Aktif</th><th>Pindah tab</th><th class="num">Nilai</th><th></th></tr></thead><tbody id="mb"></tbody></table></div></div>`;

  const nTerjawab = (p) => soal.filter((s) => terisi((p.jawaban || {})[s.id])).length;
  function render() {
    $("#stt", root).innerHTML = `<span class="badge ${ST[u.status][1]}">${ST[u.status][0]}</span> · nilai ${u.tampilNilai ? "diumumkan" : "belum diumumkan"}`;
    $("#mact", root).innerHTML = `${u.status === "buka" ? `<button class="btn danger" data-act="tutup">Tutup ujian</button>` : `<button class="btn ok" data-act="buka">Buka ujian</button>`}
      <button class="btn gold" data-act="token">${icon("key", 16)} Token</button><button class="btn ${u.tampilNilai ? "" : "primary"}" data-act="umum">${u.tampilNilai ? "Sembunyikan nilai" : "Umumkan nilai"}</button>
      <button class="btn" data-act="hitung">${icon("refresh", 16)} Hitung ulang</button><button class="btn" data-act="csv">${icon("download", 16)} Unduh CSV</button>`;
    const rows = siswa.map((s) => ({ s, p: P[s.id] }));
    const mulai = rows.filter((r) => r.p), selesai = rows.filter((r) => r.p && r.p.selesai), kerja = mulai.length - selesai.length;
    const nl = selesai.filter((r) => r.p.nilai != null);
    const avg = nl.length ? (nl.reduce((a, r) => a + r.p.nilai, 0) / nl.length).toFixed(1) : "–";
    const t = (n, l, c) => `<div class="card stat"><div class="ico" ${c || ""}><b style="font-size:18px">${n}</b></div><div><span>${l}</span></div></div>`;
    $("#msum", root).innerHTML = t(rows.length - mulai.length, "Belum mulai") + t(kerja, "Sedang mengerjakan", 'style="background:var(--warn-50);color:var(--warn)"') + t(selesai.length, "Sudah selesai", 'style="background:var(--ok-50);color:var(--ok)"') + t(avg, "Rata-rata nilai", 'style="background:var(--gold-2);color:#5a4000"');
    const now = Date.now();
    $("#mb", root).innerHTML = rows.map(({ s, p }, i) => {
      const status = !p ? '<span class="badge">Belum mulai</span>' : p.selesai ? '<span class="badge ok">Selesai</span>' : '<span class="badge warn">Mengerjakan</span>';
      return `<tr><td>${i + 1}</td><td><b>${esc(s.nama)}</b></td><td>${esc(s.nisn || "")}</td><td>${esc(s.kelas || "")}</td><td>${status}</td>
        <td>${p ? `${nTerjawab(p)}/${soal.length}` : ""}</td><td class="small mut">${p && !p.selesai ? esc(relTime(tsMs(p.terakhir), now)) : p && p.selesai ? esc(fmtTime(p.selesai)) : ""}</td>
        <td>${p ? (p.pindah ? `<span class="badge bad">${p.pindah}x</span>` : "0") : ""}</td>
        <td class="num">${p && p.selesai ? (p.nilai != null ? `<b>${p.nilai}</b>${p.perlu ? ` <span class="badge warn" title="Esai belum dinilai">${p.perlu} esai</span>` : ""}` : '<span class="mut small">menghitung…</span>') : ""}</td>
        <td class="num">${p && p.selesai && essay.length ? `<button class="btn sm ${p.perlu ? "primary" : "ghost"}" data-act="esai" data-uid="${s.id}">Nilai esai</button> ` : ""}
        ${p && !p.selesai ? `<button class="btn sm ghost" data-act="paksa" data-uid="${s.id}">Kumpulkan</button> ` : ""}${p ? `<button class="btn sm ghost" data-act="reset" data-uid="${s.id}">Reset</button>` : ""}</td></tr>`;
    }).join("") || `<tr><td colspan="10" class="empty">Belum ada siswa di kelas ini. Tambahkan di menu Data Siswa.</td></tr>`;
  }

  async function tulisNilai(p, force) {
    const r = hitungSkor(soal, kunci, p.jawaban || {}, p.skorEsai || {});
    if (!force && p.nilai === r.nilai && p.benar === r.benar && p.perlu === r.perlu) return false;
    await updateDoc(doc(db, "peserta", u.id + "_" + p.uid), { nilai: r.nilai, benar: r.benar, perlu: r.perlu });
    return true;
  }
  function auto() {
    for (const p of Object.values(P)) {
      const mulai = tsMs(p.mulai);
      if (!p.selesai && mulai && Date.now() > mulai + p.durasi * 60000 + 120000 && !fin.has(p.uid)) {
        fin.add(p.uid);
        updateDoc(doc(db, "peserta", u.id + "_" + p.uid), { selesai: serverTimestamp() }).catch(() => fin.delete(p.uid));
      } else if (p.selesai && p.nilai == null && !grd.has(p.uid)) {
        grd.add(p.uid);
        tulisNilai(p, true).catch((e) => { grd.delete(p.uid); console.warn(e); });
      }
    }
  }

  const unsub = onSnapshot(query(collection(db, "peserta"), where("ujianId", "==", u.id)), (snap) => {
    const n = {}; snap.docs.forEach((d) => { n[d.data().uid] = d.data(); });
    for (const k of [...grd]) if (!n[k] || n[k].nilai != null) grd.delete(k);
    for (const k of [...fin]) if (!n[k] || n[k].selesai) fin.delete(k);
    P = n; render(); auto();
  }, (e) => toast(errMsg(e), "err"));
  const iv = setInterval(() => { render(); auto(); }, 5000);
  unsubLater(unsub); unsubLater(() => clearInterval(iv));

  bindClicks(root, {
    tutup: async () => { if (!(await confirmBox("Tutup ujian? Siswa yang masih mengerjakan akan otomatis dikumpulkan.", { danger: true, ok: "Tutup ujian" }))) return;
      try { await updateDoc(doc(db, "ujian", u.id), { status: "tutup" }); u.status = "tutup"; await paksaKumpulSemua(u.id); render(); toast("Ujian ditutup", "ok"); } catch (e) { toast(errMsg(e), "err"); } },
    buka: async () => { try { await updateDoc(doc(db, "ujian", u.id), { status: "buka" }); u.status = "buka"; render(); toast("Ujian dibuka", "ok"); } catch (e) { toast(errMsg(e), "err"); } },
    token: () => tampilToken(u).catch((e) => toast(errMsg(e), "err")),
    umum: async () => { try { u.tampilNilai = !u.tampilNilai; await updateDoc(doc(db, "ujian", u.id), { tampilNilai: u.tampilNilai }); render(); toast(u.tampilNilai ? "Nilai diumumkan ke siswa" : "Nilai disembunyikan", "ok"); } catch (e) { u.tampilNilai = !u.tampilNilai; toast(errMsg(e), "err"); } },
    hitung: async () => { let n = 0; for (const p of Object.values(P)) if (p.selesai) { try { if (await tulisNilai(p, false)) n++; } catch (e) { toast(errMsg(e), "err"); } } toast(`${n} nilai diperbarui`, "ok"); },
    csv: () => {
      const rows = [["No", "NISN", "Nama", "Kelas", "Status", "Terjawab", "Benar (PG/isian)", "Nilai", "Esai belum dinilai", "Pindah tab", "Mulai", "Selesai"]];
      siswa.forEach((s, i) => { const p = P[s.id]; rows.push([i + 1, s.nisn || "", s.nama, s.kelas || "", !p ? "Belum mulai" : p.selesai ? "Selesai" : "Mengerjakan", p ? nTerjawab(p) : "", p && p.selesai ? p.benar ?? "" : "", p && p.selesai ? p.nilai ?? "" : "", p && p.selesai ? p.perlu ?? "" : "", p ? p.pindah || 0 : "", p ? fmtDT(p.mulai) : "", p && p.selesai ? fmtDT(p.selesai) : ""]); });
      download(`nilai-${u.judul.replace(/\W+/g, "_")}.csv`, toCSV(rows));
    },
    esai: (el) => nilaiEsai(u, soal, kunci, P[el.dataset.uid], siswa.find((x) => x.id === el.dataset.uid), tulisNilai),
    paksa: async (el) => { if (await confirmBox("Kumpulkan paksa jawaban siswa ini sekarang?", { ok: "Kumpulkan" })) updateDoc(doc(db, "peserta", u.id + "_" + el.dataset.uid), { selesai: serverTimestamp() }).catch((e) => toast(errMsg(e), "err")); },
    reset: async (el) => { const s = siswa.find((x) => x.id === el.dataset.uid); if (await confirmBox(`Reset ujian ${s ? s.nama : "siswa ini"}? Jawaban dihapus dan siswa bisa mengulang dari awal dengan token.`, { danger: true, ok: "Reset" })) deleteDoc(doc(db, "peserta", u.id + "_" + el.dataset.uid)).then(() => toast("Direset", "ok")).catch((e) => toast(errMsg(e), "err")); }
  });
}

function nilaiEsai(u, soal, kunci, p, siswa, tulisNilai) {
  const es = soal.filter((s) => s.tipe === "essay");
  modal({
    title: `Nilai esai: ${siswa ? siswa.nama : ""}`, wide: true,
    body: es.map((s, i) => `<div class="review-item" style="${i === 0 ? "border:0;padding-top:0" : ""}"><b>${soal.indexOf(s) + 1}. ${esc(s.teks)}</b>
      ${s.gambar ? `<img class="qimg" src="${esc(s.gambar)}" alt="">` : ""}
      ${(kunci[s.id] || {}).kunci ? `<div class="pemb"><b>Pedoman:</b> ${esc(kunci[s.id].kunci)}</div>` : ""}
      <div class="wacana" style="border-left-color:var(--blue)">${terisi((p.jawaban || {})[s.id]) ? esc(p.jawaban[s.id]) : "<i class='mut'>(tidak dijawab)</i>"}</div>
      <div class="row"><span>Skor (0–${s.bobot}):</span><input type="number" step="0.5" min="0" max="${s.bobot}" data-sk="${s.id}" value="${typeof (p.skorEsai || {})[s.id] === "number" ? p.skorEsai[s.id] : ""}" style="width:100px"></div></div>`).join(""),
    actions: [{ label: "Batal", cls: "ghost" }, {
      label: "Simpan nilai", cls: "primary", onClick: async (m) => {
        const upd = {};
        for (const inp of $$("[data-sk]", m.body)) {
          if (inp.value === "") continue;
          const v = Number(inp.value), s = es.find((x) => x.id === inp.dataset.sk);
          if (!(v >= 0 && v <= s.bobot)) { toast(`Skor harus 0–${s.bobot}`, "err"); return false; }
          upd["skorEsai." + s.id] = v;
        }
        if (!Object.keys(upd).length) return;
        await updateDoc(doc(db, "peserta", u.id + "_" + p.uid), upd);
        const skor = { ...(p.skorEsai || {}) }; for (const k in upd) skor[k.slice(9)] = upd[k];
        await tulisNilai({ ...p, skorEsai: skor }, true);
        toast("Nilai esai tersimpan", "ok");
      }
    }]
  });
}

// ---------------------------------------------------------------- absensi (guru)
export async function viewAbsenGuru(root) {
  root.innerHTML = `<div class="page-h"><h2>Absensi</h2><p>Buka sesi, bagikan kode 4 angka di kelas, siswa mengisi dari perangkat masing-masing.</p></div>
    <div class="card"><h3>Buka sesi absensi</h3><div class="grid g2"><div><label class="f">Kelas</label><select id="ak"><option value="">Pilih kelas…</option></select></div>
    <div><label class="f">Judul sesi</label><input id="aj" placeholder="mis. Matematika jam ke-1"></div></div><button class="btn primary gap-s" data-act="buka">Buka &amp; buat kode</button></div><div id="as" class="gap"><div class="empty">Memuat…</div></div>`;
  const kl = await daftarKelas().catch(() => []);
  $("#ak", root).innerHTML += kl.map((k) => `<option>${esc(k)}</option>`).join("");
  async function muat() {
    const q = isAdmin() ? collection(db, "absensi_sesi") : query(collection(db, "absensi_sesi"), where("guruId", "==", S.uid));
    const s = await getDocs(q);
    const list = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (tsMs(b.dibuat) || 0) - (tsMs(a.dibuat) || 0)).slice(0, 30);
    const kode = await Promise.all(list.map((x) => (x.buka ? getDoc(doc(db, "absensi_kode", x.id)).then((k) => (k.exists() ? k.data().kode : "")).catch(() => "") : "")));
    root._sesi = list;
    $("#as", root).innerHTML = list.length ? list.map((x, i) => `<div class="card"><div class="between"><div><h4>${esc(x.judul)} <span class="badge">${esc(x.kelas)}</span></h4><div class="small mut">${esc(x.tanggal || "")}${isAdmin() && x.guruNama ? " · " + esc(x.guruNama) : ""}</div></div>
      <div>${x.buka ? `<div class="kode4">${esc(kode[i])}</div>` : '<span class="badge">Ditutup</span>'}</div></div>
      <div class="row gap-s"><button class="btn sm primary" data-act="rekap" data-id="${x.id}">Rekap &amp; ubah status</button>${x.buka ? `<button class="btn sm ghost" data-act="tutup" data-id="${x.id}">Tutup sesi</button>` : ""}</div></div>`).join("") : `<div class="card empty">Belum ada sesi absensi.</div>`;
  }
  bindClicks(root, {
    buka: async () => {
      const kelas = $("#ak", root).value, judul = $("#aj", root).value.trim() || "Absensi";
      if (!kelas) { toast("Pilih kelas dulu", "err"); return; }
      try {
        const ref = doc(collection(db, "absensi_sesi")), wb = writeBatch(db);
        wb.set(ref, { kelas, judul, tanggal: hariIni(), buka: true, guruId: S.uid, guruNama: S.me.nama, dibuat: serverTimestamp() });
        wb.set(doc(db, "absensi_kode", ref.id), { kode: randomKode4() });
        await wb.commit(); toast("Sesi dibuka. Kode tampil di bawah.", "ok"); await muat();
      } catch (e) { toast(errMsg(e), "err"); }
    },
    tutup: async (el) => { try { await updateDoc(doc(db, "absensi_sesi", el.dataset.id), { buka: false }); await muat(); } catch (e) { toast(errMsg(e), "err"); } },
    rekap: (el) => rekapAbsen(root._sesi.find((x) => x.id === el.dataset.id)).catch((e) => toast(errMsg(e), "err"))
  });
  await muat();
}

async function rekapAbsen(x) {
  const [siswa, hs] = await Promise.all([siswaByKelas([x.kelas]), getDocs(collection(db, "absensi_sesi", x.id, "hadir"))]);
  const H = {}; hs.docs.forEach((d) => (H[d.id] = d.data()));
  const m = modal({
    title: `${x.judul} · ${x.kelas}`, wide: true,
    body: `<div class="row gap-s"><button class="btn sm" id="acsv">${icon("download", 14)} Unduh CSV</button><span class="small mut" id="acount"></span></div>
      <div class="table-wrap gap-s"><table><thead><tr><th>#</th><th>Nama</th><th>NISN</th><th>Status</th><th>Jam</th></tr></thead><tbody>
      ${siswa.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.nama)}</td><td>${esc(s.nisn || "")}</td><td><select data-uid="${s.id}" style="padding:5px;width:auto">${["hadir", "izin", "sakit", "alpa"].map((st) => `<option ${((H[s.id] || {}).status || "alpa") === st ? "selected" : ""}>${st}</option>`).join("")}</select></td><td class="small mut" data-jam="${s.id}">${H[s.id] ? esc(fmtTime(H[s.id].waktu)) : ""}</td></tr>`).join("") || `<tr><td colspan="5" class="empty">Belum ada siswa di kelas ini</td></tr>`}</tbody></table></div>`,
    actions: [{ label: "Selesai", cls: "primary" }]
  });
  const hit = () => { $("#acount", m.body).textContent = `Hadir ${Object.values(H).filter((h) => h.status === "hadir").length} dari ${siswa.length} siswa`; };
  hit();
  m.body.addEventListener("change", async (ev) => {
    const sel = ev.target.closest("select[data-uid]"); if (!sel) return;
    const s = siswa.find((z) => z.id === sel.dataset.uid), ref = doc(db, "absensi_sesi", x.id, "hadir", s.id);
    try {
      if (sel.value === "alpa") { await deleteDoc(ref); delete H[s.id]; }
      else { const d = { uid: s.id, nama: s.nama, nisn: s.nisn || "", kelas: s.kelas, status: sel.value, kode: "", waktu: serverTimestamp() }; await setDoc(ref, d); H[s.id] = { ...d, waktu: Date.now() }; }
      hit(); toast("Tersimpan", "ok");
    } catch (e) { toast(errMsg(e), "err"); }
  });
  $("#acsv", m.body).onclick = () => download(`absensi-${x.kelas.replace(/\W+/g, "_")}-${x.tanggal}.csv`, toCSV([["No", "NISN", "Nama", "Kelas", "Status", "Jam"], ...siswa.map((s, i) => [i + 1, s.nisn || "", s.nama, s.kelas, (H[s.id] || {}).status || "alpa", H[s.id] ? fmtTime(H[s.id].waktu) : ""])]));
}
