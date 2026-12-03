// Tampilan siswa: beranda, ujian, simulasi, absensi, riwayat.
import {
  db, doc, collection, getDoc, getDocs, getDocFromServer, setDoc, updateDoc, query, where, serverTimestamp, increment
} from "./firebase.js";
import { SEKOLAH } from "./config.js";
import {
  $, $$, esc, icon, toast, modal, S, bindClicks, fmtDT, fmtDate, tsMs, withTimeout, errMsg, cached, bust
} from "./util.js";
import { runExam } from "./exam.js";
import { DEMO } from "./demo.js";

const PETUNJUK = [
  "Pastikan baterai perangkat cukup dan sinyal/WiFi stabil.",
  "Waktu langsung berjalan setelah kamu menekan Mulai dan tidak bisa dihentikan.",
  "Jawaban tersimpan otomatis. Bila koneksi putus, jawaban aman di perangkat dan dikirim saat tersambung lagi.",
  "Jangan berpindah ke aplikasi atau tab lain. Setiap perpindahan tercatat dan dilihat guru.",
  "Gunakan tombol Ragu-ragu untuk menandai soal yang ingin diperiksa lagi sebelum dikumpulkan."
];

const MAPEL = (u) => (u.mapel ? `<span class="badge blue">${esc(u.mapel)}</span>` : "");

async function ujianTerbuka() {
  return cached("ujianBuka", 20000, async () => {
    const s = await getDocs(query(collection(db, "ujian"), where("status", "==", "buka")));
    return s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((u) => (u.kelas || []).includes(S.me.kelas));
  });
}

// ---------------------------------------------------------------- beranda
export async function viewBeranda(root) {
  root.innerHTML = `<div class="hero-card"><img src="${esc(SEKOLAH.logoKecil)}" alt="">
    <div><h2>Halo, ${esc(S.me.nama.split(" ")[0])}!</h2><p>${esc(S.me.nama)} · NISN ${esc(S.me.nisn || "-")} · Kelas ${esc(S.me.kelas || "-")}</p></div></div>
    <div id="bx" class="gap"><div class="empty">Memuat…</div></div>`;
  const [uj, ab] = await Promise.all([
    ujianTerbuka(),
    getDocs(query(collection(db, "absensi_sesi"), where("kelas", "==", S.me.kelas), where("buka", "==", true)))
  ]);
  const resmi = uj.filter((u) => u.jenis === "ujian"), sim = uj.filter((u) => u.jenis === "simulasi");
  $("#bx", root).innerHTML = `
    <div class="grid g3">
      <a class="card stat" href="#/ujian" style="text-decoration:none;color:inherit"><div class="ico">${icon("file", 22)}</div><div><b>${resmi.length}</b><span>Ujian dibuka</span></div></a>
      <a class="card stat" href="#/simulasi" style="text-decoration:none;color:inherit"><div class="ico" style="background:var(--warn-50);color:var(--warn)">${icon("play", 22)}</div><div><b>${sim.length + 1}</b><span>Simulasi tersedia</span></div></a>
      <a class="card stat" href="#/absen" style="text-decoration:none;color:inherit"><div class="ico" style="background:var(--ok-50);color:var(--ok)">${icon("check", 22)}</div><div><b>${ab.size}</b><span>Absensi dibuka</span></div></a>
    </div>
    ${ab.size ? `<div class="notice info gap">Ada sesi absensi yang sedang dibuka. <a href="#/absen"><b>Isi absensi sekarang →</b></a></div>` : ""}
    ${resmi.length ? `<div class="notice gap"><b>${resmi.length} ujian sedang dibuka.</b> Siapkan token dari pengawas lalu buka menu <a href="#/ujian"><b>Ujian</b></a>.</div>` : `<div class="card gap center mut">Belum ada ujian yang dibuka untuk kelasmu. Latihan dulu lewat menu <a href="#/simulasi">Simulasi</a>.</div>`}`;
}

