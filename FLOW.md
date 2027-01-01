# DonJuan • Alur pengguna dan layar v1

Pakai istilah dan rumus [PRD.md](PRD.md). Path berikut adalah usulan kontrak navigasi. Semua halaman privat memerlukan sesi dan onboarding selesai, kecuali halaman onboarding itu sendiri.

## Navigasi

| URL | Tugas utama |
| --- | --- |
| / | Kenali produk, lihat contoh, daftar atau masuk |
| /daftar, /masuk, /lupa-sandi, /atur-sandi | Akses akun dengan email dan sandi |
| /mulai | Setup pertama, lanjutkan bila terputus |
| /beranda | Periksa sisa uang, jatuh tempo, transaksi terkini dan pengingat periode |
| /transaksi | Cari, filter tanggal, jenis, kategori atau sumber, buka detail dan koreksi |
| /rencana | Pilih periode atau bulan, kelompok, status, estimasi pemasukan, tambah atau bayar |
| /rencana/[id] | Detail item, pembayaran, cadangan, jadwal terkait dan sisa cicilan |
| /tabungan | Lihat total, cadangan, jumlah tersedia dan riwayat pergerakan |
| /periode/tutup | Review, alokasi sisa, pratinjau dan konfirmasi |
| /laporan | Ringkasan kalender atau periode, termasuk periode lama |
| /pengaturan | Profil, periode, kategori dan keluar |

Mobile memakai Beranda, Transaksi, tombol tambah, Rencana dan Tabungan. Laporan dapat dibuka dari beranda, pengaturan dari avatar. Desktop menampilkan tautan yang sama di sidebar termasuk laporan. Tombol tambah membuka pilihan Uang masuk, Uang keluar, Rencana dan Wish. Kembali dari detail mempertahankan filter dan posisi daftar.

## 1. Pengunjung sampai pencatatan pertama

1. Landing menampilkan wordmark **donjuan.**, tagline **Taklukkan godaan, selamatkan tabungan.** dan kepanjangan **Don't Just Use All Now**. Perlihatkan satu contoh nyata dengan label “Contoh” tentang tagihan dan wishlist. Tombol Daftar dan Masuk menuju form aktif. Hilangkan elemen belanja, testimoni dan QR referensi yang tidak relevan.
2. Pendaftaran meminta email, sandi dan konfirmasi sandi. Tangani verifikasi email sesuai konfigurasi Supabase, kirim ulang dan tautan kedaluwarsa. Pemulihan sandi memberi respons umum, menyediakan alur kembali ke form sandi baru. Setelah login arahkan ke setup atau beranda. Setelah keluar, halaman privat tak boleh menampilkan data lama.
3. Langkah pertama meminta saldo saat ini, termasuk uang dingin. Tabungan awal default nol. Tampilkan saldo aktif hasil pengurangan. Cegah tabungan melebihi saldo.
4. Langkah kedua menawarkan Awal bulan, Tanggal gajian (1–31), atau Fleksibel. Tampilkan zona waktu dan contoh tanggal berikutnya. Mulai pencatatan hari ini. Simpan semua secara atomik. Bila gagal, pertahankan isian dan coba lagi tanpa menggandakan saldo.
5. Beranda pertama menjelaskan “Belum ada transaksi. Catat uang masuk atau keluar pertamamu.” Jangan mengisi data demo ke akun baru.

## 2. Catat dalam beberapa langkah

- **Masuk** — nominal, sumber (Gaji, Freelance, Uang saku, Hadiah, Pengembalian utang, Lainnya), tanggal default hari ini, catatan opsional dan pilihan cocokkan estimasi. Hanya Gaji menawarkan memulai periode. Pemasukan lain tidak memicu reset.
- **Keluar** — nominal, kategori, tujuan singkat, tanggal, pilihan hubungkan ke rencana terbuka. Memilih rencana mengisi nilai awal dan memperlihatkan dampaknya. Gunakan jalur pembayaran yang sama dengan halaman rencana.
- **Validasi** — nominal positif bulat, tampilkan pemisah ribuan saat mengetik. Tanggal aktual dari awal pencatatan hingga hari ini. Arahkan tanggal mendatang ke rencana. Simpan sekali, lalu perbarui semua angka terkait. Jika jaringan putus setelah kirim, ambil status operasi sebelum mengulang.
- **Koreksi** — detail menampilkan nilai lama dan baru. Edit nominal pembayaran mempertahankan hubungan dan menghitung ulang penarikan yang terkait. Jika butuh tambahan tabungan, minta persetujuan baru. Hapus pembayaran mengembalikan item ke status terbuka dan membalik penarikan terkait. Jika cadangan lama tidak berlaku lagi, buka tanpa cadangan. Hapus realisasi pemasukan membuka estimasi asal. Lihat kebijakan koreksi histori di bawah.

