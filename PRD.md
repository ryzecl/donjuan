# DonJuan • Spesifikasi produk v1.0

**Don't Just Use All Now**  
*Taklukkan godaan, selamatkan tabungan.*

DonJuan membantu orang yang menyimpan uang di satu tempat menjawab pertanyaan sehari-hari. Setelah menyisihkan tabungan dan menyiapkan tagihan, berapa uang yang tersisa kalau aku beli barang ini?

## Cara memakai dokumen

Mulai dari [ROADMAP.md](ROADMAP.md) untuk urutan kerja dan kondisi repo. Dokumen ini mengatur arti angka dan batas produk. [FLOW.md](FLOW.md) menjelaskan interaksi, [DATABASE.md](DATABASE.md) memberi rancangan penyimpanan, [QA.md](QA.md) memuat hasil yang harus bisa direproduksi. Gunakan [DESIGN.md](DESIGN.md) untuk referensi visual.

**Keputusan pemilik** mencakup aplikasi publik Next.js + Supabase, landing, daftar dan masuk, satu dompet per pengguna, pencatatan sederhana, empat kelompok rencana, cicilan, pilihan spare atau tabungan, periode fleksibel, dan konfirmasi penggunaan uang dingin. Nama, kepanjangan, dan tagline di atas sudah dipilih. Wordmark **donjuan.** Tampilan bersih tanpa maskot untuk v1. Mas Juan masuk rilis berikutnya. Tidak ada kewajiban mengisi anggaran harian.

**Default implementasi yang diusulkan** mencakup detail kalender, koreksi, batas transaksi, kebijakan tutup periode, teknologi tambahan, dan struktur data di bawah. Gunakan agar pengerjaan bisa berjalan. Catat perubahan asumsi beserta dampaknya di dokumen terkait. Jangan menganggap pilihan ini sudah diuji dengan pengguna.

## Siapa yang memakai

- Karyawan yang gajinya bisa maju atau mundur perlu mengawali periode saat uang benar-benar diterima.
- Mahasiswa yang menerima uang saku ingin menyiapkan UKT, utang teman dan kebutuhan pribadi.
- Freelancer dengan beberapa pemasukan ingin menentukan sendiri kapan mengevaluasi sisa uang.

Setiap akun hanya mengelola uangnya sendiri. Semua pemindahan adalah pencatatan virtual. DonJuan tidak memindahkan dana di bank, menagih utang, atau membayar tagihan otomatis.

## Aturan hitung

Semua nominal berupa rupiah bulat. Gunakan format Indonesia. Tanggal bisnis mengikuti zona waktu pengguna, usulkan Asia/Jakarta saat onboarding dan izinkan koreksi. Semua contoh memakai data fiktif.

| Simbol | Arti pada satu titik waktu |
| --- | --- |
| S | Saldo aktual = saldo awal + pemasukan aktual − pengeluaran aktual |
| D | Uang dingin = tabungan awal + setoran − penarikan |
| A | Saldo aktif = S − D |
| R | Jumlah nominal penuh rencana keluar yang masih terbuka dan masuk hitungan periode aktif, termasuk tunggakan dan Wishes terpilih |
| H | Bagian R yang disetujui untuk dibiayai uang dingin dan masih dicadangkan |
| F | Sisa uang bebas = A − (R − H) |
| T | Tabungan yang masih bisa dipakai untuk alokasi baru = D − H |

Cek silang **S = F + R + T**. Jangan menambahkan H ke saldo aktual. Tampilkan F negatif sebagai defisit. F belum memperhitungkan biaya hidup yang belum dicatat. Hindari klaim bahwa F pasti aman dihabiskan.

- S dan D sudah mencakup periode sebelumnya. Membawa spare tidak membuat transaksi masuk. Saldo awal dan tabungan awal cukup dicatat sekali.
- S ≥ D ≥ H ≥ 0. Tolak transaksi aktual yang membuat saldo aktif negatif. Tawarkan penarikan tabungan dengan konfirmasi terpisah bila tersedia. Rencana boleh menyebabkan defisit. Beri peringatan bila belanja aktual memakai alokasi lain.
- Setoran manual dan setoran saat tutup periode dibatasi maksimum sebesar nilai positif F. Tarik manual maksimal T. Pemindahan internal tidak masuk laporan pendapatan atau belanja.
- Satu pembayaran melunasi satu item. Untuk estimasi Rp65.000 dan pembayaran Rp59.000, S turun Rp59.000, R turun Rp65.000, F naik Rp6.000. Pembayaran sebagian di luar v1. Cicilan merupakan beberapa item terpisah.
- Pisahkan kategori transaksi (misalnya Pendidikan, Hiburan, Perawatan diri) dari kelompok rencana. Laporan kategori memakai transaksi aktual. Sediakan kategori bawaan dan kategori pribadi yang bisa diarsipkan tanpa mengubah histori.

