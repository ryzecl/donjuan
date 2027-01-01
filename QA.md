# DonJuan • Skenario penerimaan v1

Gunakan akun sintetis di lingkungan uji. Setiap skenario berdiri sendiri kecuali disebut berurutan. Semua nominal di tabel dalam rupiah. Bekukan jam lokal untuk pengujian tanggal. Arti S, D, R, H, F dan T mengikuti [PRD.md](PRD.md).

## A. Rekonsiliasi end-to-end

Jalankan berurutan di satu akun. Periksa angka setelah reload, di beranda dan detail. Setiap baris harus memenuhi S = F + R + T.

| Langkah | S | D | R | H | F | T |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Setup termasuk tabungan | 3500000 | 500000 | 0 | 0 | 3000000 | 500000 |
| Rencanakan UKT 1500000 dan paylater 500000 | 3500000 | 500000 | 2000000 | 0 | 1000000 | 500000 |
| Bayar paylater sesuai estimasi | 3000000 | 500000 | 1500000 | 0 | 1000000 | 500000 |
| Belanja harian 700000 | 2300000 | 500000 | 1500000 | 0 | 300000 | 500000 |
| Masukkan mic 750000 tanpa tabungan | 2300000 | 500000 | 2250000 | 0 | -450000 | 500000 |
| Setujui cadangan 450000 | 2300000 | 500000 | 2250000 | 450000 | 0 | 50000 |
| Beli mic aktual 700000, konfirmasi tarik 400000 | 1600000 | 100000 | 1500000 | 0 | 0 | 100000 |
| Bayar UKT | 100000 | 100000 | 0 | 0 | 0 | 100000 |

Laporan akhir harus menunjukkan 4 pengeluaran sejumlah 3400000, pemasukan nol dan perubahan tabungan −400000. Saldo awal tidak termasuk pendapatan.

## B. Periode dan waktu

| ID | Langkah | Hasil |
| --- | --- | --- |
| B1 | Tutup 25 Feb. Posisi 24 Feb S 800000, D 0. Bawa utang 200000 dan Needs 65000, lepas Wish 350000. Tabung 300000 dan terima gaji 4500000 | Bisa dibagi 535000, spare 235000, S baru 5300000, D 300000, R 265000, F 4735000 sebelum rencana baru. Hanya satu income |
| B2 | Ulang B1 dengan gaji sudah tersimpan tanggal 25 | Hasil identik, gaji tidak muncul di laporan periode lama |
| B3 | Ulang B1 dengan Tutup cepat | D 0, F 5035000, tanpa setoran atau pemasukan spare |
| B4 | S 100000, D 0, bawa utang 150000 | Tidak bisa setor, F −50000 tanpa pemasukan baru. Utang tetap terlihat satu kali setelah dua penutupan |
| B5 | Anchor 31 Jan 2027 dan 2028 | Berikutnya 28 Feb 2027 atau 29 Feb 2028, kemudian 31 Mar |
| B6 | Jadwal 25 Feb, gaji masuk 23 Feb dan pilih Mulai hari ini | Lama berakhir 22 Feb inklusif, baru mulai 23 Feb, jadwal berikut 25 Mar |
| B7 | Lewati pengingat 25 Feb, terima freelance 26 Feb, mulai manual 27 Feb | Tidak ada auto-reset, transaksi tanggal 26 tetap di periode lama. Tidak ada celah |
| B8 | Mode fleksibel melewati akhir tahun, terima bonus dan dua pemasukan lain | Periode tetap aktif. Cakupan estimasi terlihat. Penutupan kedua di hari sama ditolak |
| B9 | Periode 25 Jan–24 Feb. Catat 10000 pada 31 Jan, 20000 pada 24 Feb, 30000 pada 25 Feb | Total periode pertama 30000, kalender Feb 50000. Tanggal lokal tetap sama setelah reload |
| B10 | Catat pengeluaran hari ini sebelum tutup, lalu koreksi transaksi periode lama | Setoran tidak boleh menyebabkan saldo aktif negatif. Laporan aktual diperbarui, snapshot dan setoran lama tetap. Koreksi tidak valid ditolak utuh |

## C. Transaksi, rencana dan tabungan

- **C1** Setup 0 berhasil. Tolak saldo negatif, tabungan awal melebihi saldo, transaksi nol, pecahan, string kosong dan tanggal aktual di masa depan. Uji pemisah ribuan dan nominal panjang.
- **C2** Simpan face wash 65000 lalu bayar 59000 dari form keluar. F naik 6000. Koreksi jadi 60000, F turun 1000. Hapus pembayaran, plan kembali terbuka dan saldo kembali seperti sebelum bayar.
- **C3** Cicilan 3000000, 6 kali, 2 lunas sebelum setup. Tersisa 2000000, periode berikutnya hanya 500000 jika mencakup satu jatuh tempo. Bayar satu kali, sisa 1500000. Uji 100000 dibagi tiga menjadi 33333, 33333 dan 33334.
- **C4** Buat subscription tanggal 31 dan UKT enam bulanan. Buka ulang bulan mendatang berkali-kali. Tidak ada duplikat atau transaksi aktual. Hentikan subscription, histori dan tunggakan tetap ada.
- **C5** Wish tanpa alokasi tidak masuk R. Batal dialog tidak menarik dana. Nonaktifkan Wish setelah reservasi, H berkurang dan T pulih. Dua Wish tidak boleh memakai cadangan yang sama. Harga naik membutuhkan konfirmasi tambahan.
- **C6** Setor 100000 lalu tarik 40000. S tetap, D naik bersih 60000, pemasukan dan belanja nol. Tolak penarikan melebihi T atau setoran melebihi F.
- **C7** Estimasi saldo awal 500000, gaji 3500000, rencana 3185000 menghasilkan proyeksi 815000. Tambah mic 750000 menjadi 65000. Proyeksi tidak mengubah saldo aktual. Realisasi gaji 3400000 menggantikan estimasi tepat sekali.
- **C8** Bayar tagihan sebelum jatuh tempo, batalkan rencana lain, arsipkan kategori dan cari transaksi berdasarkan tujuan. Tagihan lunas hilang dari proyeksi, histori kategori tetap terbaca.
- **C9** Simulasikan gagal setelah penarikan pembelian sebelum transaksi tersimpan. Tidak boleh ada penarikan, pembayaran, atau perubahan cadangan parsial. Ulangi untuk kegagalan saat menutup periode.

