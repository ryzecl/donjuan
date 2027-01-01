# DonJuan

**Don't Just Use All Now**  
*Taklukkan godaan, selamatkan tabungan.*

Aplikasi web keuangan pribadi satu dompet untuk menjawab satu pertanyaan harian: setelah menyisihkan tabungan dan menyiapkan tagihan, berapa uang bebas yang tersisa?

Status saat ini: **DonJuan v1.0 (Tahap 0 sampai 6 selesai diverifikasi secara lokal dan terhadap hosted Supabase development)**. Persiapan rilis ini terpisah dari tindakan deploy ke produksi. Fitur v1.1 (Mas Juan) dan v1.2 sengaja belum diimplementasikan.

## Peta dokumen

| Dokumen | Fungsi |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Instruksi lokal Next.js dan aturan skill antislop |
| [ROADMAP.md](ROADMAP.md) | Urutan kerja Tahap 0 sampai 6 dan checklist progres |
| [PRD.md](PRD.md) | Keputusan produk, batas v1.0, dan definisi rumus uang |
| [FLOW.md](FLOW.md) | Navigasi, form, alur penutupan periode, dan copy UI |
| [DESIGN.md](DESIGN.md) | Referensi visual landing dan token warna |
| [DATABASE.md](DATABASE.md) | Rancangan tabel Supabase/PostgreSQL, RLS, dan operasi atomik |
| [QA.md](QA.md) | Skenario uji angka, isolasi akun, dan bukti penyelesaian |

## Prasyarat

- **Bun 1.4.0** (wajib untuk semua perintah package manager dan runtime; jangan gunakan `npm`, `npx`, `yarn`, atau `pnpm`).
- **Hosted Supabase** (cloud) untuk development/staging/produksi, atau **Docker Desktop** jika ingin menjalankan Supabase lokal lewat `bun run db:start`.

## Daftar Environment Variable

Salin `.env.example` ke `.env.local` lalu isi sesuai proyek Supabase kamu:

```powershell
Copy-Item .env.example .env.local
```

