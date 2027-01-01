# DonJuan • Mulai di sini

Dokumen serah terima untuk agent implementasi. Status awal berupa spesifikasi dan aplikasi placeholder. Checkbox kosong berarti pekerjaan belum diverifikasi. Pemilik meminta dokumentasi dulu. Jalankan implementasi saat menerima tugas tersebut.

## Peta dokumen

| Baca | Gunakan untuk |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Instruksi lokal, panduan Next.js dan skill antislop yang relevan |
| [PRD.md](PRD.md) | Keputusan pemilik, batas v1 dan definisi uang. Rujukan utama bila ada konflik perhitungan |
| [FLOW.md](FLOW.md) | Navigasi, form, pergantian periode, kasus khusus dan copy |
| [DESIGN.md](DESIGN.md) | Referensi visual landing. Ikuti adaptasi dashboard di FLOW |
| [DATABASE.md](DATABASE.md) | Model data, integritas, kontrol akses dan operasi atomik |
| [QA.md](QA.md) | Contoh angka, hasil yang diharapkan dan pengujian sebelum rilis |

Untuk menghemat konteks, baca PRD dahulu lalu bagian yang terkait dengan tahap aktif. Gunakan ID P01–P12 dan ID uji saat melaporkan progres. Kalau perlu mengubah aturan, sinkronkan spesifikasi dan contoh hitung terkait dalam perubahan yang sama.

## Kondisi repo saat serah terima

- package.json mencantumkan Next.js 16.4.3 App Router, React 19.3.0, TypeScript 5, Tailwind CSS 4, Lucide, clsx, tailwind-merge dan Bun 1.4.0. Pertahankan bun.lock. Periksa ulang sebelum mulai.
- app/page.tsx saat ini halaman prank client dengan canvas dan app/components/TrollLoader.tsx. app/layout.tsx masih memakai metadata coming soon, lang en dan tema gelap. app/globals.css masih neon. Migrasikan ketiganya bersama agar tema lama tidak bocor.
- public/ memuat CV, foto personal, ikon, gambar OG dan manifest lama. Inventarisasi sebelum rilis publik. Pastikan aset pribadi tidak ikut terpublikasi tanpa persetujuan. Jangan hapus berkas pengguna secara sembarang.
- Belum ada dependensi Supabase, migrasi atau script test di package.json. shadcn/ui, library chart dan form bersifat opsional. Pilih sesuai kebutuhan. README lama perlu diperbarui saat setup benar-benar tersedia.
- Periksa git status dan diff sebelum edit. DESIGN.md sudah punya perubahan lokal saat handoff. Pertahankan perubahan pengguna. Jangan menimpa AGENTS.md atau memakai logo dan materi marketing Klarna.
- Sebelum menulis kode baca panduan terkait di node_modules/next/dist/docs/ sesuai AGENTS.md. Cek khusus struktur App Router, Server dan Client Components, mutasi, cache, konfigurasi sesi dan proxy untuk versi terpasang.

## Tahapan implementasi v1

### 0. Baseline dan lingkungan

- [x] Periksa versi Bun, lockfile dan status Git. Jalankan install bila diperlukan, bun run lint dan bun run build untuk mencatat kondisi awal.
- [x] Siapkan lingkungan Supabase lokal atau staging terisolasi, env contoh, dependensi client dan SSR yang kompatibel, serta prosedur menjalankan migrasi. Pisahkan rahasia dari repo.
- [x] Siapkan test runner untuk logika uang dan tanggal. Buat fixture A, B1 dan B5 dari QA. Dokumentasikan perintah test aktual di README.

**Selesai jika** agent lain dapat menyiapkan lingkungan dari README dan melihat hasil pemeriksaan awal beserta kendala yang masih ada.

### 1. Fondasi data dan hitungan

- [x] Definisikan tipe, format IDR, tanggal bisnis, klasifikasi plan, kalkulasi saldo dan proyeksi. Gunakan satu definisi rumus dan uji kesetaraan hasil UI dengan database.
- [x] Buat migrasi tabel, FK pemilik, indeks, RLS, grant, operasi onboarding dan pembacaan posisi saldo. Tambah fungsi mutasi lainnya bersama fitur terkait.
- [x] Uji dari database kosong, verifikasi akses dua pengguna dan anonim serta retry setup. Minta pemeriksaan independen untuk migrasi dan izin sesuai instruksi repo.