## D. Akun, konsistensi dan pengalaman pakai

| ID | Verifikasi |
| --- | --- |
| D1 | Daftar, email verifikasi bila aktif, masuk, pemulihan sandi, tautan kedaluwarsa, keluar, sesi habis, kembali lewat navigasi browser. Halaman privat tidak membocorkan data |
| D2 | Akun A dan B dengan data berbeda. Uji baca, ubah, hapus, tautan FK, laporan, RPC dan akses tabel langsung pada data akun lain. Semua ditolak atau kosong. Anonim tidak bisa membaca data privat |
| D3 | Klik bayar dua kali, retry setelah respons hilang, lalu bayar dari dua tab dengan ID berbeda. Hasil tetap satu transaksi. Uji juga onboarding, tutup periode dan setoran |
| D4 | Ubah saldo di tab lain saat dialog tutup terbuka. Konfirmasi lama meminta review baru. Request ID sama dengan isi berbeda ditolak |
| D5 | Cek 320, 375, 768 dan 1440px, keyboard, zoom, fokus dialog, tombol kembali, safe area, input nominal, status tanpa warna serta teks rupiah panjang. Tidak ada konten tertutup |
| D6 | Cek loading, kosong, offline, error server, retry, refresh dan logout lalu login akun berbeda. Tidak ada data demo di akun baru, angka kedaluwarsa antar akun atau aksi palsu |
| D7 | Periksa landing, title, bahasa Indonesia, ikon, manifest dan preview sosial. Tidak ada prank, identitas personal lama atau klaim fitur masa depan |

## Bukti penyelesaian

Otomatiskan hitungan A–C sebagai unit test dan integrasi database sesuai kebutuhan. Jalankan D2–D4 pada database uji dengan sesi pengguna biasa. Uji alur utama di browser dari setup sampai laporan dan simpan hasil per ukuran layar. Catat per ID status lulus, gagal atau belum diuji, perintah, lingkungan dan alasan bila terhambat. Jangan menyatakan fitur selesai berdasarkan lint saja.

## Verifikasi perbaikan audit

| Area | Bukti lokal | Batas pengujian |
| --- | --- | --- |
| A, C3, D2–D4 | Lima migrasi dan `supabase/tests/01_verify_schema_rls_and_qa.sql` lulus di PostgreSQL 18 sementara dengan tabel auth.users dan fungsi auth.uid() simulasi | Belum menguji sesi Auth sungguhan atau dua tab secara bersamaan |
| B1, B2 dan gaji terlambat | `supabase/tests/02_close_salary.sql` lulus dengan saldo Rp500.000, gaji Rp4.500.000, tunggakan Rp500.000 dan UKT Rp2.000.000. F akhir Rp2.500.000. Retry menghasilkan satu transaksi gaji | Uji SQL memanggil RPC langsung. Pemilihan keputusan di form diuji terpisah lewat `tests/finance/close-preview.test.ts` |
| Privasi gaji | `tests/finance/salary-privacy.test.ts` memeriksa kode pengirim dan penerima draf | Draf berlaku selama navigasi dalam aplikasi dan hilang saat refresh. Uji URL dan histori browser dengan akun staging |
| D5 | Edge headless menguji fungsi fokus dengan dialog sintetis. Fokus awal, Tab, Shift+Tab, pemindahan fokus dari luar dan pengembalian fokus lulus | Uji lagi setiap modal nyata dengan keyboard dan pembaca layar |
| D6 dan laporan | `tests/supabase/pagination.test.ts` mencakup batas respons, jumlah tepat dan kegagalan saat membaca halaman berikutnya | Uji respons PostgREST asli dan tombol coba lagi pada akun staging |

### Langkah manual tersisa di staging

1. Buat lebih dari 100 transaksi dan entri tabungan. Pindah halaman, uji filter transaksi, lalu cocokkan jumlah total dengan laporan. Untuk tren 12 bulan, pakai data melebihi batas satu respons API dan cocokkan setiap bulan.
2. Simulasikan query yang gagal di beranda, transaksi, laporan, tabungan dan penutupan. Pastikan ada pesan serta tombol muat ulang, tanpa detail SQL. Penutupan tidak boleh bisa dikirim saat data belum lengkap.
3. Pilih estimasi gaji yang sudah lewat, mulai periode dari form transaksi dan ubah tanggal berikutnya. Periksa F terhadap rencana di awal periode, sehari sebelum batas akhir dan tepat di batas akhir. Sesudah konfirmasi, bandingkan dengan beranda dan cek hanya ada satu gaji.
4. Jalankan D1–D7 dengan akun staging. Catat hasil verifikasi browser, callback email, sesi, isolasi akun, layout privat dan kegagalan jaringan sebelum menyatakan siap rilis.
