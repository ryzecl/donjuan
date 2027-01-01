# Mengaktifkan login Google di DonJuan

**Status saat ditunda** — kode sudah tersedia. Saat terakhir diperiksa, provider Google di Supabase masih nonaktif. Login Google dengan akun sungguhan belum diuji. Lanjutkan dari langkah 1 saat siap.

Pengguna tetap bisa daftar dan masuk memakai alamat Gmail dengan kata sandi DonJuan. Tombol **Lanjutkan dengan Google** disembunyikan secara default. Aktifkan setelah provider siap.

## Dua URL yang perlu dibedakan

| Tempat mengisi | Nilai untuk development |
| --- | --- |
| Google Cloud → Authorized JavaScript origins | `http://localhost:3000` |
| Google Cloud → Authorized redirect URIs | `https://eqzzbsyvxlrqeyxhwpsg.supabase.co/auth/v1/callback` |
| Supabase → Site URL | `http://localhost:3000` |
| Supabase → Redirect URLs | `http://localhost:3000/auth/callback` |
| DonJuan → `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` |

Google mengembalikan pengguna ke **Supabase** lewat `/auth/v1/callback`. Supabase kemudian mengarahkan browser ke **DonJuan** lewat `/auth/callback`. Jika memakai proyek Supabase lain, salin Callback URL dari halaman provider Google proyek tersebut.

## 1. Buat kredensial di Google Cloud

- [ ] Buka [Google Auth Platform](https://console.cloud.google.com/auth/overview). Pilih proyek DonJuan atau buat proyek jika belum ada.
- [ ] Jika diminta, pilih **Get Started**. Isi nama DonJuan, email dukungan, dan kontak pengembang. Pilih **External** agar akun Gmail pribadi bisa digunakan.
- [ ] Di **Audience**, mulai dengan mode **Testing**. Tambahkan akun penguji bila diperlukan. Jangan mengandalkan mode ini untuk membatasi seluruh akses DonJuan karena login email tetap tersedia.
- [ ] Di **Data Access**, gunakan `openid`, `userinfo.email` dan `userinfo.profile`. Aplikasi hanya perlu identitas dasar. Tidak perlu mengaktifkan Gmail API.
- [ ] Di [Clients](https://console.cloud.google.com/auth/clients), pilih **Create client → Web application**. Isi kedua kolom Google Cloud sesuai tabel di atas, lalu klik **Create**.
- [ ] Simpan **Client ID** dan **Client Secret** di tempat aman. Jangan menyalin secret ke dokumen, Git, chat, atau kode frontend.

## 2. Hubungkan ke Supabase

1. Buka [Authentication → Providers DonJuan](https://supabase.com/dashboard/project/eqzzbsyvxlrqeyxhwpsg/auth/providers). Pilih **Google**.
2. Cocokkan Callback URL dengan Authorized redirect URIs di Google Cloud.
3. Aktifkan **Sign in with Google**, masukkan Client ID dan Client Secret, lalu simpan. Biarkan **Skip nonce checks** nonaktif.
4. Buka [URL Configuration](https://supabase.com/dashboard/project/eqzzbsyvxlrqeyxhwpsg/auth/url-configuration). Tambahkan URL callback DonJuan ke daftar Redirect URLs. Pertahankan URL lain untuk verifikasi email dan pemulihan sandi.
5. Gunakan Site URL lokal hanya untuk proyek development. Bila proyek sudah dipakai untuk produksi, pertahankan Site URL produksi dan tambahkan callback lokal ke daftar yang diizinkan.

## 3. Jalankan dan uji

Pastikan `.env.local` sudah memuat URL dan publishable key Supabase yang dipakai login email. Untuk development, cocokkan origin aplikasi dengan alamat yang dibuka di browser.

```dotenv
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED=true
```

Jalankan ulang `bun run dev`, lalu coba dari [halaman masuk](http://localhost:3000/masuk). Untuk produksi, set flag yang sama sebelum build dan deploy ulang. Hapus flag atau ubah ke `false` untuk menyembunyikan tombol. Flag mengatur tampilan dan aksi di DonJuan. Untuk mematikan provider sepenuhnya, nonaktifkan juga di Supabase. Tidak perlu migrasi SQL, Google Client Secret di Next.js, atau `SUPABASE_SECRET_KEY` untuk login Google.

| Uji | Hasil yang diharapkan |
| --- | --- |
| Akun Google baru | Masuk ke setup saldo di `/mulai`. Setelah setup, beranda terbuka |
| Akun Google yang sudah menyelesaikan setup | Kembali ke beranda atau halaman privat yang dituju tanpa setup ulang |
| Email yang sebelumnya dipakai untuk login biasa | Pastikan akun yang benar terbuka dan riwayat lama tetap ada. Gunakan akun uji |
| Batal di layar Google | Kembali ke halaman masuk dengan pesan yang bisa dipahami |
| Keluar dan masuk dengan email | Form email dan kata sandi tetap berfungsi |

## Kalau gagal

| Gejala | Periksa |
| --- | --- |
| “Login Google belum tersedia” | Status provider, proyek yang dipakai `.env.local`, dan koneksi server ke Supabase Auth |
| `redirect_uri_mismatch` | Samakan URI di Google Cloud persis dengan Callback URL Supabase, termasuk protokol dan garis miring |
| Kembali ke domain yang salah | Periksa Site URL, Redirect URLs dan `NEXT_PUBLIC_APP_URL`. Jangan mencampur `localhost` dengan `127.0.0.1` |
| Login gagal setelah memilih akun | Ulangi dari halaman masuk di browser yang sama. Pastikan cookie diizinkan dan alamat callback memakai origin yang benar |

## Saat akan dibuka ke publik

- [ ] Tambahkan origin HTTPS produksi di Google Cloud dan callback HTTPS DonJuan di Supabase. Sesuaikan Site URL dan environment deployment. Jika proyek Supabase berubah, perbarui juga URI callback di Google Cloud.
- [ ] Isi beranda, `/privasi`, dan `/ketentuan` dengan URL publik di pengaturan branding Google. Tinjau persyaratan verifikasi dan status publikasi sebelum membuka akses.
- [ ] Ulangi seluruh uji pada domain produksi dengan akun uji. Pastikan pengguna yang sudah ada memiliki cara masuk alternatif sebelum menonaktifkan provider kembali.

## Referensi

- [Panduan Google Login dari Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- [Pengaturan redirect Supabase](https://supabase.com/docs/guides/auth/redirect-urls)
- [Kebijakan OAuth Google untuk produksi](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance)
- Kode terkait ada di [tombol Google](../components/auth/GoogleSignIn.tsx), [aksi autentikasi](../app/actions/auth.ts), dan [callback](../app/auth/callback/route.ts).
