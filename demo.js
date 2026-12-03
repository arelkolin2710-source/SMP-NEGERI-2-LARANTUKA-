// Simulasi contoh bawaan (tanpa login, tanpa database) agar siswa dan guru bisa mencoba tampilan ujian.
const svg = (w, h, inner) =>
  "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Arial,sans-serif">${inner}</svg>`);

const persegiPanjang = svg(320, 170,
  `<rect x="60" y="30" width="200" height="100" fill="#dbe7ff" stroke="#14327f" stroke-width="3"/>
   <text x="160" y="22" text-anchor="middle" font-size="16" fill="#14327f">12 cm</text>
   <text x="276" y="86" font-size="16" fill="#14327f">7 cm</text>`);

const diagram = (() => {
  const data = [["Sen", 12], ["Sel", 20], ["Rab", 16], ["Kam", 8], ["Jum", 18]];
  let s = `<line x1="40" y1="20" x2="40" y2="190" stroke="#555" stroke-width="2"/><line x1="40" y1="190" x2="320" y2="190" stroke="#555" stroke-width="2"/>`;
  [0, 5, 10, 15, 20].forEach((v) => { const y = 190 - v * 8; s += `<line x1="36" y1="${y}" x2="320" y2="${y}" stroke="#e3e7f0"/><text x="30" y="${y + 4}" text-anchor="end" font-size="11" fill="#555">${v}</text>`; });
  data.forEach(([n, v], i) => { const x = 58 + i * 52; s += `<rect x="${x}" y="${190 - v * 8}" width="34" height="${v * 8}" fill="#2d62d6"/><text x="${x + 17}" y="206" text-anchor="middle" font-size="12" fill="#333">${n}</text>`; });
  s += `<text x="180" y="14" text-anchor="middle" font-size="13" font-weight="bold" fill="#14327f">Penjualan es kelapa muda (gelas)</text>`;
  return svg(340, 216, s);
})();

const segitigaSamaSisi = svg(120, 110, `<polygon points="60,10 105,95 15,95" fill="#fde7a8" stroke="#14327f" stroke-width="3"/>`);
const segitigaSikuSiku = svg(120, 110, `<polygon points="20,12 20,95 105,95" fill="#fde7a8" stroke="#14327f" stroke-width="3"/>`);
const persegi = svg(120, 110, `<rect x="22" y="15" width="76" height="76" fill="#fde7a8" stroke="#14327f" stroke-width="3"/>`);
const lingkaran = svg(120, 110, `<circle cx="60" cy="55" r="40" fill="#fde7a8" stroke="#14327f" stroke-width="3"/>`);

const o = (t, img = "") => ({ t, img });

export const DEMO = {
  judul: "Simulasi Asesmen (Contoh)",
  mapel: "Campuran: Bahasa Indonesia, Matematika, IPA",
  durasi: 20,
  acak: false,
  soal: [
    { id: "d1", no: 1, tipe: "pg", bobot: 1,
      wacana: "Setiap Sabtu pagi, siswa SMP Negeri 2 Larantuka melakukan kerja bakti membersihkan halaman sekolah. Mereka memungut sampah, menyiram tanaman, dan merapikan taman. Kegiatan ini membuat sekolah menjadi bersih, sejuk, dan nyaman untuk belajar.",
      teks: "Apa gagasan utama paragraf tersebut?", gambar: "",
      opsi: { a: o("Kerja bakti membuat sekolah tetap bersih dan nyaman."), b: o("Siswa hanya bertugas menyiram tanaman."), c: o("Sekolah libur setiap hari Sabtu."), d: o("Sampah selalu menumpuk di halaman sekolah.") } },
    { id: "d2", no: 2, tipe: "pg", bobot: 1, wacana: "",
      teks: "Perhatikan gambar persegi panjang berikut. Berapa keliling persegi panjang tersebut?", gambar: persegiPanjang,
      opsi: { a: o("19 cm"), b: o("38 cm"), c: o("84 cm"), d: o("76 cm") } },
    { id: "d3", no: 3, tipe: "isian", bobot: 1, wacana: "", teks: "Hitunglah: 15% dari 240 = ...", gambar: "", opsi: {} },
    { id: "d4", no: 4, tipe: "pg", bobot: 1, wacana: "", teks: "Manakah gambar yang merupakan segitiga sama sisi?", gambar: "",
      opsi: { a: o("", segitigaSamaSisi), b: o("", segitigaSikuSiku), c: o("", persegi), d: o("", lingkaran) } },
    { id: "d5", no: 5, tipe: "pg", bobot: 1, wacana: "",
      teks: "Proses tumbuhan hijau membuat makanan sendiri dengan bantuan cahaya matahari disebut ...", gambar: "",
      opsi: { a: o("Respirasi"), b: o("Fotosintesis"), c: o("Transpirasi"), d: o("Fermentasi") } },
    { id: "d6", no: 6, tipe: "isian", bobot: 1, wacana: "", teks: "Ibu kota Kabupaten Flores Timur adalah kota ...", gambar: "", opsi: {} },
    { id: "d7", no: 7, tipe: "pg", bobot: 1, wacana: "",
      teks: "Berdasarkan diagram batang berikut, berapa selisih penjualan tertinggi dan terendah?", gambar: diagram,
      opsi: { a: o("8 gelas"), b: o("10 gelas"), c: o("12 gelas"), d: o("14 gelas") } },
    { id: "d8", no: 8, tipe: "essay", bobot: 2, wacana: "", teks: "Jelaskan dua manfaat menjaga kebersihan lingkungan sekolah!", gambar: "", opsi: {} }
  ],
  kunci: {
    d1: { kunci: "a", pembahasan: "Gagasan utama adalah inti paragraf: kerja bakti setiap Sabtu membuat sekolah bersih dan nyaman." },
    d2: { kunci: "b", pembahasan: "Keliling = 2 × (panjang + lebar) = 2 × (12 + 7) = 2 × 19 = 38 cm." },
    d3: { kunci: "36", pembahasan: "15% × 240 = 15/100 × 240 = 36." },
    d4: { kunci: "a", pembahasan: "Segitiga sama sisi memiliki tiga sisi yang sama panjang dan tiga sudut yang sama besar." },
    d5: { kunci: "b", pembahasan: "Fotosintesis: tumbuhan mengubah air dan karbon dioksida menjadi gula dan oksigen dengan bantuan cahaya matahari." },
    d6: { kunci: "larantuka", pembahasan: "Larantuka adalah ibu kota Kabupaten Flores Timur, Nusa Tenggara Timur." },
    d7: { kunci: "c", pembahasan: "Tertinggi = 20 (Selasa), terendah = 8 (Kamis). Selisih = 20 − 8 = 12 gelas." },
    d8: { kunci: "Contoh: lingkungan bersih membuat belajar nyaman dan fokus; mencegah penyakit; sekolah terlihat indah dan asri.", pembahasan: "Jawaban dinilai dari kelengkapan dua manfaat beserta alasannya." }
  },
  petunjuk: "Ini adalah contoh simulasi untuk mengenal tampilan ujian. Tidak ada token dan nilai tidak disimpan."
};