## Ruang lingkup fitur

| ID | Kemampuan | Hasil minimum |
| --- | --- | --- |
| P01 | Landing dan akun | Pengunjung memahami manfaat, bisa daftar, verifikasi bila diperlukan, masuk, pulihkan sandi, keluar dan kembali ke data sendiri |
| P02 | Onboarding | Simpan saldo awal termasuk tabungan, bagian uang dingin opsional, mode periode dan zona waktu. Bisa mulai dengan Rp0 |
| P03 | Beranda | F paling menonjol, rincian S, D, R dan H bisa diperiksa, periode aktif, jatuh tempo, aksi cepat, transaksi terkini |
| P04 | Transaksi | Catat pemasukan beserta sumber atau pengeluaran beserta kategori dan tujuan, cari, filter, edit dan hapus dengan konfirmasi |
| P05 | Rencana | Lihat dan ubah rencana per bulan atau periode, bayar dari detail atau hubungkan saat catat transaksi, lihat selisih estimasi |
| P06 | Jadwal | Pengulangan setiap N bulan, cicilan terbatas, riwayat lunas dan sisa utang, penghentian jadwal |
| P07 | Wishes | Daftar lintas bulan, pilihan ikut estimasi, simulasi langsung dan konfirmasi uang dingin |
| P08 | Tabungan | Setor, tarik, lihat riwayat serta cadangan untuk Wishes |
| P09 | Periode | Kalender, tanggal gajian atau manual, pengingat dalam aplikasi, tutup cepat atau bagi sisa, riwayat |
| P10 | Proyeksi | Estimasi pemasukan dan pengeluaran periode mendatang, realisasi pemasukan satu kali |
| P11 | Laporan | Pilih periode atau bulan kalender, lihat total masuk, keluar, selisih, rincian kategori, perubahan tabungan dan saldo akhir |
| P12 | Pengaturan | Profil, kategori, jadwal periode dan keluar akun. Perubahan jadwal berlaku ke depan |

## Kelompok dan prioritas

| Kelompok | Contoh | Aturan |
| --- | --- | --- |
| Wajib | Paylater, utang teman, UKT, pajak motor | Masuk otomatis. Wajib punya jatuh tempo. Sekali, berulang atau cicilan |
| Subscription | AGY CLI Rp85.000, Spotify | Masuk otomatis. Default setiap bulan, bisa sekali. Tampilkan jatuh tempo |
| Needs | Face wash, deodorant | Masuk otomatis pada bulan atau periode target. Tanggal persis opsional. Sekali atau berulang |
| Wishes | Parfum, mic | Default tanpa alokasi. Satu keinginan hanya boleh punya satu alokasi terbuka. Setelah dibeli masuk histori |

Tanggal jatuh tempo tetap mengikuti kalender walau periode berpindah. Prioritaskan yang terlambat lalu yang paling dekat. Tampilkan teks terlambat, hari ini, besok atau jumlah hari. Item tanpa tanggal pasti tidak diberi status terlambat.

## Proyeksi dan laporan

Untuk bulan mendatang, mulai dari estimasi saldo aktif awal yang dapat diedit, tambahkan estimasi pemasukan lalu kurangi pengeluaran terpilih yang dibebankan ke uang aktif. Tampilkan asumsi saldo awal secara eksplisit. Default awal boleh memakai sisa proyeksi periode tepat sebelumnya jika tersedia, atau minta pengguna mengisi. Jangan menebak gaji atau menyalin saldo hari ini ke setiap bulan.

Untuk periode berjalan, proyeksi akhir = F + estimasi pemasukan yang masih terbuka di periode itu. Saat gaji direalisasikan hilangkan estimasi terkait dan gunakan nominal aktual sekali. Jangan menambahkan pemasukan proyeksi ke S atau F. Untuk v1, pembiayaan Wishes dari tabungan hanya bisa dikonfirmasi saat alokasi masuk periode aktif. Simulasi masa depan tidak mengunci tabungan.

Laporan aktual menghitung transaksi berdasarkan tanggal lokal dan batas periode. Tampilkan saldo awal dan akhir sebagai posisi, bukan arus uang. Bedakan tabungan bersih dari selisih pemasukan dan pengeluaran. Tampilkan Rp0 dan keterangan bila belum ada data. Untuk histori, tampilkan angka hasil koreksi terbaru dan bedakan dari ringkasan asli saat penutupan.

## Di luar v1

Anggaran harian, banyak dompet, sinkronisasi bank, transfer antar pengguna, target tabungan, ekspor, PWA, push notification, AI dan maskot. Jangan membuat menu kosong untuk fitur ini.