// ---------------------------------------------------------------- ujian resmi
export async function viewUjian(root) {
  root.innerHTML = `<div class="page-h between"><div><h2>Ujian</h2><p>Ujian yang dibuka untuk kelas ${esc(S.me.kelas)}.</p></div><button class="btn" data-act="muat">${icon("refresh", 16)} Muat ulang</button></div><div id="ul"><div class="empty">Memuat…</div></div>`;
  const muat = async () => {
    bust("ujianBuka");
    const uj = (await ujianTerbuka()).filter((u) => u.jenis === "ujian");
    const st = await Promise.all(uj.map((u) => getDoc(doc(db, "peserta", u.id + "_" + S.uid)).then((s) => (s.exists() ? s.data() : null)).catch(() => null)));
    const box = $("#ul", root);
    if (!uj.length) { box.innerHTML = `<div class="card empty">Belum ada ujian yang dibuka untuk kelasmu.</div>`; return; }
    box.innerHTML = uj.map((u, i) => {
      const p = st[i];
      const status = p ? (p.selesai ? '<span class="badge ok">Sudah dikumpulkan</span>' : '<span class="badge warn">Sedang dikerjakan</span>') : '<span class="badge">Belum dimulai</span>';
      return `<div class="card ujian-card"><div><h4>${esc(u.judul)}</h4><div class="meta">${MAPEL(u)}<span class="badge">${icon("clock", 13)} ${u.durasi} menit</span><span class="badge">${u.jumlahSoal || "?"} soal</span>${status}</div>
        ${u.guruNama ? `<div class="small mut gap-s">Guru: ${esc(u.guruNama)}</div>` : ""}</div>
        ${p && p.selesai ? "" : `<button class="btn primary lg" data-act="mulai" data-id="${u.id}">${p ? "Lanjutkan" : "Mulai ujian"}</button>`}</div>`;
    }).join("");
    root._list = uj;
  };
  bindClicks(root, {
    muat: () => muat().catch((e) => toast(errMsg(e), "err")),
    mulai: (el) => { const u = (root._list || []).find((x) => x.id === el.dataset.id); if (u) mulaiUjian(u); }
  });
  await muat();
}

function mintaToken(u) {
  return new Promise((resolve) => {
    let done = false;
    const fin = (v) => { if (!done) { done = true; resolve(v); } };
    modal({
      title: "Konfirmasi peserta",
      body: `<div class="card" style="box-shadow:none;background:#f4f7fd"><table style="border:0"><tr><td class="mut" style="border:0">Nama</td><td style="border:0"><b>${esc(S.me.nama)}</b></td></tr>
        <tr><td class="mut" style="border:0">NISN</td><td style="border:0">${esc(S.me.nisn || "-")}</td></tr><tr><td class="mut" style="border:0">Kelas</td><td style="border:0">${esc(S.me.kelas)}</td></tr>
        <tr><td class="mut" style="border:0">Ujian</td><td style="border:0"><b>${esc(u.judul)}</b> · ${u.durasi} menit</td></tr></table></div>
        <h4 class="gap" style="margin-bottom:6px">Petunjuk</h4><ol class="small" style="padding-left:20px;margin:0">${(u.petunjuk ? u.petunjuk.split("\n").filter(Boolean) : PETUNJUK).map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
        <label class="f">Token ujian (dari pengawas)</label><input id="tk" autocapitalize="characters" autocomplete="off" spellcheck="false" style="font:800 22px ui-monospace,monospace;letter-spacing:5px;text-transform:uppercase;text-align:center" maxlength="12">
        <label class="check gap-s"><input type="checkbox" id="okd"> Data di atas sudah benar</label>`,
      actions: [
        { label: "Batal", cls: "ghost", onClick: () => { fin(null); } },
        { label: "Mulai ujian", cls: "primary", onClick: () => {
            const t = $("#tk").value.trim().toUpperCase();
            if (!$("#okd").checked) { toast("Centang bahwa data sudah benar", "err"); return false; }
            if (t.length < 4) { toast("Masukkan token dari pengawas", "err"); return false; }
            fin(t);
          } }
      ],
      onClose: () => fin(null)
    });
  });
}

