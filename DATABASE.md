# DonJuan • Rancangan Supabase/PostgreSQL v1

Ini kontrak desain untuk agent implementasi. Belum ada migrasi yang diterapkan. Gunakan [PRD.md](PRD.md) sebagai definisi angka dan [FLOW.md](FLOW.md) sebagai aturan tindakan. Tulis migrasi berurutan yang dapat diuji dari basis kosong. Nama tabel dan operasi di bawah adalah usulan.

## Prinsip

- Supabase Auth mengelola identitas. Satu baris profil mewakili satu dompet. Gunakan UUID, tanggal lokal bertipe date, waktu audit timestamptz dan nominal bigint rupiah. Kirim angka besar sebagai string desimal bila melintasi batas presisi JS. Hindari float.
- Setiap tabel bisnis memiliki id, user_id wajib, created_at dan updated_at. Gunakan user_id sebagai PK profil yang mengacu auth.users. Tabel anak punya UNIQUE(user_id, id). FK antartabel menyertakan user_id agar baris pengguna lain tidak bisa ditautkan. Gunakan pembatasan penghapusan pada histori.
- Gunakan CHECK untuk enum, nominal dan kombinasi field. Nilai uang input positif kecuali saldo awal, tabungan awal, dan cadangan yang boleh nol. Versi data per akun bertambah pada setiap mutasi untuk mendeteksi pratinjau basi.
- Saldo berasal dari saldo awal dan aktivitas terposting. Jangan menyimpan saldo berjalan kedua yang dapat diedit. Jadwal menghasilkan item, item baru berdampak pada saldo saat direalisasikan.

## Tabel dan relasi

| Tabel | Kolom bisnis minimum | Aturan |
| --- | --- | --- |
| profiles | user_id, display_name, timezone, tracking_start, opening_balance, opening_savings, period_mode, anchor_day, data_version | 0 ≤ opening_savings ≤ opening_balance. Mode calendar, payday, flexible. Anchor 1–31 khusus payday |
| periods | started_on, ended_before, suggested_next_start, mode, anchor_day, timezone, closed_at, close_snapshot | ended_before null berarti aktif. Simpan jadwal historis dan snapshot penutupan |
| categories | name, archived_at | Unik per pemilik setelah trim dan normalisasi kapital. Seed per pengguna saat setup |
| schedules | name, group_kind, category_id, kind, first_due_on, interval_months, until_on, default_amount, total_amount, installment_count, stopped_on | kind recurring atau installment. Interval ≥ 1. Simpan tanggal dasar agar 31 tidak bergeser permanen |
| wishes | name, category_id, estimated_amount, state | available, purchased, archived. Tetap ada ketika alokasi dilepas |
| plans | direction, name, source, category_id, group_kind, amount, target_on, due_on, status, schedule_id, sequence_no, wish_id, reserved_savings, approved_at, cancelled_at | Satu baris per kejadian. target_on wajib, due_on opsional. Rencana masuk hanya butuh sumber dan nama selain nominal serta target |
| transactions | direction, amount, occurred_on, source, category_id, description, plan_id, voided_at | income wajib sumber, expense wajib kategori dan tujuan. plan_id opsional, arah harus cocok |
| savings_entries | kind, amount, occurred_on, reason, transaction_id, closing_period_id, note, voided_at | deposit atau withdrawal. Alasan manual, rollover atau purchase. Purchase terhubung pengeluaran. Rollover merujuk periode yang ditutup |
| forecast_inputs | range_start, range_end_exclusive, opening_active | Opsional untuk asumsi saldo aktif awal proyeksi. Unik per pengguna dan rentang |
| operation_receipts | request_id, operation, payload_fingerprint, result_ids | Unik per pemilik dan request_id. Simpan referensi hasil minimal untuk retry |
| change_log | entity_type, entity_id, operation, before_values, after_values, request_id | Histori koreksi, keputusan rollover dan perubahan cadangan. Batasi data yang disalin ke field yang dibutuhkan |

Relasi utama berupa satu jadwal ke banyak plans, satu Wish ke banyak alokasi sepanjang histori, satu plan ke maksimal satu transaksi aktif, satu pembayaran ke maksimal satu penarikan aktif. Tentukan periode transaksi dari tanggal dan rentang. Tidak perlu memindahkan FK transaksi saat pengguna menutup periode.

