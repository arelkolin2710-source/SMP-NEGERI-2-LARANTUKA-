// Panduan penggunaan di dalam aplikasi, sesuai peran.
import { SEKOLAH } from "./config.js";
import { S } from "./util.js";

const SISWA = `
<h3>Masuk</h3><ol><li>Buka alamat website dari layar kelas (atau pindai QR).</li><li>Username = <b>NISN</b>, kata sandi dari kartu login. Ganti kata sandi bila perlu lewat tombol di pojok kanan atas.</li></ol>
<h3>Mengerjakan ujian</h3><ol><li>Menu <b>Ujian</b> → pilih ujian → <b>Mulai</b>.</li><li>Masukkan <b>token</b> yang ditulis pengawas di papan/layar.</li><li>Periksa data dirimu, baca petunjuk, lalu mulai. Timer berjalan terus.</li><li>Gunakan kotak nomor di samping untuk pindah soal. Tombol <b>Ragu-ragu</b> menandai soal yang ingin dicek ulang (kotak jadi kuning).</li><li>Jawaban tersimpan otomatis. Bila sinyal putus, tetap kerjakan; jawaban terkirim saat tersambung.</li><li>Setelah semua terjawab, tekan <b>Selesai</b>, periksa ringkasan, lalu konfirmasi.</li></ol>
<div class="notice">Jangan berpindah aplikasi/tab saat ujian. Setiap perpindahan tercatat dan dilihat guru. Jika HP mati atau tertutup, buka lagi dan lanjutkan; waktu tetap berjalan.</div>
<h3>Simulasi</h3><p>Menu <b>Simulasi</b> atau tombol "Coba simulasi ujian" di halaman masuk. Nilai langsung keluar beserta pembahasan, dan tidak masuk rapor.</p>
<h3>Absensi</h3><p>Menu <b>Absensi</b> → masukkan <b>kode 4 angka</b> dari guru → pilih Hadir/Izin/Sakit.</p>
<h3>Masalah umum</h3><ul><li><b>Token salah</b>: tanyakan pengawas, perhatikan huruf besar/kecil tidak berpengaruh dan tidak ada huruf O/0 membingungkan.</li><li><b>Tidak bisa masuk</b>: periksa NISN dan kata sandi; minta guru/admin mereset.</li><li><b>Ujian tidak muncul</b>: guru belum membukanya atau kelasmu belum dipilih. Tekan Muat ulang.</li></ul>`;

const GURU = `
<h3>Membuat ujian</h3><ol><li>Menu <b>Ujian &amp; Soal</b> → <b>Ujian baru</b> (atau <b>Simulasi baru</b>).</li><li>Isi judul, mapel, durasi, kelas peserta, dan opsi acak soal/pilihan.</li><li>Tambah soal: <b>Pilihan ganda</b>, <b>Isian singkat</b>, <b>Esai/uraian</b>. Tiap soal boleh punya <b>gambar</b> (diperkecil otomatis) dan <b>wacana/teks bacaan</b>.</li><li>Pilihan ganda: pilih kunci. Isian: tulis semua jawaban yang diterima dipisah tanda <code>|</code>. Esai: tulis pedoman skor dan skor maksimal.</li><li>Bisa juga tempel soal dari teks (tombol Impor teks) dengan format: nomor, pilihan A–E, baris <code>Kunci: B</code>.</li><li>Gunakan <b>Pratinjau</b> untuk mencoba seperti siswa.</li></ol>
<h3>Hari ujian</h3><ol><li>Ubah status ujian menjadi <b>Buka</b>, lalu tekan <b>Token</b> dan tampilkan layar penuh ke proyektor.</li><li>Siswa memasukkan token; tabel <b>Pantau</b> menampilkan status, progres, dan jumlah pelanggaran (pindah tab) secara langsung.</li><li>Nilai pilihan ganda &amp; isian dihitung otomatis saat siswa selesai. Esai dinilai di tombol <b>Nilai esai</b>.</li><li>Setelah semua beres: <b>Umumkan nilai</b>, lalu unduh <b>CSV</b>.</li><li>Siswa yang tertinggal: <b>Reset</b> (boleh mengulang) atau <b>Paksa kumpul</b>.</li></ol>
<h3>Absensi</h3><p>Menu <b>Absensi</b> → buka sesi untuk kelas → tampilkan kode 4 angka ke kelas → pantau yang hadir → tutup sesi. Rekap bisa diunduh CSV.</p>
<div class="notice info">Kunci jawaban tidak pernah terkirim ke perangkat siswa selama ujian resmi; hanya guru/admin yang bisa membacanya.</div>`;

const ADMIN = `
<h3>Setup pertama kali</h3><ol><li>Buat database Firestore, aktifkan Authentication Email/Password, tempel <b>Rules</b> (lihat PANDUAN.md).</li><li>Buka website → "Setup awal" → buat akun admin. Setelah itu halaman setup terkunci.</li></ol>
<h3>Mengelola siswa</h3><ul><li><b>Tambah satu siswa</b>: nama lengkap, NISN, NIS, kelas, jenis kelamin, tempat &amp; tanggal lahir.</li><li><b>Impor massal</b>: tempel dari Excel atau unggah CSV (template tersedia). Impor bisa dilanjutkan bila terhenti karena batas Firebase (data yang sudah masuk otomatis dilewati).</li><li><b>Reset sandi</b>, <b>nonaktifkan</b>, atau <b>hapus</b> akun dari tabel.</li><li><b>Kartu login</b>: cetak per kelas untuk dibagikan.</li></ul>
<h3>Guru</h3><p>Menu <b>Data Guru</b> → tambah akun guru (username + sandi). Guru hanya mengelola ujian miliknya.</p>
<h3>Layar proyektor</h3><p>Tombol "Layar siswa" di menu menampilkan alamat dan QR besar agar semua siswa terhubung sekaligus.</p>
<h3>Keamanan</h3><ul><li>Sandi awal tersimpan di koleksi <code>kredensial</code> yang hanya bisa dibaca admin, agar admin dapat mencetak kartu dan mereset sandi.</li><li>Token ujian dan kode absensi adalah kontrol di ruang kelas, bukan pengaman tingkat tinggi.</li><li>Pantau penggunaan di Firebase Console (Usage) agar tidak melebihi kuota gratis.</li></ul>`;

export function renderPanduan(root) {
  const r = S.me ? S.me.role : "siswa";
  const body = r === "admin" ? ADMIN + GURU + SISWA : r === "guru" ? GURU + SISWA : SISWA;
  const judul = r === "admin" ? "Admin, Guru &amp; Siswa" : r === "guru" ? "Guru &amp; Siswa" : "Siswa";
  root.innerHTML = `<div class="page-h"><h2>Panduan Penggunaan</h2><p>${SEKOLAH.nama} · untuk ${judul}</p></div><div class="card panduan">${body}</div>`;
}
