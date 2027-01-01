# Penilaian Dampak Pelindungan Data Pribadi DonJuan

**Status:** draf internal awal, belum disahkan

**Tanggal penilaian:** 1 Januari 2027

**Pemilik dokumen:** perlu ditetapkan

**Cakupan:** rancangan aplikasi DonJuan pada kode dan migrasi yang tersedia di repositori. Dokumen ini bukan bukti konfigurasi produksi atau penilaian hukum final.

## Tujuan dan dasar penilaian

UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP) mewajibkan pengendali melakukan penilaian dampak jika pemrosesan berpotensi berisiko tinggi. Pasal 34 menyebut, antara lain, pemrosesan data pribadi spesifik, skala besar, pemantauan sistematis, penggunaan teknologi baru, atau pembatasan hak subjek. Data keuangan pribadi termasuk data pribadi spesifik menurut Pasal 4. DonJuan memproses pemasukan, pengeluaran, saldo, tabungan, dan rencana finansial per akun. Karena itu, penilaian dampak diperlukan untuk menentukan risiko dan kontrol yang harus diterapkan, tanpa menganggap bahwa layanan sudah memenuhi seluruh kewajiban.

Rujukan primer: [UU 27/2022, JDIH BPK](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022) dan [salinan resmi UU 27/2022](https://peraturan.go.id/files/Salinan%2BUU%2BNomor%2B27%2BTahun%2B2022.pdf).

## Ringkasan sistem yang dinilai

DonJuan adalah aplikasi web pencatatan keuangan pribadi satu dompet per pengguna. Kode menggunakan Next.js dan Supabase Auth/Postgres. Supabase disebut sebagai pengelola akun dan penyimpanan pada halaman privasi produk. Kode mendukung pendaftaran dan masuk dengan email/kata sandi, alur reset sandi, serta alur OAuth Google yang meminta cakupan `openid email profile`. Migrasi mengaktifkan RLS untuk tabel pengguna dan membatasi baris baca berdasarkan `auth.uid()`; operasi mutasi dilakukan melalui RPC yang memeriksa identitas pengguna.

Pernyataan ini merujuk pada kode dan migrasi lokal saja. Belum diverifikasi proyek Supabase yang berjalan, konfigurasi hosting, region, backup, retensi log, kontrol staf, pengaturan OAuth provider, enkripsi yang dikonfigurasi, atau kontrak pemroses.

## Data, tujuan, dan alur

| Kelompok data | Contoh field yang teramati | Tujuan operasional |
| --- | --- | --- |
| Identitas dan akun | UUID pengguna, email, nama tampilan; kredensial dikelola oleh Supabase Auth | Membuat akun, autentikasi, pemulihan sandi, dan mengaitkan dompet dengan pemilik |
| Pengaturan | zona waktu, tanggal mulai pelacakan, mode periode, saldo awal | Mengatur perhitungan dan tampilan dompet |
| Data finansial | transaksi pemasukan/pengeluaran, nominal, tanggal, sumber, kategori, deskripsi, tabungan | Mencatat dan menampilkan histori dan posisi keuangan |
| Rencana | jadwal, item rencana, cicilan, wish, status, alokasi tabungan | Membantu pengguna merencanakan arus uang |
| Histori sistem | snapshot penutupan periode, receipt operasi, `change_log` berisi nilai sebelum/sesudah | Menjaga konsistensi, retry idempoten, dan riwayat perubahan |
| Data teknis | sesi autentikasi dan cookie yang digunakan integrasi Supabase | Mempertahankan sesi dan menyelesaikan autentikasi |

Alur yang terlihat: pengguna memberikan data melalui halaman web; server memakai sesi Supabase untuk membaca dan menjalankan RPC; data disimpan pada tabel Supabase. Google OAuth dapat menjadi sumber data identitas jika pengguna memilihnya. Tidak ada akses rekening bank atau pemrosesan transaksi pembayaran dalam ruang lingkup fitur yang diperiksa. Aplikasi mencatat transaksi keuangan secara manual; ini bukan layanan pemroses pembayaran.

## Subjek, pihak, dan peran

- **Subjek data:** pengguna yang memiliki akun dan dompet, serta pihak lain yang mungkin disebut di dalam deskripsi transaksi yang ditulis pengguna.
- **Pengendali:** entitas atau orang yang mengoperasikan DonJuan dan menentukan tujuan/cara pemrosesan harus diidentifikasi dan dicantumkan oleh pemilik produk. Repositori tidak menetapkan identitas badan hukum.
- **Pemroses/infrastruktur:** Supabase dipakai oleh kode. Peran kontraktual, lokasi pemrosesan, subpemroses, transfer lintas negara, dan ketentuan penghapusan belum diverifikasi. Google terlibat hanya bila OAuth Google diaktifkan dan dipilih; konfigurasi aktual belum diverifikasi.
- **Penerima lain:** belum ada dasar dari repositori untuk menyatakan ada penerima lain. Konfigurasi produksi dan log pihak ketiga perlu diperiksa.

## Kebutuhan, proporsionalitas, dan hak

Setiap kolom perlu dikaitkan dengan kebutuhan fitur tertentu. Nama tampilan, zona waktu dan data finansial mendukung akun serta perhitungan; teks deskripsi dan catatan berpotensi mengandung informasi tambahan yang tidak diperlukan. UI dan panduan perlu meminta pengguna tidak memasukkan kata sandi bank, nomor kartu, PIN, data kesehatan, atau data orang lain ke kolom bebas.

Rancangan skema memiliki retensi efektif selama akun hidup karena baris terkait akun dan riwayat perubahan disimpan. Ini adalah **usulan retensi awal**, bukan kebijakan yang sudah diterapkan: data akun dan data keuangan disimpan sampai pengguna meminta penghapusan akun, lalu dihapus dari sistem aktif melalui Supabase Auth dan penghapusan berantai di database. Jangka penghapusan cadangan dan penyedia belum dikonfirmasi. Jangan menjanjikan penghapusan seketika atau tenggat tertentu sampai kebijakan backup dan provider diverifikasi. Kewajiban simpan yang mungkin berlaku perlu ditinjau per jenis catatan dan dasar hukumnya sebelum mengecualikan data dari penghapusan.

Kode ekspor mandiri JSON dan penghapusan akun tersedia. Penghapusan mandiri memerlukan konfigurasi secret key di server. Keduanya belum boleh dianggap selesai sebelum perilaku end-to-end, cakupan tabel dan salinan data, serta hasil penghapusan diverifikasi. Sampai siap, pemilik perlu menyediakan jalur permintaan akses, koreksi, ekspor, pembatasan/penghentian pemrosesan, keberatan, dan penghapusan yang dapat ditangani, dengan verifikasi identitas yang sepadan. Permintaan tidak boleh dianggap selesai hanya karena UI menghapus sesi.

Dasar pemrosesan untuk setiap tujuan belum ditetapkan dalam dokumen produk. Pemilik/pengendali perlu memetakan dasar yang sah menurut UU PDP, menyampaikan pemberitahuan yang mudah dipahami sebelum pengumpulan, mendokumentasikan persetujuan bila dijadikan dasar, serta mencatat tujuan, kategori data, penerima, masa simpan, hak dan kanal kontak. Hindari menyatakan semua pemrosesan berbasis persetujuan tanpa analisis.

## Risiko dan rencana perlakuan

Skala awal: kemungkinan rendah/sedang/tinggi dan dampak rendah/sedang/tinggi. Nilai ini merupakan triase kualitatif berdasarkan rancangan, bukan pengukuran insiden atau bukti efektivitas kontrol.

| Risiko bagi subjek | Kemungkinan / dampak awal | Kontrol yang tampak atau dibutuhkan | Tindakan lanjutan |
| --- | --- | --- | --- |
| Akses lintas akun atau kebocoran histori finansial | Sedang / tinggi | RLS dan filter pemilik di migrasi; operasi server mengecek sesi | Uji negatif lintas akun terhadap seluruh query/RPC; tinjau kebijakan RLS, fungsi `SECURITY DEFINER`, grants, cache, dan pemisahan lingkungan sebelum rilis |
| Pengambilalihan akun melalui kredensial atau sesi | Sedang / tinggi | Supabase Auth; reset sandi; cookie sesi ditangani integrasi | Verifikasi MFA/aturan sandi, masa sesi, pembatasan percobaan, pemulihan akun, pengaturan cookie/HTTPS dan notifikasi; jangan mengklaim kontrol provider sebelum memeriksa dashboard |
| Akses istimewa, salah konfigurasi, atau paparan secret | Sedang / tinggi | Variabel lingkungan contoh memisahkan key; RLS mengurangi akses langsung | Inventaris siapa yang punya akses proyek/produksi; rotasi secret, hak minimal, review perubahan, audit akses dan prosedur pemutusan akses |
| Pengungkapan melalui deskripsi/catatan bebas atau isi ekspor | Sedang / tinggi | Batas panjang pada beberapa field | Beri peringatan minimisasi; ekspor harus diautentikasi, tidak dicache publik, tidak disimpan server lebih lama dari perlu, dan memberi unduhan langsung; jangan memasukkan data akun orang lain |
| Riwayat perubahan dan snapshot menyimpan salinan data sesudah koreksi/penghapusan | Sedang / tinggi | `change_log` dan snapshot periode memang dirancang untuk histori | Petakan field yang disalin; saat delete akun pastikan seluruh tabel turunan, log, receipt, snapshot dan objek terkait ikut diproses; evaluasi minimisasi log |
| Data tetap ada di backup/provider setelah penghapusan | Belum diketahui / tinggi | Tidak ada kebijakan hosted yang dapat dibuktikan dari repo | Verifikasi kontrak dan dokumentasi provider, masa backup, restore semantics, log dan subpemroses; tetapkan dan ungkapkan waktu penghapusan aktif/cadangan sebelum klaim |
| Transfer lintas negara atau akses dari lokasi lain tanpa transparansi | Belum diketahui / tinggi | Tidak diketahui dari konfigurasi lokal | Konfirmasi region, entitas kontrak, lokasi akses dan transfer; lakukan penilaian mekanisme perlindungan sesuai UU PDP sebelum produksi |
| Permintaan hak tidak terpenuhi atau delete parsial | Tinggi / tinggi | Kode tersedia, uji integrasi Auth masih diperlukan | Buat alur permintaan, pemeriksaan identitas, pemrosesan seluruh salinan, pencatatan hasil dan jalur pengecualian hukum; lakukan uji end-to-end |
| Gangguan layanan atau kehilangan data | Sedang / sedang-tinggi | Transaksi DB/RPC dan constraint menjaga konsistensi; prosedur backup belum diketahui | Validasi backup, pemulihan, akses admin, serta prosedur insiden; lakukan uji restore tanpa menyalin data produksi ke lingkungan uji |

## Kesimpulan awal dan keputusan

Risiko residual belum dapat dinyatakan dapat diterima sebelum konfigurasi produksi, kontrak provider, prosedur penghapusan, ekspor, hak akses staf, dan pengujian isolasi akun diverifikasi. Karena aplikasi memproses data keuangan pribadi, pemilik perlu mempertahankan DPIA ini sebagai dokumen hidup, memberi pemilik tindakan dan tenggat, lalu menilai ulang ketika ada fitur, provider, tujuan, atau skala baru. Bila risiko tinggi tetap ada setelah mitigasi, minta tinjauan hukum dan tentukan kewajiban konsultasi yang berlaku sebelum pemrosesan terkait.

## Register tindakan

| ID | Tindakan | Prioritas | Penanggung jawab | Bukti penutupan |
| --- | --- | --- | --- | --- |
| DPIA-01 | Tetapkan identitas pengendali, kontak privasi, tujuan dan dasar pemrosesan untuk setiap kategori | P0 | Pemilik produk/hukum | Catatan keputusan dan pemberitahuan privasi yang disetujui |
| DPIA-02 | Verifikasi project/region Supabase, kontrak, subpemroses, transfer, backup, log dan retensi | P0 | Pemilik infrastruktur | Inventaris konfigurasi/provider dan hasil tinjauan kontrak |
| DPIA-03 | Selesaikan desain ekspor JSON, hapus akun, penanganan hak dan seluruh tabel turunannya | P0 | Engineering | Implementasi, skenario uji, dan catatan penghapusan aktif/cadangan |
| DPIA-04 | Audit fungsi RPC, RLS, cache, grants dan akses operator; uji isolasi dua akun | P0 | Engineering/security | Hasil review dan bukti pengujian tanpa data produksi |
| DPIA-05 | Tetapkan retensi data aktif, backup, log, permintaan hak dan pengecualian hukum | P1 | Pemilik produk/hukum/infrastruktur | Jadwal retensi yang disetujui dan konsisten dengan praktik provider |
| DPIA-06 | Kurangi data bebas yang tidak diperlukan dan tambahkan arahan minimisasi di UI | P1 | Produk/engineering | Perubahan UI dan daftar field yang ditinjau |
| DPIA-07 | Tetapkan prosedur insiden data pribadi dan kanal komunikasi kepada pihak terdampak | P1 | Pemilik produk/security | Runbook, pemilik piket, dan simulasi |
| DPIA-08 | Tinjau ulang penilaian sebelum rilis publik dan setiap perubahan material | P1 | Pemilik pengendali | Persetujuan peninjauan bertanggal |

## Referensi hukum utama

- [UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi, JDIH BPK](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022)
- [Salinan UU Nomor 27 Tahun 2022, peraturan.go.id](https://peraturan.go.id/files/Salinan%2BUU%2BNomor%2B27%2BTahun%2B2022.pdf)

- [PP Nomor 71 Tahun 2019 tentang Penyelenggaraan Sistem dan Transaksi Elektronik, JDIH BPK](https://peraturan.bpk.go.id/Details/122030/pp-no-71-tahun-2019)