async function mulaiUjian(u) {
  const pref = doc(db, "peserta", u.id + "_" + S.uid);
  try {
    const snap = await getDoc(pref);
    const ada = snap.exists() ? snap.data() : null;
    if (ada && ada.selesai) { toast("Kamu sudah mengumpulkan ujian ini."); return; }
    if (!ada) {
      const token = await mintaToken(u);
      if (!token) return;
      try {
        await withTimeout(setDoc(pref, {
          ujianId: u.id, uid: S.uid, nama: S.me.nama, nisn: S.me.nisn || "", kelas: S.me.kelas, judul: u.judul, mapel: u.mapel || "",
          durasi: u.durasi, token, mulai: serverTimestamp(), terakhir: serverTimestamp(), selesai: null,
          jawaban: {}, ragu: {}, pindah: 0, nilai: null, benar: null, perlu: 0
        }), 20000);
      } catch (e) {
        if (String(e.code).includes("permission-denied")) { toast("Token salah, atau ujian sudah ditutup. Periksa lagi token dari pengawas.", "err"); return; }
        throw e;
      }
    } else {
      try { await withTimeout(updateDoc(pref, { terakhir: serverTimestamp() }), 20000); }
      catch (e) {
        if (String(e.code).includes("permission-denied")) { toast("Waktu ujian sudah habis. Hubungi pengawas.", "err"); return; }
        throw e;
      }
    }
    // sinkron waktu dengan server (jam HP siswa bisa meleset)
    const d = (await withTimeout(getDocFromServer(pref), 20000)).data();
    const elapsed = Math.max(0, tsMs(d.terakhir) - tsMs(d.mulai));
    const sisa = d.durasi * 60000 - elapsed;
    if (sisa <= 0) { toast("Waktu ujian sudah habis.", "err"); return; }
    const endAt = Date.now() + sisa;
    const ss = await getDocs(collection(db, "ujian", u.id, "soal"));
    const soal = ss.docs.map((x) => ({ id: x.id, ...x.data() }));
    if (!soal.length) { toast("Soal belum tersedia. Hubungi guru.", "err"); return; }
    const bersih = (r) => Object.fromEntries(Object.entries(r || {}).filter(([, v]) => v));
    await runExam({
      mode: "resmi", judul: u.judul, mapel: u.mapel, peserta: { nama: S.me.nama, nisn: S.me.nisn, kelas: S.me.kelas },
      soal, kunci: null, acak: !!u.acak, seed: u.id + "_" + S.uid, jawaban: d.jawaban || {}, ragu: d.ragu || {}, endAt,
      localKey: u.id + "_" + S.uid + "_" + tsMs(d.mulai),
      onSave: (j, r) => updateDoc(pref, { jawaban: j, ragu: bersih(r), terakhir: serverTimestamp() }),
      onFinish: (j, r) => updateDoc(pref, { jawaban: j, ragu: bersih(r), selesai: serverTimestamp(), terakhir: serverTimestamp() }),
      onViolation: () => { updateDoc(pref, { pindah: increment(1), terakhir: serverTimestamp() }).catch(() => {}); }
    });
    bust("ujianBuka");
    location.hash = "#/beranda";
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } catch (e) {
    toast(errMsg(e), "err");
  }
}

