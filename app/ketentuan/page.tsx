import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Ketentuan layanan" };

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 pb-16 pt-5 sm:px-10 sm:pt-10">
      <Link href="/" className="inline-flex min-h-11 items-center font-display text-xl font-bold">
        donjuan<span className="text-[#FFA8CD]">.</span>
      </Link>
      <h1 className="mt-8 font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Ketentuan layanan DonJuan
      </h1>
      <p className="mt-3 text-sm text-[#615F6D]">Versi 1.0 · 1 Januari 2027</p>
      <div className="mt-6 space-y-8 leading-7 text-[#373544] [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[#0B051D]">
        <p>
          Ferry Hendriawan mengembangkan DonJuan sebagai proyek pribadi gratis.
          Gunakan aplikasi ini untuk mencatat keuanganmu sendiri. DonJuan tidak
          mewakili lembaga keuangan atau pemerintah dan tidak memberikan nasihat
          keuangan profesional.
        </p>
        <section>
          <h2>Apa yang terjadi saat kamu mencatat uang?</h2>
          <p>
            DonJuan hanya memperbarui catatan dan perkiraan saldo. Menandai
            cicilan sebagai lunas tidak membayar tagihan. Memindahkan angka ke
            tabungan tidak memindahkan dana. Periksa bukti pembayaran, saldo,
            dan tanggal jatuh tempo langsung di penyedia layananmu.
          </p>
        </section>
        <section>
          <h2>Akun dan keputusanmu</h2>
          <p>
            Gunakan akun milikmu, jaga akses masuk, dan periksa kembali data
            yang kamu catat. Kamu bertanggung jawab atas keputusan belanja,
            pembayaran dan tabunganmu. Jangan memasukkan data pribadi orang
            lain, mengakses akun tanpa izin, atau mengganggu layanan.
          </p>
        </section>
        <section>
          <h2>Selama pengembangan</h2>
          <p>
            Fitur bisa berubah, layanan bisa terputus dan perhitungan bisa
            keliru. Simpan bukti pembayaran asli dan unduh salinan catatan
            secara berkala. Ketentuan ini tidak menghapus hak pengguna atau
            kewajiban pengelola yang berlaku menurut hukum.
          </p>
        </section>
        <section>
          <h2>Berhenti menggunakan DonJuan</h2>
          <p>
            Keluar dari akun hanya mengakhiri sesi. Untuk menghapus data, buka
            Pengaturan dan pilih penghapusan akun. Baca{" "}
            <Link className="underline" href="/privasi">kebijakan privasi</Link>{" "}
            untuk mengetahui data yang disimpan, cara mengekspornya dan cara
            menghubungi pengelola.
          </p>
        </section>
      </div>
    </main>
  );
}