| Variabel | Wajib | Sifat | Keterangan |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | Publik | URL proyek Supabase (mis. `https://<ref>.supabase.co` atau `http://127.0.0.1:54321`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Ya | Publik | Publishable key Supabase (aman di browser dengan RLS aktif) |
| `NEXT_PUBLIC_APP_URL` | Ya | Publik | Origin kanonikal aplikasi (mis. `http://localhost:3000` atau domain produksi) untuk metadata OG dan redirect auth |
| `SUPABASE_DB_URL` | Tidak | Rahasia | Opsional untuk pengujian CLI/PSQL lokal atau staging. Jangan pernah diberi awalan `NEXT_PUBLIC_` |
| `SUPABASE_SECRET_KEY` | Tidak | Rahasia | Opsional untuk script uji internal. Jangan pernah diberi awalan `NEXT_PUBLIC_` atau di-commit |

Jangan pernah melakukan commit `.env.local`.

## Konfigurasi Auth & Redirect URLs

Pada Supabase Dashboard (`Authentication -> URL Configuration`):
- **Site URL**: `http://localhost:3000` (development) atau domain produksi (`https://...`).
- **Redirect URLs** yang perlu diizinkan:
  - `<origin>/auth/callback`
  - `<origin>/atur-sandi`

Seluruh redirect `/auth/callback` dan halaman privat sudah diberi header `Cache-Control: no-store, private`.

## Prosedur Migrasi Database & Verifikasi

Urutan migrasi di `supabase/migrations/`:

1. `20270101000100_init_schema.sql` : schema `extensions`/`private`, ekstensi `btree_gist`, 11 tabel bisnis, FK komposit pemilik, constraints, partial unique indexes, exclusion constraint periode, dan trigger `updated_at`.
2. `20270101000200_rls_and_grants.sql` : `REVOKE ALL`, `ENABLE ROW LEVEL SECURITY` pada 11 tabel, dan policy `SELECT` pemilik pada 9 tabel pengguna (`operation_receipts` dan `change_log` terkunci penuh).
3. `20270101000300_internal_helpers.sql` : helper internal di schema `private` (tanggal lokal, anchor bulan, idempotensi receipt, validasi histori, kalkulasi posisi, materialisasi jadwal, dan pelunasan internal).
4. `20270101000400_core_rpcs.sql` : RPC baca (`get_financial_position`, `get_period_report`, `get_change_history`) dan mutasi inti (`complete_onboarding`, `update_settings`, `save_category`, `archive_category`, `save_transaction`, `correct_transaction`, `void_transaction`, `move_savings`, `save_forecast_input`).
5. `20270101000500_plan_wish_period_rpcs.sql` : RPC rencana, jadwal, wishlist, pelunasan, dan penutupan periode atomik (`save_plan`, `cancel_plan`, `save_schedule`, `update_schedule`, `stop_schedule`, `materialize_recurring_plans`, `save_wish`, `archive_wish`, `allocate_wish`, `release_wish`, `settle_plan`, `close_period`).

### Menerapkan migrasi ke Hosted Supabase
- **Via SQL Editor**: jalankan isi kelima file di atas secara berurutan dari `20270101000100` sampai `20270101000500`.
- **Via Supabase CLI**: `bun x supabase link --project-ref <ref>` lalu `bun run db:push`.

### Verifikasi setelah migrasi
Jalankan [supabase/tests/01_verify_schema_rls_and_qa.sql](supabase/tests/01_verify_schema_rls_and_qa.sql) di SQL Editor (dibungkus `BEGIN ... ROLLBACK`, tidak meninggalkan data uji) untuk memeriksa isolasi D2, skenario QA A, sisa cicilan C3, dan konflik D3/D4.

### Kebijakan Rollback
- **Jangan pernah menjalankan `supabase db reset --remote`** pada database produksi atau staging yang berisi data pengguna.
- Untuk rollback aplikasi web: kembalikan ke deployment sebelumnya melalui platform hosting.
- Untuk perubahan skema database di produksi: gunakan **forward-fix migration** baru (atau **Point-in-Time Recovery / backup harian Supabase** jika terjadi insiden data kritis).

## Perintah proyek

| Perintah | Kegunaan |
| --- | --- |
| `bun run dev` | Jalankan server pengembangan Next.js |
| `bun run lint` | Jalankan ESLint |
| `bun run typecheck` | Pemeriksaan tipe TypeScript (`tsc --noEmit`) |
| `bun run test` | Jalankan seluruh unit test dan fixture QA (`bun test`) |
| `bun run build` | Production build Next.js (Turbopack) |
| `bun run start` | Jalankan hasil production build |

## Aset di `public/`

Seluruh 19 berkas lama yang sudah tidak terpakai sudah dibersihkan. Saat ini `public/images/landing/` hanya berisi **6 foto editorial khusus landing page** (`hero-cafe.png`, `group-wajib.png`, `group-subscription.png`, `group-needs.png`, `group-wishes.png`, dan `cta-desk.png`) yang dilayani melalui `next/image`. Ikon, manifest, dan OG image DonJuan dihasilkan langsung dari `app/icon.tsx`, `app/apple-icon.tsx`, `app/manifest.ts`, dan `app/opengraph-image.tsx`.

## Ringkasan Bukti QA v1.0

| ID | Cakupan | Status | Bukti |
| --- | --- | --- | --- |
| A | Rekonsiliasi end-to-end (`S = F + R + T`) | Lulus otomatis & DB | `tests/qa-fixtures.test.ts`, `tests/finance/engine.test.ts`, `supabase/tests/01_verify_schema_rls_and_qa.sql` |
| B1–B10 | Tutup periode, gaji, quick close, defisit, anchor 31, gaji awal, late close, fleksibel, batas kalender, histori | Lulus otomatis | `tests/finance/dates.test.ts`, `tests/finance/engine.test.ts`, `tests/finance/stage5-periods-reports.test.ts` |
| C1–C9 | Validasi IDR, varians bayar/koreksi/void, cicilan, berulang, wishlist, tabungan internal, proyeksi, arsip kategori | Lulus otomatis (C9 DB) | `tests/finance/{currency,plans,engine,stage3-validation,stage4-planning}.test.ts` |
| D1 | Auth, redirect, callback `no-store`, recovery | Lulus HTTP & unit; uji email nyata saat staging | `tests/auth/routes.test.ts`, `proxy.ts`, `app/auth/callback/route.ts` |
| D2 | RLS, grant, isolasi akun & blokir anonim | Lulus DB & live anon probe | `01_verify_schema_rls_and_qa.sql` + live anon REST/RPC probe (`42501`/ditolak) |
| D3–D4 | Idempotensi `requestId`, konflik versi `DJ_VERSION_CONFLICT` | Lulus DB & unit; uji dua tab manual disarankan | `tests/supabase/errors.test.ts`, `01_verify_schema_rls_and_qa.sql`, UI `ClosePeriodClient` |
| D5–D7 | Responsif 320–1440px, aksesibilitas, loading/error, branding | Lulus audit kode & HTTP; uji browser nyata disarankan | `app/error.tsx`, `app/(app)/error.tsx`, `app/not-found.tsx`, `app/globals.css` |

## Checklist Sebelum Deploy ke Produksi

1. Aset lama di `public/` sudah dibersihkan.
2. Pastikan proyek Supabase produksi sudah menjalankan seluruh 5 migrasi dan `01_verify_schema_rls_and_qa.sql`.
3. Set `NEXT_PUBLIC_APP_URL` sesuai domain produksi dan daftarkan `<domain>/auth/callback` serta `<domain>/atur-sandi` di Supabase Auth Redirect URLs.
4. Lakukan satu putaran uji manual di browser desktop dan mobile nyata (setup akun baru, transaksi, rencana/wish, tutup periode, koreksi histori, logout/login ulang).
