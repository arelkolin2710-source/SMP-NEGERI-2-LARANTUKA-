// Mesin ujian bergaya ANBK: dipakai untuk ujian resmi, simulasi, pratinjau guru, dan demo.
import { $, $$, esc, icon, modal, toast, mmss, shuffle, seededRng, hitungSkor, nilaiSoal, terisi, sleep, errMsg } from "./util.js";
import { SEKOLAH } from "./config.js";

const MODE_LABEL = { resmi: "Ujian", simulasi: "Simulasi (latihan)", pratinjau: "Pratinjau guru", demo: "Simulasi contoh" };
const LETTER = ["A", "B", "C", "D"];

function zoomImg(src) {
  let z = $("#zoom");
  if (!z) { z = document.createElement("div"); z.id = "zoom"; z.className = "zoom"; z.addEventListener("click", () => (z.style.display = "none")); document.body.append(z); }
  z.innerHTML = `<img src="${esc(src)}" alt="">`;
  z.style.display = "flex";
}

function overlay(msg, sub = "") {
  const el = document.createElement("div");
  el.className = "overlay-full";
  el.innerHTML = `<div class="box"><img src="${esc(SEKOLAH.logoKecil)}" width="84" style="border-radius:50%" alt=""><h3 style="margin-top:14px" data-t></h3><p class="mut" data-s></p><div data-b style="margin-top:10px"></div></div>`;
  document.body.append(el);
  const api = {
    el,
    set(t, s = "") { $("[data-t]", el).textContent = t; $("[data-s]", el).textContent = s; },
    button(label, fn) { const b = document.createElement("button"); b.className = "btn primary"; b.textContent = label; b.onclick = fn; const box = $("[data-b]", el); box.innerHTML = ""; box.append(b); },
    close() { el.remove(); }
  };
  api.set(msg, sub);
  return api;
}