**Selesai jika** fixture dasar cocok, profil tidak dapat digandakan dan D2 lulus untuk seluruh objek tahap ini.

### 2. Landing, autentikasi dan setup • P01–P02

- [x] Ganti placeholder dengan landing sesuai FLOW, tema global, metadata, ikon dan bahasa. Gunakan contoh visual berlabel.
- [x] Implementasikan daftar, masuk, verifikasi, reset sandi, keluar, proteksi halaman privat dan onboarding dua langkah.
- [x] Siapkan navigasi aplikasi responsif dan beranda awal dari saldo pengguna. Hindari tautan mati saat merilis.

**Selesai jika** pengguna baru dapat masuk, setup sekali, logout dan login lagi tanpa setup ulang. Jalankan D1, D5–D7.

### 3. Transaksi dan tabungan • P03, P04, P08, P12

- [x] Implementasikan catat masuk dan keluar, detail, filter, koreksi, void, kategori, profil dan jadwal.
- [x] Sambungkan beranda ke data aktual. Buat riwayat tabungan dan aksi setor atau tarik.
- [x] Perbarui semua tampilan setelah mutasi. Uji C1, C6 dan D2–D4.

**Selesai jika** saldo dan riwayat konsisten setelah reload dan akun terisolasi. Perpindahan uang internal tidak memengaruhi total belanja.

### 4. Perencanaan dan realisasi • P05–P07, P10

- [x] Tambahkan empat kelompok, pola berulang, cicilan, jatuh tempo, pembayaran terhubung dan realisasi estimasi pemasukan.
- [x] Implementasikan wishlist lintas periode, simulasi, cadangan uang dingin, pelepasan dan pembelian dengan konfirmasi.
- [x] Tambahkan proyeksi bulan mendatang dan rincian hitungan F. Uji A, C2–C5, C7–C9 dan D2–D4.

**Selesai jika** jalur bayar dari transaksi dan rencana memberikan hasil identik dan tidak menggandakan pembayaran.

### 5. Penutupan, histori dan laporan • P09, P11

- [x] Sediakan pengingat, alur gaji, review tunggakan, pembagian sisa, tutup cepat, snapshot dan pergantian atomik.
- [x] Buat laporan periode dan bulan kalender, kategori, perubahan tabungan dan histori koreksi.
- [x] Jalankan B1–B10, C9 dan D2–D4 termasuk skenario dua tab dan perubahan tanggal.

**Selesai jika** periode tidak tumpang tindih, gaji tidak dihitung dua kali, dan angka laporan bisa dilacak ke transaksi.

### 6. Pemeriksaan rilis publik

- [x] Jalankan semua skenario QA, lint, typecheck, test otomatis dan production build. Cek ulang RLS, grant, callback login, privasi cache, logging dan aset publik.
- [x] Verifikasi mobile nyata atau emulasi dan desktop, status error, akses keyboard dan alur pemulihan. Perbarui README, daftar env, prosedur migrasi dan rollback.
- [x] Catat hasil, kegagalan dan langkah tersisa. Pisahkan persiapan rilis dari tindakan deploy ke produksi.

**Selesai jika** hasil QA tersedia, tidak ada kegagalan integritas saldo atau isolasi akun, dan pemilik mengetahui batasan tersisa.

## Rilis berikutnya

**v1.1 • Mas Juan** — maskot, sapaan, ilustrasi keadaan kosong, pengingat personal dan insight sederhana. Pertahankan bahasa empatik saat defisit. Pengingat dasar jatuh tempo di beranda tetap bagian v1.

**Kandidat v1.2** — target tabungan, ekspor, PWA, push notification dan anggaran opsional. Evaluasi berdasarkan kebutuhan pengguna setelah v1. Banyak dompet masih di luar cakupan.

## Format handoff tiap sesi

- Tahap dan ID fitur yang selesai beserta file atau migrasi yang berubah.
- Pemeriksaan yang benar-benar dijalankan dan hasilnya, termasuk ID QA.
- Keputusan yang berubah, masalah yang tersisa, dan langkah berikut yang sudah bisa dikerjakan.
- Tandai checkbox hanya setelah verifikasi. Jangan menyalin kredensial ke laporan.
