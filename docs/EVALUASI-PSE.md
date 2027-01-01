# Evaluasi Mandiri PSE Lingkup Privat DonJuan

**Status:** draf kerja internal, penentuan klasifikasi dan kewajiban registrasi belum disahkan

**Tanggal:** 1 Januari 2027

**Cakupan:** deskripsi aplikasi dan repositori lokal. Tidak ada akses ke dashboard hosting, data badan usaha, kontrak provider, akun OSS, atau portal pendaftaran.

## Tujuan

Dokumen ini membantu pemilik DonJuan menyiapkan evaluasi awal apakah layanan perlu diperlakukan sebagai Penyelenggara Sistem Elektronik (PSE) Lingkup Privat dan apa yang perlu diperiksa sebelum pendaftaran. Ini bukan pendapat hukum, bukti pendaftaran, atau konfirmasi kepatuhan. Informasi operator, bentuk badan usaha, model layanan, lokasi, jumlah pengguna, dan konfigurasi produksi belum tersedia.

## Rujukan resmi

- [PP Nomor 71 Tahun 2019 tentang Penyelenggaraan Sistem dan Transaksi Elektronik, JDIH BPK](https://peraturan.bpk.go.id/Details/122030/pp-no-71-tahun-2019). PP ini mendefinisikan PSE dan membedakan lingkup publik dan privat.
- [Permenkominfo Nomor 5 Tahun 2020 tentang PSE Lingkup Privat, JDIH BPK](https://peraturan.bpk.go.id/Details/203049/permenkominfo-no-5-tahun-2020). Halaman JDIH menyatakan peraturan ini diubah oleh Permenkominfo Nomor 10 Tahun 2021.
- [Permenkominfo Nomor 10 Tahun 2021, naskah resmi JDIH BPK](https://peraturan.bpk.go.id/Download/197090/Nomor%2010%20Tahun%202021.pdf).
- [UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi, JDIH BPK](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022).

Pemilik perlu memeriksa apakah ada peraturan pengganti/perubahan atau prosedur administratif lebih baru pada saat mengajukan. Ringkasan ini tidak menyimpulkan bahwa kewajiban pada aturan tersebut otomatis terpenuhi.

## Fakta yang terlihat dari repo

| Pertanyaan | Hasil pembacaan lokal | Batas bukti |
| --- | --- | --- |
| Apakah aplikasi menggunakan sistem elektronik untuk menyediakan layanan kepada pengguna? | Ya, kode menunjukkan aplikasi web DonJuan dengan pendaftaran, autentikasi, dashboard dan penyimpanan data melalui Supabase. | Belum membuktikan sistem yang benar-benar tersedia untuk publik, operator hukumnya, atau konfigurasi produksi. |
| Apakah pengguna berinteraksi melalui internet? | Rancangan adalah aplikasi web dengan callback autentikasi dan URL aplikasi. | Domain aktif dan sifat akses publik belum diperiksa. |
| Apakah data pengguna disimpan/diproses? | Ya pada rancangan: akun, profil, nominal dan catatan finansial, rencana, histori/snapshot. | Lokasi, jumlah dan aliran data produksi belum diketahui. |
| Apakah layanannya memproses pembayaran? | Tidak terlihat. Fitur mencatat transaksi manual dan simulasi rencana keuangan; tidak ditemukan integrasi penerimaan atau pemrosesan pembayaran pada kode yang diperiksa. | Konfirmasi pemilik diperlukan untuk fitur di luar repo dan transaksi bisnis DonJuan sendiri. |
| Apakah ada konten buatan pengguna yang dipublikasikan ke pengguna lain? | Tidak terlihat; data dirancang sebagai data privat per akun. | Periksa produk yang berjalan dan fitur yang belum masuk repo. |
| Apakah penyimpanan awan/pihak ketiga dipakai? | Supabase Auth/Postgres disebut dan dipakai oleh kode. OAuth Google tersedia sebagai alur opsional dalam kode. | Status enable, lokasi, peran kontraktual, subpemroses, transfer dan syarat provider belum dikonfirmasi. |

## Penapisan awal

PP 71/2019 mendefinisikan PSE sebagai orang, badan usaha, penyelenggara negara, atau masyarakat yang menyediakan, mengelola, dan/atau mengoperasikan sistem elektronik. PSE Lingkup Privat mencakup penyelenggaraan oleh orang, badan usaha, dan masyarakat. Berdasarkan bentuk layanan yang tergambar di repo, **DonJuan tampak berpotensi masuk cakupan PSE Lingkup Privat** apabila dioperasikan untuk menyediakan layanan aplikasi kepada pengguna. Ini adalah hasil penapisan, bukan penetapan final.

Permenkominfo 5/2020 mengatur pendaftaran PSE Lingkup Privat dan telah diubah oleh Permenkominfo 10/2021. Pemilik harus memeriksa kategori dan kanal pendaftaran yang berlaku untuk bentuk operator dan layanan aktual, lalu memastikan apakah perlu pendaftaran sebelum layanan dioperasikan dan bagaimana perubahan data dilaporkan. Jangan mengisi atau mengirim pendaftaran hanya dari asumsi dokumen ini.

## Informasi yang perlu dikumpulkan sebelum keputusan

1. **Operator:** nama orang/badan usaha, status dan bentuk hukum, alamat, negara pendirian, penanggung jawab, kontak layanan, dan siapa yang mengendalikan produk.
2. **Layanan aktual:** domain, tanggal mulai operasi, wilayah pengguna, fungsi produksi, akses publik/tertutup, model bisnis, iklan/biaya, dan fitur yang tidak ada di repo.
3. **Kategori PSE:** telaah butir cakupan pada Permenkominfo 5/2020 sebagaimana diubah, termasuk apakah layanan mengelola, menyediakan, atau mengoperasikan sistem untuk dirinya atau pihak lain. Simpan alasan klasifikasi dan sumber aturan.
4. **Data sistem:** diagram aliran, data kategori, lokasi pemrosesan dan penyimpanan, backup, log, pihak yang dapat mengakses, daftar subpemroses serta transfer lintas wilayah.
5. **Keandalan dan keamanan:** inventaris aset dan pemilik, kontrol autentikasi dan otorisasi, pengelolaan perubahan/insiden, backup dan uji pemulihan, pemantauan, serta rencana keberlangsungan layanan.
6. **Tata kelola:** syarat penggunaan dan privasi, kanal bantuan, mekanisme keluhan, waktu respons internal, perubahan layanan, dan dokumentasi permintaan pemerintah yang sah.
7. **Bukti administrasi:** identitas dan dokumen operator, alamat/domisili, kontak, deskripsi singkat layanan, URL/domain, dan data lain yang diminta sistem pendaftaran resmi saat pengajuan. Konfirmasi persyaratan aktual di kanal pemerintah sebelum menyiapkan data sensitif.

## Status yang diketahui dan tidak diketahui

- Status pendaftaran DonJuan: **belum diketahui**.
- Entitas operator dan penanggung jawab: **belum ditentukan dalam repo**.
- Hosting, domain, region, dan status layanan produksi: **belum diverifikasi**.
- Kebijakan backup Supabase, retensi log, akses dukungan, dan prosedur pemusnahan: **belum dikonfirmasi**.
- Ekspor mandiri JSON dan hapus akun: **tersedia di kode**; belum dianggap selesai sebelum verifikasi end-to-end.
- Pemrosesan pembayaran: **tidak terlihat pada kode yang ditinjau**.
- Kesiapan memenuhi semua kewajiban PSE/PDP: **belum dapat disimpulkan**.

## Register tindakan PSE

| ID | Tindakan | Prioritas | Pemilik yang disarankan | Bukti penyelesaian |
| --- | --- | --- | --- | --- |
| PSE-01 | Tetapkan operator hukum DonJuan dan penanggung jawab registrasi/kontak | P0 | Pemilik produk | Identitas operator dan penunjukan internal |
| PSE-02 | Cocokkan layanan aktual dengan definisi/cakupan PSE privat dalam PP 71/2019 dan Permenkominfo 5/2020 jo. 10/2021 | P0 | Pemilik/hukum | Memo klasifikasi dengan kutipan pasal dan asumsi |
| PSE-03 | Periksa perubahan regulasi dan langkah pendaftaran yang berlaku pada kanal resmi sebelum operasi/pengajuan | P0 | Pemilik/hukum | Tanggal pemeriksaan dan checklist kanal resmi |
| PSE-04 | Konfirmasi status domain, hosting, region, Supabase, Google OAuth, backup, subpemroses, dan aliran data | P0 | Engineering/infrastruktur | Inventaris sistem dan kontrak/provider yang ditinjau |
| PSE-05 | Siapkan deskripsi layanan, URL, kategori, kontak, dokumen badan, dan data formulir sesuai persyaratan resmi terkini | P1 | Pemilik/operasional | Paket pengajuan internal yang direview |
| PSE-06 | Selesaikan dan uji akses, koreksi, ekspor, penghapusan akun serta dokumentasi retensi | P1 | Engineering/privasi | Bukti alur bekerja dan catatan penghapusan aktif/cadangan |
| PSE-07 | Dokumentasikan keamanan, backup/restore, penanganan gangguan dan insiden | P1 | Engineering/security | Runbook dan catatan uji |
| PSE-08 | Simpan bukti registrasi/nomor dan perubahan data setelah pengajuan, bila ternyata diwajibkan | P1 | Pemilik/operasional | Bukti resmi dari portal dan kalender pembaruan |

## Keputusan yang harus dicatat

Sebelum menutup evaluasi, pemilik mencatat: (a) siapa operator dan pengendalinya, (b) apakah layanan yang benar-benar dijalankan masuk cakupan PSE privat, (c) apakah registrasi diperlukan dan tenggat/prosedurnya menurut aturan yang berlaku saat itu, (d) siapa bertanggung jawab mengajukan dan memelihara data pendaftaran, serta (e) tindakan yang menjadi prasyarat operasi. Sampai keputusan dan bukti resmi tersedia, status dicatat **belum dikonfirmasi** dan dokumen ini tidak boleh digunakan untuk menyatakan DonJuan telah terdaftar atau patuh.
