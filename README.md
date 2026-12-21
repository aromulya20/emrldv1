# Emerald Bistro — Sistem Reservasi Restoran (Tanpa Payment Gateway)

Aplikasi reservasi restoran ringan, mobile-first (Android & iOS), dan siap di-deploy ke **Vercel**.

## Fitur Utama

### Pelanggan (Tanpa Login)
1. Masuk website langsung tanpa login, lihat **Poster Diskon Khusus** & **Buku Menu**.
2. Mengisi **Nama Lengkap** dan **Nomor HP / WhatsApp**.
3. Memilih **Tanggal** dengan tampilan **sisa kuota kursi** real-time (14 hari ke depan).
4. Memilih **Kelompok Lokasi** (foto, deskripsi, sisa kursi) & jumlah kursi.
5. **Lock kursi otomatis selama 10 menit** dengan timer hitung mundur agar tidak bentrok dengan pelanggan lain.
6. Memilih **Menu Pre-Order** (tab **Makanan** & **Minuman** terpisah + catatan khusus).
7. Halaman **Metode Pembayaran** manual: daftar nomor rekening bank (dengan tombol Salin), input **jumlah DP**, dan **upload bukti transfer** (dikompres otomatis agar ringan di jaringan HP).
8. Halaman **Bukti Pemesanan** (`/bukti/[kode]`): siap screenshot, tombol **Download PNG**, dan tombol **Kirim Bukti ke Admin via WhatsApp**.

### Admin (URL Tersembunyi)
- URL Panel Admin disembunyikan (tidak ada link/tombol di halaman publik, diblokir di `robots.txt` & `X-Robots-Tag: noindex`): **`/ops-emerald`**
- Default akun lokal (wajib diubah via env var di produksi):
  - Username: `admin`
  - Password: `emerald-admin-2026`
- Fitur Panel Admin:
  1. **Validasi Pesanan Masuk (Full CRUD)**: tambah reservasi manual, edit detail, hapus, cek bukti transfer (zoom), konfirmasi/batalkan pesanan, tombol **Reminder Hari-H WA** & **Ucapan Terima Kasih WA** (otomatis nonaktif permanen setelah dikirim).
  2. **Ringkasan Menu Dapur (Besok)**: default tanggal besok (WIB), filter **nama pelanggan**, **Makanan dan Minuman dipisah**, total agregat per menu, cetak & salin ke WA dapur.
  3. **Kelola Kelompok Tempat**: tambah/edit/hapus foto tempat, nama, keterangan, dan jumlah kursi.
  4. **Kelola Buku Menu (Gambar & PDF), Poster Diskon Khusus & Daftar Item Menu** (tampil langsung gambar maupun PDF inline).
  5. **Backup Harian 2× Sehari ke Google Sheets & Jam Operasional**:
     - Sistem otomatis **tutup pukul 22:00 – 05:00 WIB** (semua endpoint reservasi & upload bukti diblokir `403`) dan buka kembali pukul **05:00 WIB**.
     - Backup otomatis berjalan **2× sehari pukul 12:00 WIB dan 22:00 WIB** (`Asia/Jakarta`) via **Vercel Schedules** (`vercel.json`).
     - Template Google Apps Script v2 membuat 3 tab rapi: **`Ringkasan`** (dashboard KPI berumus), **`Data_Reservasi`** (auto-filter, warna status, hyperlink bukti TF, merge riwayat tanpa duplikat), dan **`Riwayat_Backup`**.
     - Tersedia tombol **Export Excel (.xls)** berdesain rapi, **Export CSV**, dan **Backup Sekarang ke Sheets**.
  6. **Master Akses (RBAC)**: kelola semua akun admin (Master Admin & Admin Operasional), reset password (hash `scrypt`), aktif/nonaktif, dan hak akses per menu.

---

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Buka:
- Pelanggan: `http://localhost:3000`
- Admin (tersembunyi): `http://localhost:3000/ops-emerald`

> Tanpa `DATABASE_URL` dan `BLOB_READ_WRITE_TOKEN`, mode lokal otomatis menggunakan `.local-data/db.json` dan `public/uploads/` lengkap dengan data demo.

---

## Deploy ke Vercel (Production)

1. Push repo ini ke GitHub dan import di **Vercel**.
2. Di Vercel Dashboard → **Storage / Marketplace**:
   - Tambahkan **Neon Postgres** (otomatis mengisi `DATABASE_URL`).
   - Tambahkan **Vercel Blob** (otomatis mengisi `BLOB_READ_WRITE_TOKEN`).
3. Di Vercel Dashboard → **Environment Variables**, atur:
   - `ADMIN_USERNAME`
   - `ADMIN_PASSWORD`
   - `SESSION_SECRET` (string acak min. 32 karakter)
   - `CRON_SECRET` (string acak min. 16 karakter untuk mengamankan endpoint backup otomatis `/api/schedules/daily-backup`)
   - `GOOGLE_SHEETS_WEBHOOK_URL` (opsional, juga dapat diisi langsung dari Panel Admin)
   - `GOOGLE_SHEETS_BACKUP_SECRET` (opsional)
4. Deploy! `vercel.json` sudah mengonfigurasi jadwal backup otomatis harian **22:00 WIB** (`Asia/Jakarta`) menggunakan **Vercel Schedules** (`@vercel/schedules`).

## Cara Menghubungkan Google Sheets (Backup Otomatis Jam 22:00 WIB)

1. Buat Google Spreadsheet baru.
2. Buka menu **Extensions → Apps Script**.
3. Hapus kode lama lalu tempel kode dari Panel Admin → tab **Backup & Atur → Kode Google Apps Script**.
4. Klik **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Salin **Web app URL** (`https://script.google.com/macros/s/.../exec`).
6. Tempel URL tersebut di Panel Admin → **Backup & Atur → URL Google Apps Script Web App**, lalu klik **Simpan Pengaturan**.
7. Uji dengan tombol **Backup Sekarang ke Sheets**.