// ---------------------------------------------------------------- simulasi
export async function viewSimulasi(root) {
  root.innerHTML = `<div class="page-h"><h2>Simulasi Ujian</h2><p>Latihan bebas: nilai langsung keluar dan ada pembahasan. Tidak memengaruhi nilai rapor.</p></div><div id="sl"><div class="empty">Memuat…</div></div>`;
  const sim = (await ujianTerbuka()).filter((u) => u.jenis === "simulasi");
  $("#sl", root).innerHTML = [
    `<div class="card ujian-card"><div><h4>${esc(DEMO.judul)}</h4><div class="meta"><span class="badge gold">Contoh bawaan</span><span class="badge">${icon("clock", 13)} ${DEMO.durasi} menit</span><span class="badge">${DEMO.soal.length} soal</span></div></div><button class="btn gold lg" data-act="demo">${icon("play", 16)} Coba simulasi</button></div>`,
    ...sim.map((u) => `<div class="card ujian-card"><div><h4>${esc(u.judul)}</h4><div class="meta">${MAPEL(u)}<span class="badge">${icon("clock", 13)} ${u.durasi} menit</span><span class="badge">${u.jumlahSoal || "?"} soal</span></div></div><button class="btn primary lg" data-act="sim" data-id="${u.id}">${icon("play", 16)} Mulai simulasi</button></div>`)
  ].join("");
  bindClicks(root, {
    demo: () => mulaiDemo(S.me ? { nama: S.me.nama, nisn: S.me.nisn, kelas: S.me.kelas } : null),
    sim: (el) => { const u = sim.find((x) => x.id === el.dataset.id); if (u) jalankanSimulasi(u, "simulasi"); }
  });
}

export async function jalankanSimulasi(u, mode = "simulasi") {
  try {
    const [ss, ks] = await Promise.all([getDocs(collection(db, "ujian", u.id, "soal")), getDoc(doc(db, "kunci", u.id))]);
    const soal = ss.docs.map((x) => ({ id: x.id, ...x.data() }));
    if (!soal.length) { toast("Soal belum tersedia.", "err"); return; }
    const kunci = ks.exists() ? ks.data().k || {} : {};
    for (;;) {
      const r = await runExam({
        mode, judul: u.judul, mapel: u.mapel, peserta: S.me ? { nama: S.me.nama, nisn: S.me.nisn, kelas: S.me.kelas } : null,
        soal, kunci, acak: !!u.acak, seed: u.id + Date.now(), endAt: Date.now() + u.durasi * 60000
      });
      if (r !== "ulang") break;
    }
  } catch (e) { toast(errMsg(e), "err"); }
}

export async function mulaiDemo(peserta) {
  const ok = await new Promise((resolve) => {
    let done = false; const fin = (v) => { if (!done) { done = true; resolve(v); } };
    modal({
      title: DEMO.judul,
      body: `<p class="mut" style="margin-top:0">${esc(DEMO.petunjuk)}</p><ol class="small" style="padding-left:20px">${PETUNJUK.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
        <div class="notice info">Berisi ${DEMO.soal.length} soal: pilihan ganda (teks &amp; gambar), isian singkat, dan uraian. Waktu ${DEMO.durasi} menit.</div>`,
      actions: [{ label: "Batal", cls: "ghost", onClick: () => { fin(false); } }, { label: "Mulai simulasi", cls: "primary", onClick: () => { fin(true); } }],
      onClose: () => fin(false)
    });
  });
  if (!ok) return;
  for (;;) {
    const r = await runExam({ mode: "demo", judul: DEMO.judul, mapel: DEMO.mapel, peserta: peserta || null, soal: DEMO.soal, kunci: DEMO.kunci, acak: false, seed: "demo" + Date.now(), endAt: Date.now() + DEMO.durasi * 60000 });
    if (r !== "ulang") break;
  }
}

