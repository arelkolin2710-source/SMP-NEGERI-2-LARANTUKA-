# Panduan SMP Negeri 2 Larantuka — Asesmen & Absensi Digital (Firebase)

Website statis. Tidak ada server yang harus dirawat: data di Firebase (Firestore + Authentication), halaman web di hosting statis (Firebase Hosting / Netlify / GitHub Pages). Semua siswa membuka alamat yang sama dari HP/laptop masing-masing.

## A. Pemasangan (sekali saja, ±20 menit)

1. **Firestore**: Firebase Console → proyek `smpweb-7ae4f` → Build → *Firestore Database* → Create database → lokasi `asia-southeast2` (Jakarta) → mode produksi.
2. **Authentication**: Build → Authentication → Sign-in method → aktifkan **Email/Password** (yang pertama saja, bukan "Email link").
3. **Rules**: Firestore Database → tab *Rules* → hapus isi lama → tempel seluruh isi `firestore.rules` → **Publish**.
4. **Hosting** (pilih salah satu):
   - *Firebase Hosting*: pasang Node.js, jalankan `npm i -g firebase-tools`, `firebase login`, lalu di folder ini `firebase deploy`. (File `firebase.json` dan `.firebaserc` sudah disiapkan.)
   - *Netlify Drop*: buka app.netlify.com/drop, seret folder ini.
   - *GitHub Pages*: unggah folder ke repositori, aktifkan Pages.
5. Di Authentication → Settings → **Authorized domains**, pastikan domain hosting Anda tercantum (Firebase Hosting otomatis).
6. Buka website → **Setup awal** → buat akun admin. **Lakukan segera** setelah rules dipublikasikan; setelah itu halaman setup terkunci.

## B. Data siswa
Menu **Data Siswa**: tambah satu per satu (nama lengkap, NISN, NIS, kelas, jenis kelamin, tempat & tanggal lahir) atau **Impor massal** (tempel dari Excel / CSV; template tersedia). Username siswa = NISN. Kata sandi acak dibuat otomatis bila kosong. Cetak **Kartu Login** per kelas.
Batas Firebase: pembuatan akun ±100/jam per alamat IP. Impor ratusan siswa bisa terhenti; tunggu atau pindah jaringan lalu impor lagi, data yang sudah masuk dilewati otomatis.

## C. Guru
Menu **Data Guru** → tambah akun guru. Guru membuat ujian dan absensi miliknya.

## D. Membuat & menjalankan ujian
1. **Ujian & Soal → Ujian baru**: judul, mapel, durasi, kelas. Tambah soal pilihan ganda, isian singkat, uraian/esai; tiap soal bisa memakai gambar dan teks wacana. Soal PG bisa ditempel dari teks.
2. **Pratinjau** untuk mencoba seperti siswa. Status awal *Draft*.
3. Hari H: **Buka** ujian → **Token** → tampilkan layar penuh di proyektor.
4. Siswa: menu Ujian → Mulai → masukkan token → kerjakan (nomor soal, ragu-ragu, timer, simpan otomatis, aman jika sinyal putus atau halaman dimuat ulang).
5. Guru: **Pantau & hasil** menampilkan status langsung, jumlah pindah tab, nilai otomatis (PG & isian). Esai dinilai lewat **Nilai esai**. Lalu **Umumkan nilai** dan **Unduh CSV**.
6. **Reset** (siswa boleh mengulang) / **Kumpulkan** (paksa kumpul) tersedia per siswa.

Catatan: penilaian dilakukan oleh browser guru saat halaman Pantau terbuka, supaya kunci jawaban tidak pernah dikirim ke siswa. Biarkan halaman Pantau terbuka sampai semua siswa selesai.

## E. Simulasi ujian
- **Simulasi bawaan** (tanpa login) dari tombol di halaman masuk: 8 soal contoh bergambar, isian, uraian.
- **Simulasi buatan guru**: Simulasi baru → siswa menjalankannya dari menu Simulasi; nilai dan pembahasan langsung tampil, tidak tersimpan.

## F. Absensi
Guru: Absensi → pilih kelas → Buka & buat kode (4 angka) → sebutkan kode → pantau → Tutup sesi. Siswa: menu Absensi → masukkan kode. Rekap bisa diubah (izin/sakit/alpa) dan diunduh.

## G. Layar proyektor
Buka `alamat-website/#/layar` (atau tautan "Layar siswa (QR)") di komputer yang tersambung proyektor: tampil QR besar dan alamat. Siswa pindai QR → masuk dengan NISN.

## H. Kuota gratis (paket Spark) — perkiraan
Firestore gratis: 50.000 baca, 20.000 tulis, 20.000 hapus per hari. Satu siswa ujian ±40 tulis (simpan otomatis tiap beberapa detik setelah berubah) dan ±100 baca. 300 siswa ujian bersamaan ≈ 12.000 tulis, masih muat. Jangan membuka beberapa ujian besar di hari yang sama tanpa memantau **Usage**. Gambar soal disimpan di Firestore (diperkecil otomatis); tidak memakai Firebase Storage.

## I. Keamanan & batasan
- Kata sandi awal tersimpan di koleksi `kredensial` yang hanya bisa dibaca admin (agar kartu bisa dicetak dan sandi bisa direset tanpa server). Minta siswa mengganti sandi.
- Token ujian dan kode absensi adalah kontrol di ruang kelas, bukan pengaman tingkat tinggi.
- Hapus akun siswa dari tabel menghapus data; bila akun login gagal terhapus, hapus manual di Authentication.
- **Cadangan**: unduh CSV nilai setiap selesai ujian.

## J. Pemecahan masalah
| Gejala | Tindakan |
|---|---|
| "Metode login belum diaktifkan" | Langkah A.2 |
| Selalu *permission-denied* | Rules belum dipublikasikan (A.3) |
| Setup awal gagal | Rules belum terpasang atau setup sudah pernah dilakukan |
| Impor berhenti "batas pembuatan akun" | Tunggu ±1 jam, impor ulang |
| Siswa "Token salah" | Cek token terbaru di tombol Token; pastikan ujian berstatus Buka |
| Nilai tidak muncul | Buka halaman Pantau agar penilaian otomatis berjalan; lalu Umumkan nilai |
| Perubahan kode tidak tampil | Muat ulang paksa (Ctrl+F5) |