## Integritas yang wajib diuji

1. Maksimal satu periode terbuka per pengguna via indeks unik parsial. Cegah rentang tumpang tindih dengan exclusion constraint atau validasi terpusat di bawah lock profil. Batas akhir harus lebih besar dari awal. Operasi tutup memastikan tidak ada celah.
2. Status plan berupa open, settled, prior_paid atau cancelled. Settled mensyaratkan satu transaksi aktif. prior_paid hanya untuk cicilan sebelum pencatatan. Tidak ada transaksi aktif pada status lain. Gunakan indeks unik parsial pada (user_id, plan_id) untuk transaksi dengan plan_id terisi dan voided_at kosong.
3. Hanya plan expense kelompok wish berstatus open yang boleh memiliki reserved_savings positif. Wajib ada bukti persetujuan dan nominal maksimal harga. Terapkan indeks unik parsial untuk satu plan open per wish. Periksa total cadangan ≤ D di dalam operasi terkunci.
4. Satu nomor urut per jadwal dengan UNIQUE(user_id, schedule_id, sequence_no). Jangan buat ulang item cancelled. Nomor dimulai dari 1. Cicilan seluruhnya dibuat saat setup jadwal, termasuk prior_paid. Jumlah nominal seluruh cicilan sama dengan total. Untuk recurring, bentuk kejadian hingga akhir rentang yang diperlukan melalui operasi idempoten sebelum membaca proyeksi. Batasi rentang per permintaan. Perubahan jadwal tidak menulis ulang pembayaran lama.
5. Indeks unik parsial pada penarikan aktif per transaksi dan setoran aktif per penutupan. Nilai nol tidak membuat baris. Periksa kepemilikan, jenis operasi dan tanggal. Penarikan pembelian dan transaksi asal selalu dikoreksi bersama.
6. Indeks baca per pengguna untuk transactions(occurred_on, id), savings_entries(occurred_on, id), plans(status, target_on), plans(status, due_on), periods(started_on). Gunakan urutan stabil saat pagination.
7. Bedakan tanggal acuan dari jatuh tempo. Item open lama yang dibawa tetap memiliki target asli dan hanya dihitung sekali. Gunakan status terkini untuk daftar aktif, snapshot untuk keadaan saat tutup, dan transaksi aktual untuk laporan. Jangan menghitung agregat dari join banyak-ke-banyak yang menggandakan nominal.

## Kontrak operasi tulis

Usulan implementasi memakai fungsi database per tindakan melalui RPC. Seluruh perubahan satu tindakan berada dalam satu transaksi database. Semua operasi menerima request_id unik dari klien per niat pengguna. Pertahankan ID saat retry. Untuk perubahan berbasis pratinjau kirim expected_version.

1. Ambil identitas dari sesi tervalidasi, tolak sesi kosong. Kunci baris profil dengan urutan konsisten sebelum mengubah data. Setup awal memakai constraint unik profil dan transaksi tunggal.
2. Cari receipt milik pengguna setelah lock. Jika request sama dan isi sama, kembalikan hasil sebelumnya meskipun versi bergerak. Jika ID sama dengan isi berbeda, tolak. Kemudian periksa versi dan muat ulang semua objek dengan filter pemilik.
3. Validasi ulang nominal, tanggal, persetujuan, status dan batas saldo di database. Jangan percaya hasil hitung dari browser. Jalankan mutasi dan validasi posisi akhir. Untuk perubahan lampau periksa saldo akhir setiap tanggal terdampak dan posisi hari ini. Catat perubahan, naikkan versi, simpan receipt, lalu commit. Kegagalan membatalkan seluruh langkah.