// ---------------------------------------------------------------- absensi
export async function viewAbsen(root) {
  root.innerHTML = `<div class="page-h"><h2>Absensi</h2><p>Masukkan kode 4 angka dari guru untuk menandai hadir.</p></div><div id="ab"><div class="empty">Memuat…</div></div>`;
  const muat = async () => {
    const s = await getDocs(query(collection(db, "absensi_sesi"), where("kelas", "==", S.me.kelas)));
    const sesi = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (tsMs(b.dibuat) || 0) - (tsMs(a.dibuat) || 0)).slice(0, 15);
    const hadir = await Promise.all(sesi.map((x) => getDoc(doc(db, "absensi_sesi", x.id, "hadir", S.uid)).then((h) => (h.exists() ? h.data() : null)).catch(() => null)));
    const aktif = sesi.map((x, i) => ({ ...x, h: hadir[i] })).filter((x) => x.buka && !x.h);
    $("#ab", root).innerHTML = (aktif.length ? aktif.map((x) => `<div class="card"><div class="between"><div><h4>${esc(x.judul)}</h4><div class="small mut">${esc(x.tanggal || fmtDate(x.dibuat))}</div></div>
        <div class="row"><input id="k${x.id}" inputmode="numeric" maxlength="4" placeholder="Kode" style="width:120px;text-align:center;font:800 20px ui-monospace,monospace;letter-spacing:4px"><button class="btn primary" data-act="hadir" data-id="${x.id}">Hadir</button></div></div></div>`).join("")
      : `<div class="card empty">Tidak ada sesi absensi yang perlu diisi saat ini.</div>`)
      + `<div class="card gap"><h3>Riwayat absensi</h3><div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Sesi</th><th>Status</th></tr></thead><tbody>
      ${sesi.map((x, i) => { const h = hadir[i]; const st = h ? h.status : x.buka ? "belum" : "alpa"; const cls = { hadir: "ok", izin: "warn", sakit: "warn", alpa: "bad", belum: "" }[st];
        return `<tr><td>${esc(x.tanggal || fmtDate(x.dibuat))}</td><td>${esc(x.judul)}</td><td><span class="badge ${cls}">${st}</span></td></tr>`; }).join("") || `<tr><td colspan="3" class="empty">Belum ada data</td></tr>`}</tbody></table></div></div>`;
  };
  bindClicks(root, {
    hadir: async (el) => {
      const id = el.dataset.id, kode = $("#k" + id).value.trim();
      if (!/^\d{4}$/.test(kode)) { toast("Masukkan kode 4 angka", "err"); return; }
      el.disabled = true;
      try {
        await withTimeout(setDoc(doc(db, "absensi_sesi", id, "hadir", S.uid), { uid: S.uid, nama: S.me.nama, nisn: S.me.nisn || "", kelas: S.me.kelas, status: "hadir", kode, waktu: serverTimestamp() }), 20000);
        toast("Absensi tercatat ✓", "ok"); await muat();
      } catch (e) {
        el.disabled = false;
        toast(String(e.code).includes("permission-denied") ? "Kode salah, atau sesi sudah ditutup." : errMsg(e), "err");
      }
    }
  });
  await muat();
}

// ---------------------------------------------------------------- riwayat
export async function viewRiwayat(root) {
  root.innerHTML = `<div class="page-h"><h2>Riwayat Ujian</h2><p>Nilai tampil setelah diumumkan oleh guru.</p></div><div id="rw"><div class="empty">Memuat…</div></div>`;
  const s = await getDocs(query(collection(db, "peserta"), where("uid", "==", S.uid)));
  const ps = s.docs.map((d) => d.data()).sort((a, b) => (tsMs(b.mulai) || 0) - (tsMs(a.mulai) || 0));
  const uj = await Promise.all(ps.map((p) => getDoc(doc(db, "ujian", p.ujianId)).then((x) => (x.exists() ? x.data() : null)).catch(() => null)));
  $("#rw", root).innerHTML = ps.length ? `<div class="table-wrap"><table><thead><tr><th>Ujian</th><th>Tanggal</th><th>Status</th><th class="num">Nilai</th></tr></thead><tbody>
    ${ps.map((p, i) => { const umum = uj[i] && uj[i].tampilNilai && p.selesai && p.nilai != null;
      return `<tr><td><b>${esc(p.judul)}</b><div class="small mut">${esc(p.mapel || "")}</div></td><td>${esc(fmtDT(p.mulai))}</td>
      <td>${p.selesai ? '<span class="badge ok">Dikumpulkan</span>' : '<span class="badge warn">Belum dikumpulkan</span>'}</td>
      <td class="num">${umum ? `<b style="font-size:18px">${p.nilai}</b>${p.perlu ? '<div class="small mut">sementara</div>' : ""}` : '<span class="mut small">belum diumumkan</span>'}</td></tr>`; }).join("")}</tbody></table></div>`
    : `<div class="card empty">Belum ada riwayat ujian.</div>`;
}