## 3. Rencana, jadwal dan pembayaran

Pilih kelompok, nama, estimasi, kategori, target dan pola. Sembunyikan field yang tidak relevan. Gunakan tanggal pasti untuk jadwal berulang. Untuk Needs atau Wish tanpa tanggal pasti, simpan bulan target dengan tanggal acuan hari pertama bulan itu, atau tanggal mulai periode jika memilih periode aktif. Tampilkan label bulan atau periode tanpa membuat jatuh tempo palsu. Item yang ditambahkan untuk bulan berjalan setelah tanggal acuan lewat masuk periode aktif.

**Berulang** — pilih tanggal pertama, interval bulan (1, 2, 6, 12 atau lainnya) dan akhir opsional. Pertahankan hari asal untuk bulan pendek. Mengubah jadwal menawarkan satu kejadian atau kejadian ini dan berikutnya. Menghentikan jadwal membatalkan kejadian mendatang yang belum dibayar, mempertahankan histori dan tunggakan. Jadwal tidak membuat transaksi aktual otomatis.

**Cicilan** — masukkan total kewajiban termasuk biaya, tenor, tanggal pertama, berapa cicilan sudah dibayar sebelum memakai aplikasi dan nominal per cicilan. Bagi rata dalam rupiah, taruh sisa pembulatan di item terakhir. Izinkan nominal berbeda per item dengan validasi jumlah tepat sama dengan total. Tandai cicilan lama lunas sebelum pencatatan tanpa mengurangi saldo awal. Tampilkan jumlah lunas, total tenor, sisa kewajiban dari item terbuka, dan tanggal berikutnya. Untuk perubahan biaya, revisi jadwal dan total sebelum melunasi nominal berbeda.

**Bayar** — pilih item, periksa estimasi, isi nominal aktual dan tanggal, tinjau tabungan yang dipakai, konfirmasi. Satu item lunas menghasilkan satu transaksi. Bila dibayar lebih awal, keluarkan dari proyeksi target. Bila terlambat, catat pembayaran pada tanggal aktual. Batalkan rencana terbuka dengan konfirmasi dan lepaskan cadangannya. Jangan menghapus histori pembelian untuk menghapus wishlist.

## 4. Simulasi Wishes dan uang dingin

1. Simpan nama, harga dan kategori. Default tidak masuk perhitungan. Daftar tetap tersedia antarperiode.
2. Pilih periode target dan aktifkan “Masukkan ke estimasi”. Perlihatkan F sebelum dan sesudah secara langsung. Simulasi lokal bisa dibatalkan tanpa menulis apa pun.
3. Bila kekurangan, tawarkan tetap defisit, kembali ke wishlist, atau gunakan uang dingin untuk periode aktif. Usulkan kekurangan item maksimal sebesar harga dan T. Jika T kurang, perlihatkan defisit tersisa. Jangan menutup defisit lama secara diam-diam.
4. Konfirmasi pertama menyebut harga, bagian dari tabungan dan sisa T. Simpan cadangan H. D dan S tetap. Menonaktifkan atau menurunkan harga melepaskan cadangan yang berlebih. Menaikkan cadangan perlu persetujuan ulang.
5. Saat beli, tampilkan nominal aktual dan penarikan persisnya. Default penarikan sebesar kekurangan harga aktual setelah memperhitungkan uang bebas sebelum item ini, maksimal cadangan item. Jika masih kurang tawarkan persetujuan tambahan atau batal. Konfirmasi pembelian mencatat pengeluaran dan penarikan sekaligus, lalu melepas seluruh cadangan item. Kegagalan harus membatalkan semuanya.

**Tabungan manual** — pilih Setor atau Tarik, nominal, catatan opsional. Tampilkan saldo aktif dan uang dingin sebelum serta sesudah. Tampilkan alasan jika batas terlampaui dan tautan ke rencana yang menahan dana. Tarik tidak dicatat sebagai pemasukan.

## 5. Batas periode dan gaji

Gunakan rentang tanggal lokal dengan awal inklusif dan akhir eksklusif. Di UI tampilkan tanggal terakhir yang tercakup. Satu hari masuk tepat satu periode. Default v1 setiap pergantian efektif hari ini. Jangan membuat dua periode mulai di hari yang sama.

| Mode | Jadwal yang disarankan |
| --- | --- |
| Awal bulan | Tanggal 1 berikutnya |
| Tanggal gajian | Tanggal pilihan berikutnya, gunakan hari terakhir bila bulan lebih pendek |
| Fleksibel | Tidak ada batas terjadwal. Selalu tersedia aksi manual |