export function runExam(cfg) {
  return new Promise((resolve) => {
    const rng = seededRng(String(cfg.seed || cfg.judul));
    let list = cfg.soal.slice().sort((a, b) => (a.no || 0) - (b.no || 0));
    if (cfg.acak) list = shuffle(list, rng);
    const order = {};
    list.forEach((s) => {
      if (s.tipe === "pg") {
        const keys = ["a", "b", "c", "d"].filter((k) => s.opsi && s.opsi[k] && (s.opsi[k].t || s.opsi[k].img));
        order[s.id] = cfg.acak ? shuffle(keys, rng) : keys;
      }
    });

    const st = { i: 0, jaw: { ...(cfg.jawaban || {}) }, ragu: { ...(cfg.ragu || {}) }, ver: 0, savedVer: 0, saving: false, finishing: false, pindah: 0, fs: 1, hidden: false };
    const lsKey = cfg.localKey ? "cbt:" + cfg.localKey : null;
    if (lsKey) {
      try {
        const b = JSON.parse(localStorage.getItem(lsKey) || "null");
        if (b) { Object.assign(st.jaw, b.jaw || {}); Object.assign(st.ragu, b.ragu || {}); st.ver = 1; }
      } catch (e) { /* abaikan */ }
    }
    const backup = () => { if (lsKey) try { localStorage.setItem(lsKey, JSON.stringify({ jaw: st.jaw, ragu: st.ragu, t: Date.now() })); } catch (e) { /* penuh/diblokir */ } };

    const root = document.createElement("div");
    root.className = "exam noselect";
    root.innerHTML = `
      <div class="ex-warn" data-warn></div>
      <div class="ex-head">
        <img src="${esc(SEKOLAH.logoKecil)}" alt="">
        <div class="t"><b>${esc(cfg.judul)}</b><span>${esc(cfg.mapel || "")}${cfg.mapel ? " · " : ""}${MODE_LABEL[cfg.mode] || ""}</span></div>
        ${cfg.peserta ? `<div class="peserta"><b>${esc(cfg.peserta.nama)}</b><br>${esc(cfg.peserta.nisn || "")}${cfg.peserta.kelas ? " · " + esc(cfg.peserta.kelas) : ""}</div>` : ""}
        <div class="fs-btns"><button data-act="fs-" title="Perkecil huruf">A−</button><button data-act="fs+" title="Perbesar huruf">A+</button></div>
        ${cfg.endAt ? `<div class="timer" data-timer>${icon("clock", 18)}<span>--:--</span></div>` : ""}
        <button class="btn gold sm ex-toggle" data-act="toggle-side">${icon("grid", 16)} Daftar soal</button>
      </div>
      <div class="ex-body">
        <div class="ex-main" data-main></div>
        <aside class="ex-side" data-side>
          <div class="card" style="box-shadow:none;border:1px solid var(--line)">
            <h3>Daftar Soal</h3>
            <div class="navgrid" data-grid></div>
            <div class="legend"><span><i></i>Belum</span><span><i class="d"></i>Terjawab</span><span><i class="f"></i>Ragu-ragu</span></div>
            <div class="savebar gap-s" data-save><span class="dot"></span><span data-savetxt>${cfg.onSave ? "Jawaban tersimpan otomatis" : "Mode latihan"}</span></div>
            <button class="btn ok block gap" data-act="selesai">Selesai &amp; kumpulkan</button>
          </div>
        </aside>
      </div>`;
    document.body.append(root);
    document.body.style.overflow = "hidden";

    const main = $("[data-main]", root), grid = $("[data-grid]", root), side = $("[data-side]", root);
    const warn = $("[data-warn]", root);
    const cur = () => list[st.i];

    // ---------- simpan ----------
    const setBar = (cls, txt) => { const b = $("[data-save]", root); if (!b) return; b.className = "savebar gap-s " + cls; $("[data-savetxt]", b).textContent = txt; };
    let saveT = null;
    const touch = () => { st.ver++; backup(); if (cfg.onSave && !st.finishing && !saveT) { setBar("wait", "Menyimpan…"); saveT = setTimeout(flush, 7000); } };
    async function flush() {
      saveT = null;
      if (!cfg.onSave || st.saving || st.finishing || st.savedVer === st.ver) return;
      st.saving = true;
      const v = st.ver;
      try {
        await cfg.onSave({ ...st.jaw }, { ...st.ragu });
        st.savedVer = v;
        setBar(st.savedVer === st.ver ? "" : "wait", st.savedVer === st.ver ? "Tersimpan ✓" : "Menyimpan…");
      } catch (e) {
        setBar("off", "Offline — jawaban aman di perangkat, dicoba lagi otomatis");
      } finally {
        st.saving = false;
        if (st.savedVer !== st.ver && !st.finishing && !saveT) saveT = setTimeout(flush, 8000);
      }
    }

    // ---------- tampilan ----------
    function paintGrid() {
      grid.innerHTML = list.map((s, i) => `<button class="nb ${terisi(st.jaw[s.id]) ? "done" : ""} ${st.ragu[s.id] ? "flag" : ""} ${i === st.i ? "cur" : ""}" data-act="go" data-i="${i}" aria-label="Soal ${i + 1}">${i + 1}</button>`).join("");
    }
    function drawQ() {
      const s = cur(), jw = st.jaw[s.id] ?? "", n = list.length;
      let h = `<div class="qcard"><div class="qno"><span class="no">Soal ${st.i + 1}</span><span class="mut small">dari ${n}</span>${s.tipe === "essay" ? '<span class="badge blue">Uraian</span>' : s.tipe === "isian" ? '<span class="badge blue">Isian singkat</span>' : ""}</div>`;
      if (s.wacana) h += `<div class="wacana">${esc(s.wacana)}</div>`;
      if (s.teks) h += `<div class="qtext">${esc(s.teks)}</div>`;
      if (s.gambar) h += `<img class="qimg" src="${esc(s.gambar)}" data-act="zoom" alt="Gambar soal">`;
      if (s.tipe === "pg") {
        h += order[s.id].map((k, idx) => { const o = s.opsi[k]; return `<button class="opt ${jw === k ? "sel" : ""}" data-act="pilih" data-k="${k}"><span class="lt">${LETTER[idx]}</span><span class="tx">${esc(o.t || "")}${o.img ? `<img src="${esc(o.img)}" alt="Gambar pilihan ${LETTER[idx]}">` : ""}</span></button>`; }).join("");
      } else if (s.tipe === "isian") {
        h += `<input class="ans" data-ans value="${esc(jw)}" placeholder="Ketik jawabanmu di sini" autocomplete="off" autocapitalize="off">`;
      } else {
        h += `<textarea class="ans" data-ans placeholder="Tulis jawabanmu di sini">${esc(jw)}</textarea>`;
      }
      h += `<div class="qfoot"><button class="btn" data-act="prev" ${st.i === 0 ? "disabled" : ""}>← Sebelumnya</button>
        <div class="ragu ${st.ragu[s.id] ? "on" : ""}" data-act="ragu" role="checkbox" aria-checked="${!!st.ragu[s.id]}">${icon("flag", 16)} Ragu-ragu</div>
        ${st.i === n - 1 ? `<button class="btn ok" data-act="selesai">Selesai ✓</button>` : `<button class="btn primary" data-act="next">Berikutnya →</button>`}</div></div>`;
      main.innerHTML = h;
      main.scrollTop = 0;
      paintGrid();
    }
    const go = (i) => { if (i >= 0 && i < list.length) { st.i = i; drawQ(); side.classList.remove("open"); } };

    // ---------- interaksi ----------
    root.addEventListener("click", (ev) => {
      const el = ev.target.closest("[data-act]");
      if (!el) return;
      const a = el.dataset.act, s = cur();
      if (a === "pilih") {
        st.jaw[s.id] = st.jaw[s.id] === el.dataset.k ? "" : el.dataset.k; // klik lagi = batal pilih
        $$(".opt", main).forEach((b) => b.classList.toggle("sel", b.dataset.k === st.jaw[s.id]));
        paintGrid(); touch();
      } else if (a === "next") go(st.i + 1);
      else if (a === "prev") go(st.i - 1);
      else if (a === "go") go(+el.dataset.i);
      else if (a === "ragu") { st.ragu[s.id] = !st.ragu[s.id]; el.classList.toggle("on", !!st.ragu[s.id]); paintGrid(); touch(); }
      else if (a === "zoom") zoomImg(el.src);
      else if (a === "fs+" || a === "fs-") { st.fs = Math.min(1.5, Math.max(0.85, st.fs + (a === "fs+" ? 0.1 : -0.1))); root.style.setProperty("--fs", st.fs.toFixed(2)); }
      else if (a === "toggle-side") side.classList.toggle("open");
      else if (a === "selesai") konfirmasiSelesai();
    });
    root.addEventListener("input", (ev) => {
      const el = ev.target.closest("[data-ans]");
      if (!el) return;
      st.jaw[cur().id] = el.value;
      paintGrid(); touch();
    });
    root.addEventListener("contextmenu", (e) => { if (cfg.mode === "resmi") e.preventDefault(); });

    // ---------- pelanggaran (pindah tab/aplikasi) ----------
    function onVis() {
      if (st.finishing) return;
      if (document.hidden) { st.hidden = true; flush(); return; }
      if (st.hidden && cfg.mode === "resmi") {
        st.hidden = false; st.pindah++;
        if (cfg.onViolation) cfg.onViolation();
        warn.style.display = "block";
        warn.textContent = `Peringatan: kamu meninggalkan halaman ujian (${st.pindah}x). Kejadian ini tercatat dan dilihat guru.`;
        setTimeout(() => (warn.style.display = "none"), 6500);
      }
      st.hidden = false;
    }
    document.addEventListener("visibilitychange", onVis);
    const onUnload = (e) => { if (!st.finishing) { e.preventDefault(); e.returnValue = ""; } };
    if (cfg.mode === "resmi") window.addEventListener("beforeunload", onUnload);

    // ---------- timer ----------
    let tm = null;
    function tick() {
      if (!cfg.endAt) return;
      const left = Math.max(0, Math.round((cfg.endAt - Date.now()) / 1000));
      const t = $("[data-timer]", root);
      if (t) { $("span", t).textContent = mmss(left); t.classList.toggle("low", left <= 300); }
      if (left <= 0 && !st.finishing) kirim(true);
    }
    if (cfg.endAt) { tm = setInterval(tick, 1000); tick(); }

    // ---------- selesai ----------
    function ringkas() {
      const n = list.length, jawab = list.filter((s) => terisi(st.jaw[s.id])).length, ragu = list.filter((s) => st.ragu[s.id]).length;
      return { n, jawab, belum: n - jawab, ragu };
    }
    function konfirmasiSelesai() {
      const r = ringkas();
      modal({
        title: "Konfirmasi selesai",
        body: `<div class="grid g3" style="grid-template-columns:repeat(3,1fr)">
          <div class="card center" style="box-shadow:none;border:1px solid var(--line)"><b style="font-size:24px;color:var(--ok)">${r.jawab}</b><div class="small mut">Terjawab</div></div>
          <div class="card center" style="box-shadow:none;border:1px solid var(--line)"><b style="font-size:24px;color:var(--bad)">${r.belum}</b><div class="small mut">Belum dijawab</div></div>
          <div class="card center" style="box-shadow:none;border:1px solid var(--line)"><b style="font-size:24px;color:var(--warn)">${r.ragu}</b><div class="small mut">Ragu-ragu</div></div></div>
          <p style="margin:14px 0 0">${r.belum || r.ragu ? "Masih ada soal yang belum dijawab atau ditandai ragu-ragu. " : ""}Setelah dikumpulkan, jawaban <b>tidak bisa diubah lagi</b>.</p>`,
        actions: [{ label: "Kembali ke soal", cls: "ghost" }, { label: "Kumpulkan sekarang", cls: "primary", onClick: () => { kirim(false); } }]
      });
    }

    async function kirim(auto) {
      if (st.finishing) return;
      st.finishing = true;
      clearInterval(tm); clearTimeout(saveT);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("beforeunload", onUnload);
      const ov = overlay(auto ? "Waktu habis. Mengirim jawaban…" : "Mengirim jawaban…");
      let res = {};
      for (;;) {
        try { res = cfg.onFinish ? (await cfg.onFinish({ ...st.jaw }, { ...st.ragu })) || {} : {}; break; }
        catch (e) {
          if (e && String(e.code).includes("permission-denied")) { res = { late: true }; break; }
          ov.set("Belum bisa mengirim", errMsg(e) + " Jawaban aman di perangkat ini. Mencoba lagi otomatis…");
          await sleep(4000);
        }
      }
      ov.close();
      if (lsKey) try { localStorage.removeItem(lsKey); } catch (e) { /* abaikan */ }
      tampilHasil(res, auto);
    }

    // ---------- hasil ----------
    function reviewHtml() {
      return list.map((s, idx) => {
        const k = cfg.kunci ? cfg.kunci[s.id] : null, j = st.jaw[s.id] ?? "";
        const r = nilaiSoal(s, k, j, null);
        let body = "";
        if (s.tipe === "pg") {
          body = order[s.id].map((key, i) => { const o = s.opsi[key]; const cls = key === k?.kunci ? "benar" : key === j ? "salah" : "";
            return `<div class="opt ${cls}" style="cursor:default"><span class="lt">${LETTER[i]}</span><span class="tx">${esc(o.t || "")}${o.img ? `<img src="${esc(o.img)}" alt="">` : ""}</span></div>`; }).join("");
        } else if (s.tipe === "isian") {
          body = `<p>Jawabanmu: <b>${terisi(j) ? esc(j) : "<i class='mut'>(kosong)</i>"}</b></p><p>Jawaban benar: <b>${esc(String(k?.kunci || "").split("|").join(" / "))}</b></p>`;
        } else {
          body = `<p>Jawabanmu:</p><div class="wacana" style="border-left-color:var(--blue)">${terisi(j) ? esc(j) : "<i class='mut'>(kosong)</i>"}</div>${k?.kunci ? `<p>Pedoman jawaban:</p><div class="pemb">${esc(k.kunci)}</div>` : ""}`;
        }
        const badge = s.tipe === "essay" ? '<span class="badge blue">Uraian — dinilai guru</span>' : r.ok ? '<span class="badge ok">Benar</span>' : '<span class="badge bad">Salah</span>';
        return `<div class="review-item"><div class="qno"><span class="no">${idx + 1}</span>${badge}</div>${s.wacana ? `<div class="wacana">${esc(s.wacana)}</div>` : ""}<div class="qtext">${esc(s.teks || "")}</div>${s.gambar ? `<img class="qimg" src="${esc(s.gambar)}" data-act="zoom" alt="">` : ""}${body}${k?.pembahasan ? `<div class="pemb"><b>Pembahasan:</b> ${esc(k.pembahasan)}</div>` : ""}</div>`;
      }).join("");
    }
    function tampilHasil(res, auto) {
      const r = ringkas();
      const ada = cfg.kunci && cfg.mode !== "resmi";
      let inner;
      if (ada) {
        const sk = hitungSkor(list, cfg.kunci, st.jaw, null);
        inner = `<div class="result-hero"><div class="mut">Nilai ${cfg.mode === "pratinjau" ? "pratinjau" : "simulasi"}${sk.perlu ? " (belum termasuk soal uraian)" : ""}</div><div class="skor">${sk.nilai}</div>
          <div class="mut gap-s">${sk.benar} jawaban benar dari ${list.filter((s) => s.tipe !== "essay").length} soal objektif · ${r.belum} belum dijawab</div></div>
          <div class="center"><button class="btn primary" data-act="keluar">Selesai &amp; kembali</button> <button class="btn ghost" data-act="ulang">Ulangi simulasi</button></div>
          <h3 style="margin:22px 0 4px">Pembahasan</h3>${reviewHtml()}`;
      } else {
        inner = `<div class="result-hero"><div style="font-size:56px">✅</div><h2 style="margin-top:6px">Jawaban sudah terkirim</h2>
          <p class="mut">${r.jawab} dari ${r.n} soal terjawab${r.belum ? `, ${r.belum} belum dijawab` : ""}.</p>
          ${res.late ? '<div class="notice" style="max-width:460px;margin:12px auto">Waktu ujian sudah berakhir sebelum pengiriman terakhir. Jawaban yang tersimpan sebelumnya tetap diterima guru.</div>' : ""}
          <p class="mut">Nilai akan diumumkan oleh guru. Kamu bisa melihatnya di menu <b>Riwayat</b> setelah diumumkan.</p>
          <button class="btn primary lg gap" data-act="keluar">Kembali ke beranda</button></div>`;
      }
      main.parentElement.style.gridTemplateColumns = "1fr";
      side.remove();
      $(".fs-btns", root)?.remove(); $("[data-timer]", root)?.remove(); $(".ex-toggle", root)?.remove();
      main.innerHTML = `<div class="qcard" style="max-width:860px;margin:0 auto">${inner}</div>`;
      main.onclick = (ev) => {
        const el = ev.target.closest("[data-act]"); if (!el) return;
        if (el.dataset.act === "zoom") zoomImg(el.src);
        if (el.dataset.act === "keluar") { fin(); }
        if (el.dataset.act === "ulang") { fin("ulang"); }
      };
    }
    function fin(flag) {
      root.remove();
      document.body.style.overflow = "";
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("beforeunload", onUnload);
      resolve(flag);
    }

    drawQ();
  });
}
