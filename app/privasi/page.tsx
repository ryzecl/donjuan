import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Kebijakan privasi",
};

export default function PrivasiPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 pb-16 pt-5 sm:px-10 sm:pt-10">
      <Link href="/" className="inline-flex min-h-11 items-center font-display text-xl font-bold">
        donjuan<span className="text-[#FFA8CD]">.</span>
      </Link>
      <h1 className="mt-8 font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Kebijakan privasi DonJuan
      </h1>
      <p className="mt-3 text-sm text-[#615F6D]">Versi 1.0 · 1 Januari 2027</p>
      <div className="mt-6 space-y-8 leading-7 text-[#373544] [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[#0B051D]">
        <p>
          DonJuan adalah proyek pribadi Ferry Hendriawan yang masih dalam pengembangan.
          Kamu bisa memakainya untuk mencatat pemasukan, memantau pengeluaran,
          dan merencanakan tabungan. DonJuan tidak mewakili bank, penyedia
          dompet digital, atau lembaga pemerintah.
        </p>
        <section>
          <h2>Uangmu tetap di tempatnya</h2>
          <p>
            DonJuan tidak terhubung ke rekeningmu dan tidak memproses pembayaran
            atau transfer. Saat kamu menandai tagihan sebagai lunas atau menarik
            tabungan di aplikasi, hanya catatanmu yang berubah. Kamu tetap perlu
            melakukan pembayaran sendiri.
          </p>
        </section>
        <section>
          <h2>Data yang kamu bagikan</h2>
          <p>
            DonJuan menggunakan Supabase untuk mengelola akun dan menyimpan email,
            profil, saldo, catatan keuangan, serta riwayat perubahanmu. Data ini
            digunakan untuk mengenali akunmu, menghitung saldo dan menampilkan
            rencana serta laporan. DonJuan tidak menjual data pribadi atau
            menggunakannya untuk iklan.
          </p>
          <p className="mt-3">
            Pengelola memproses data akun untuk menyediakan layanan yang kamu
            minta sesuai <Link href="/ketentuan" className="underline">ketentuan layanan</Link>.
            Kamu memilih sendiri catatan yang ingin disimpan. Tanpa data tersebut,
            laporan dan perhitungan terkait tidak dapat dibuat.
          </p>
          <p className="mt-3">
            Kalau kamu memilih masuk dengan Google, aplikasi meminta identitas
            akun, alamat email dan profil dasar. DonJuan tidak meminta akses
            untuk membaca isi Gmail.
          </p>
        </section>
        <section>
          <h2>Penyimpanan dan penghapusan</h2>
          <p>
            DonJuan menyimpan profil dan catatan selama akunmu aktif, termasuk
            saat kamu sedang tidak menggunakan aplikasi. Tidak ada penghapusan
            otomatis berdasarkan lama akun tidak digunakan.
          </p>
          <p className="mt-3">
            Saat kamu menghapus transaksi, aplikasi mengeluarkannya dari
            perhitungan. Catatan lama dan riwayat koreksi masih bisa tersimpan
            di database.
          </p>
          <p className="mt-3">
            Di <Link href="/pengaturan" className="underline">Pengaturan</Link>,
            kamu bisa mengunduh salinan JSON, memperbaiki profil, dan menghapus
            akun atau meminta penghapusan kepada pengelola. Setelah penghapusan
            berhasil, akun dan catatan terkait dihapus dari sistem aktif.
            Salinan cadangan dan log teknis bisa tetap ada selama masa retensi
            penyedia layanan. File yang sudah kamu unduh tetap ada di perangkatmu.
          </p>
        </section>
        <section>
          <h2>Layanan pendukung dan perangkatmu</h2>
          <p>
            DonJuan memakai cookie untuk menjaga sesi login. Browser juga
            mengingat pilihan menutup pemberitahuan selama sesi tab berlangsung.
            Penyedia hosting dan Supabase dapat memproses informasi teknis seperti
            alamat IP serta waktu akses untuk mengoperasikan dan menjaga layanan.
            Pemrosesan dapat berlangsung di luar Indonesia, tergantung lokasi
            infrastruktur penyedia.
          </p>
        </section>
        <section>
          <h2>Yang perlu kamu jaga</h2>
          <p>
            Catatan keuangan bisa bersifat sensitif. Gunakan keterangan sederhana
            seperti “Bayar listrik”. Jangan masukkan PIN, OTP, kata sandi bank,
            nomor kartu, NIK, atau data pribadi orang lain ke dalam catatan.
          </p>
          <p className="mt-3">
            Kamu bertanggung jawab atas informasi yang kamu masukkan, kerahasiaan
            akses akunmu, dan keputusan keuanganmu. Perhitungan DonJuan bergantung
            pada catatanmu dan bisa keliru. Cocokkan saldo dan jatuh tempo dengan
            sumber aslinya sebelum mengambil keputusan. Pengelola tetap bertanggung
            jawab melindungi data sesuai ketentuan yang berlaku.
          </p>
        </section>
        <section id="kontak">
          <h2>Pertanyaan dan permintaan terkait data</h2>
          <p>
            Untuk melaporkan masalah atau meminta akses, koreksi, atau penghapusan
            data akun, hubungi Ferry melalui situs pribadinya. Hindari mengirim
            detail keuangan atau tangkapan layar yang memuat informasi pribadi.
          </p>
          <p className="mt-3">
            Kamu juga bisa meminta pembatasan atau penghentian pemrosesan dan
            menarik persetujuan untuk pemrosesan yang bergantung pada persetujuan.
            Pengelola perlu memverifikasi identitasmu sebelum memenuhi permintaan.
          </p>
          <a
            href="https://ferryhendriawan.my.id"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
          >
            Hubungi Ferry Hendriawan
          </a>
        </section>
      </div>
    </main>
  );
}