Jadwal memunculkan pengingat di beranda. Tanpa konfirmasi, periode tetap aktif dan mencakup hari ini. Untuk menentukan R, gunakan batas proyeksi terjadwal atau besok jika jadwal sudah lewat. Mode fleksibel memakai akhir bulan berjalan sebagai cakupan estimasi default dan menampilkan batas itu. Perpanjang saat bulan berubah. Tampilkan tunggakan terbuka sekali, walau melintasi banyak periode.

Saat gaji masuk lebih awal, tawarkan **Mulai hari ini** atau **Catat saja**. Jika pengguna memulai lebih awal untuk jadwal 25 Februari pada 23 Februari, jadwal berikutnya 25 Maret. Gunakan bulan jadwal yang digantikan sebagai acuan, lewati tanggal yang telah lewat. Tampilkan tanggal berikutnya agar bisa diubah. Bila memilih Catat saja, pemasukan mengikuti tanggal penerimaan aktual di periode lama. Jelaskan bahwa nominalnya ikut sisa periode lama. Gaji yang sudah dicatat tidak perlu dimasukkan ulang.

### Urutan tutup periode

1. Pilih tanggal mulai hari ini. Jika dimulai dari form gaji, tahan gaji sebagai draf sampai konfirmasi. Batal kembali ke form dengan pilihan simpan tanpa pergantian. Transaksi yang sudah ada hari ini ikut periode baru, termasuk gaji yang sudah disimpan.
2. Tampilkan ringkasan hingga kemarin. Tinjau item terbuka yang menjadi tanggungan periode lama. Bawa Wajib dan Subscription, tawarkan bawa atau batalkan Needs (default bawa), kembalikan Wishes ke daftar dan lepaskan cadangan (opsi bawa dengan tinjau ulang). Estimasi pemasukan yang belum diterima boleh dijadwalkan ulang atau dibatalkan. Pertahankan tanggal asli tunggakan. Item mendatang tetap pada jadwalnya.
3. Hitung ulang sisa yang bisa dibagi dari posisi akhir kemarin setelah keputusan di atas. Kurangi tabungan dan tanggungan lama yang dibawa dari saldo aktual lama. Jangan kurangi tagihan baru dua kali. Batasi setoran juga dengan saldo aktif yang masih tersedia setelah transaksi hari ini. Jika negatif, tampilkan kekurangan, nonaktifkan setoran dan tetap izinkan lanjut.
4. Pilih Bawa semua, Tabung semua atau Bagi. Sediakan input nominal selain slider. Tutup cepat memakai default review dan setoran nol, tetap memperlihatkan ringkasan sebelum konfirmasi.
5. Tampilkan saldo awal periode baru, gaji bila ada, setoran, tagihan baru dan F sesudahnya. Simpan penutupan, keputusan, periode baru, setoran pada awal periode baru dan gaji opsional dalam satu operasi. Jika data berubah selama review, hitung ulang dan minta konfirmasi kembali.
6. Buka beranda periode baru. Sisa otomatis terbawa lewat saldo kumulatif. Penutupan tidak menciptakan transaksi pemasukan spare.

**Koreksi histori** — tampilkan dampak sebelum edit atau hapus pada periode tertutup. Hitung ulang laporan berdasarkan tanggal. Pertahankan nominal setoran penutupan yang benar-benar dipilih dan snapshot asli. Tolak koreksi yang membuat posisi saldo atau tabungan historis tidak valid. Tampilkan tanggal konflik dan tindakan yang bisa dilakukan. Jangan membuka periode baru otomatis.

## 6. Panduan tampilan

[DESIGN.md](DESIGN.md) menjelaskan referensi landing Klarna. Dashboard berikut adalah adaptasi DonJuan. Gunakan kanvas putih, teks #0B051D, pemisah #E2E2E7, bidang sekunder #F3F3F5. Pink #FFA8CD dengan teks gelap untuk satu aksi utama per layar. Gunakan tombol pil, sudut 32px untuk panel utama, dan baris sederhana untuk histori. Gunakan font sistem bila font referensi tidak tersedia atau belum berlisensi.

Di beranda dahulukan periode dan F, lalu rincian perhitungan, jatuh tempo dan aktivitas terakhir. Selaraskan digit rupiah. Pastikan nominal panjang terbaca di 320px. Sediakan target sentuh 44px, fokus keyboard jelas, label input permanen, safe area navigasi, dukungan pengurangan gerak dan status berbasis teks. Dialog menahan fokus dan mengembalikannya ketika ditutup. Tampilkan loading, kosong, gagal dengan coba lagi, dan sukses pada setiap alur data. Jangan tampilkan angka nol palsu saat data belum termuat.

Gunakan “kamu” dan bahasa santai. Saat defisit sebut nominal serta pilihan tindakan, misalnya “Kurang Rp450.000. Ubah rencana atau tinjau tabungan.” Simpan humor untuk konteks ringan. Tanpa maskot di v1.