| Operasi logis | Perubahan atomik |
| --- | --- |
| complete_onboarding | Profil, kategori awal, periode pertama. Retry tidak mereset akun |
| save_transaction | Catat transaksi mandiri atau arahkan ke settle_plan jika dihubungkan |
| save_plan / save_schedule | Validasi kelompok, kategori, pola, tenor dan tanggal. Bentuk item sesuai rentang |
| allocate_wish / release_wish | Cek T dan persetujuan, buat atau ubah satu alokasi, lepas dengan pembatalan. Tidak mengubah D |
| settle_plan | Kunci item open, buat transaksi, penarikan bila disetujui, kosongkan H item, tandai settled dan ubah status Wish. Berlaku juga untuk realisasi income tanpa penarikan |
| correct_transaction / void_transaction | Simpan histori, koreksi atau void transaksi beserta penarikan. Buka kembali plan dan Wish bila dibatalkan. Tolak konflik dengan alokasi lain dan minta review |
| move_savings | Setor maksimal F positif atau tarik maksimal T, tulis satu entry manual |
| close_period | Verifikasi periode aktif dan tanggal, review keputusan, hitung ulang posisi kemarin serta hari ini, simpan snapshot dan batas akhir, buka periode baru, catat setoran dan gaji opsional tepat sekali |
| update_settings | Validasi perubahan profil dan jadwal ke depan. Jangan mengubah tanggal lokal yang sudah tersimpan |

Snapshot tutup minimal menyimpan rentang, saldo awal dan akhir lama, total arus aktual, D, daftar ID tanggungan beserta nominal saat itu, cadangan, sisa yang dapat dibagi, setoran terpilih, spare dan versi. Simpan referensi gaji baru terpisah dari ringkasan lama. Bila tabungan lama dicadangkan kembali, kurangi beban uang aktif sesuai R − H.

Kesalahan yang perlu bisa dibedakan oleh UI meliputi sesi habis, data tidak tersedia, versi berubah, nominal atau tanggal salah, saldo kurang, perlu persetujuan, item sudah lunas dan periode sudah ditutup. Jangan meneruskan pesan internal SQL mentah.

## Baca, otorisasi dan konfigurasi

- Agregasikan transaksi, tabungan dan plan secara terpisah menurut [PRD.md](PRD.md). Abaikan voided, cancelled dan prior_paid untuk arus aktual. Snapshot beranda memakai satu versi konsisten. Hindari cache bersama antar pengguna. Setelah mutasi muat ulang beranda, daftar dan laporan terkait.
- Aktifkan RLS pada semua tabel milik pengguna. Batasi SELECT ke pemilik berdasarkan auth.uid(). Tidak ada akses anonim pada data finansial. Batasi tabel internal receipt dan audit dari akses langsung. Bila operasi dipusatkan di RPC, cabut hak tulis tabel langsung dari peran aplikasi agar aturan tidak bisa dilewati.
- Utamakan hak minimal. Jika perlu fungsi SECURITY DEFINER untuk operasi yang tidak memiliki grant tabel langsung, gunakan pemilik dengan hak terbatas, search_path tetap, nama schema eksplisit, pemeriksaan auth.uid() dan pemilik pada setiap akses. Cabut EXECUTE publik dan anon, beri hanya fungsi yang diperlukan ke authenticated. View harus mematuhi kebijakan pemanggil. Uji akses langsung serta RPC dengan dua akun.
- Usulan env publik NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Dokumentasikan nama di .env.example saat implementasi, tanpa nilai rahasia. Jalur pengguna memakai sesi pengguna. Jangan kirim kredensial administratif ke browser, repo atau log. Konfigurasikan callback autentikasi dan pemulihan untuk origin lokal dan produksi yang disetujui.
- Simpan migrasi di supabase/migrations dan pengujian database terpisah. Verifikasi di instance lokal atau staging terisolasi dengan data sintetis. Sebelum rilis, dokumentasikan urutan migrasi, backup, cara pemulihan, dan hasil uji isolasi. Jangan gunakan data pribadi dari public/ sebagai fixture.

## Contoh rekonsiliasi

S awal Rp2.300.000, D Rp2.000.000, R nol. Tambah mic Rp750.000 dan setujui H Rp450.000. F menjadi nol dan T Rp1.550.000. Saat pembelian persis sesuai estimasi, satu expense Rp750.000 dan satu withdrawal Rp450.000 menghasilkan S Rp1.550.000, D Rp1.550.000, R dan H nol. Laporan belanja hanya Rp750.000.
