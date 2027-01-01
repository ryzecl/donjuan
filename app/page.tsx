import Image from "next/image";
import { BugReportLink, DevelopmentNotice } from "@/components/DevelopmentNotice";
import Link from "next/link";
import { HeroDeck } from "@/components/landing/HeroDeck";

const PLAN_GROUPS = [
  {
    name: "Wajib",
    image: "/images/landing/group-wajib.png",
    alt: "Meja kerja rapi dengan laptop untuk mencatat kewajiban rutin",
    copy: "Temanmu mungkin sungkan nagih. Paylater sih nggak. Catat dua-duanya lengkap sama tanggal bayarnya.",
  },
  {
    name: "Subscription",
    image: "/images/landing/group-subscription.png",
    alt: "Headphone nirkabel minimalis untuk menggambarkan langganan bulanan",
    copy: "Kamu udah lupa pernah coba gratis. Aplikasinya masih ingat tanggal perpanjangan. Masukin ke tagihan rutin.",
  },
  {
    name: "Needs",
    image: "/images/landing/group-needs.png",
    alt: "Perlengkapan perawatan harian minimalis di atas meja bersih",
    copy: "Face wash masih bisa digunting kemasannya. Deodoran udah kritis. Pilih mana yang perlu dibeli dulu.",
  },
  {
    name: "Wishes",
    image: "/images/landing/group-wishes.png",
    alt: "Mikrofon studio minimalis di meja kerja",
    copy: "Katanya cuma lihat-lihat. BHAPPP, mikrofon udah masuk keranjang. Coba hitung dulu kalau jadi beli.",
  },
] as const;

const PERSONA_CARDS = [
  {
    title: "Gajian maju, tanggal tua ikut maju.",
    copy: "Mulai periode baru pas gaji masuk. Kalau masih ada sisa bulan lalu, pilih berapa yang mau kamu tabung.",
    surface: "bg-[#AA89F2] text-[#0B051D]",
  },
  {
    title: "Saldo jutaan. Punya kampus.",
    copy: "Masukin UKT ke rencana wajib biar uang semesteran nggak ikut kehitung sebagai uang jajan.",
    surface: "bg-[#F3F3F5] text-[#0B051D]",
  },
  {
    title: "Revisi hari ini. Bayar kapan, Kak?",
    copy: "Catat bayaran klien sebagai perkiraan. Baru tambahkan ke saldo kalau transferannya benar-benar masuk.",
    surface: "bg-[#FFD0E2] text-[#0B051D]",
  },
] as const;

export default function LandingPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-[#FFFFFF] text-[#0B051D]">
      <header className="sticky top-0 z-20 h-16 bg-[#FFFFFF] border-b border-[#E2E2E7]">
        <div className="mx-auto max-w-[1440px] h-full px-4 sm:px-8 lg:px-14 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="font-display text-2xl font-bold tracking-tight text-[#0B051D] min-h-11 inline-flex items-center shrink-0"
          >
            donjuan<span className="text-[#FFA8CD]">.</span>
          </Link>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-1"
          >
            <a
              href="#cara-kerja"
              className="min-h-11 px-4 inline-flex items-center rounded-full text-sm text-[#0B051D] hover:bg-[#F3F3F5] transition-colors"
            >
              Cara kerja
            </a>
            <a
              href="#kelompok"
              className="min-h-11 px-4 inline-flex items-center rounded-full text-sm text-[#0B051D] hover:bg-[#F3F3F5] transition-colors"
            >
              Kelompok rencana
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/masuk"
              className="min-h-11 px-4 sm:px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A] transition-colors"
            >
              Masuk
            </Link>
            <Link
              href="/daftar"
              className="min-h-11 px-4 sm:px-5 inline-flex items-center justify-center rounded-full bg-[#FFA8CD] text-sm font-medium text-[#0B051D] hover:bg-[#FFD0E2] transition-colors"
            >
              Daftar
            </Link>
          </div>
        </div>
      </header>
      <DevelopmentNotice />

      <main className="flex-1">
        <section className="bg-[#0B051D] text-[#FFFFFF]">
          <div className="mx-auto grid max-w-[1440px] gap-12 px-4 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-14 lg:px-14 lg:py-20">
            <div className="min-w-0">
              <h1 className="font-display text-[clamp(2rem,9.1vw,4rem)] font-bold leading-[1.06] tracking-[-0.045em] lg:text-[clamp(2.75rem,4.6vw,4.25rem)]">
                Desil tinggi,<br />
                <span className="text-[#FFA8CD]">dompet kosong?</span>
              </h1>
              <p className="mt-4 font-display text-xl font-semibold tracking-tight text-[#FFA8CD] sm:text-2xl">
                Yakin YOLO in this economy?
              </p>
              <p className="mt-3 max-w-[29rem] text-base leading-relaxed text-[#E2E2E7] sm:text-lg">
                Di atas kertas mampu. Pas buka saldo, mikir dua kali buat
                nambah telur. Catat pengeluaran di DonJuan biar tahu sisa
                uang jajan setelah tagihan dan tabungan.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
                <Link
                  href="/daftar"
                  className="inline-flex min-h-12 items-center justify-center rounded-full bg-white px-6 font-semibold text-[#0B051D] transition-colors hover:bg-[#FFD0E2]"
                >
                  Buat akun gratis
                </Link>
                <a href="#cara-kerja" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 hover:text-[#FFD0E2]">
                  Lihat cara kerja
                </a>
              </div>
              <p className="mt-6 max-w-md text-sm leading-relaxed text-[#C4C3CA]">
                DonJuan hanya mencatat keuangan pribadi. Aplikasi ini tidak
                terhubung ke bank atau memindahkan uang.
              </p>
            </div>
            <HeroDeck />
          </div>
        </section>

        <section
          id="kelompok"
          className="bg-[#FFFFFF] border-b border-[#E2E2E7]"
        >
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14 py-16 sm:py-20 space-y-10">
            <h2 className="font-display text-3xl sm:text-4xl font-bold leading-[1.1] tracking-tight text-[#0B051D] max-w-xl">
              Mana yang wajib dibayar, mana yang cuma lagi viral?
            </h2>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {PLAN_GROUPS.map((group) => (
                <article
                  key={group.name}
                  className="rounded-[32px] bg-[#FFFFFF] border border-[#E2E2E7] p-4 flex flex-col gap-4"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[22px] bg-[#F3F3F5]">
                    <Image
                      src={group.image}
                      alt={group.alt}
                      fill
                      sizes="(min-width: 1024px) 320px, (min-width: 640px) 45vw, 92vw"
                      className="object-cover"
                    />
                  </div>
                  <div className="px-1 pb-2 space-y-1.5">
                    <h3 className="font-display text-xl font-bold text-[#0B051D]">
                      {group.name}
                    </h3>
                    <p className="text-sm text-[#373544] leading-relaxed">
                      {group.copy}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="cara-kerja" className="bg-[#FFFFFF]">
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14 py-16 sm:py-20 space-y-12">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-6 space-y-3">
                <h2 className="font-display text-3xl sm:text-4xl font-bold leading-[1.1] tracking-tight text-[#0B051D]">
                  Saldo dua jutaan. Beli mikrofon dulu, nggak sih?
                </h2>
                <p className="text-base text-[#373544] leading-relaxed max-w-lg">
                  Misalnya, saldo kamu Rp2.300.000. Kamu udah sisihin Rp500.000
                  buat tabungan dan perlu Rp1.500.000 buat bayar tagihan.
                  Cukup nggak buat beli mikrofon Rp750.000?
                </p>
              </div>

              <div className="lg:col-span-6 rounded-[24px] bg-[#F3F3F5] border border-[#E2E2E7] p-6 sm:p-8">
                <p className="font-display text-3xl sm:text-4xl font-bold text-[#0B051D] tracking-tight tabular-nums">
                  Kurang Rp450.000
                </p>
                <p className="mt-2 text-sm text-[#373544] leading-relaxed">
                  Sisa uang bebas kamu Rp300.000. Kalau mikrofonnya harus
                  dibeli sekarang, kamu perlu ambil Rp450.000 dari tabungan.
                  Tabunganmu tinggal Rp50.000.
                </p>
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {PERSONA_CARDS.map((card) => (
                <article
                  key={card.title}
                  className={`rounded-[32px] p-7 sm:p-8 flex flex-col justify-between min-h-[210px] ${card.surface}`}
                >
                  <h3 className="font-display text-xl sm:text-2xl font-bold leading-tight text-[#0B051D]">
                    {card.title}
                  </h3>
                  <p className="mt-6 text-sm leading-relaxed text-[#0B051D]/90">
                    {card.copy}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-[#FFFFFF] pb-16 sm:pb-20">
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
            <div className="rounded-[32px] bg-[#F3F3F5] border border-[#E2E2E7] p-6 sm:p-10 lg:p-12 grid gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-6 space-y-5">
                <h2 className="font-display text-3xl sm:text-4xl font-bold leading-[1.1] tracking-tight text-[#0B051D]">
                  Nabung? In this economy?
                </h2>
                <p className="text-base text-[#373544] leading-relaxed max-w-md">
                  Mulai dari yang gampang dulu. Isi saldo sekarang, terus
                  catat pengeluaran terakhir. Kopi tadi juga masuk, ya.
                </p>
                <div className="pt-1">
                  <Link
                    href="/daftar"
                    className="min-h-11 px-6 py-3 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-base font-medium text-[#FFFFFF] hover:bg-[#1D192A] transition-colors"
                  >
                    Mulai catat gratis
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[24px] bg-[#E2E2E7]">
                  <Image
                    src="/images/landing/cta-desk.png"
                    alt="Meja kerja bersih dengan buku catatan, ponsel, dan dompet minimalis"
                    fill
                    sizes="(min-width: 1024px) 640px, 100vw"
                    className="object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#0B051D] text-[#FFFFFF]">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14 py-12 flex flex-col sm:flex-row sm:items-end justify-between gap-8">
          <div className="space-y-2">
            <p className="font-display text-2xl font-bold tracking-tight">
              donjuan<span className="text-[#FFA8CD]">.</span>
            </p>
            <p className="text-sm text-[#E2E2E7]">
              Don&apos;t Just Use All Now. Taklukkan godaan, selamatkan tabungan.
            </p>
            <p className="text-xs text-[#E2E2E7]">
              Dibuat oleh{" "}
              <a
                href="https://ferryhendriawan.my.id"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center text-[#FFFFFF] underline underline-offset-4 hover:text-[#FFD0E2] transition-colors"
              >
                Ferry Hendriawan
              </a>
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <BugReportLink />
            <Link href="/privasi" className="min-h-11 px-3 inline-flex items-center text-[#E2E2E7] hover:text-white">
              Kebijakan privasi
            </Link>
            <Link href="/ketentuan" className="min-h-11 px-3 inline-flex items-center text-[#E2E2E7] hover:text-white">
              Ketentuan layanan
            </Link>
            <a
              href="#cara-kerja"
              className="min-h-11 px-3 inline-flex items-center text-[#E2E2E7] hover:text-[#FFFFFF]"
            >
              Cara kerja
            </a>
            <a
              href="#kelompok"
              className="min-h-11 px-3 inline-flex items-center text-[#E2E2E7] hover:text-[#FFFFFF]"
            >
              Kelompok rencana
            </a>
            <Link
              href="/masuk"
              className="min-h-11 px-3 inline-flex items-center text-[#E2E2E7] hover:text-[#FFFFFF]"
            >
              Masuk
            </Link>
            <Link
              href="/daftar"
              className="min-h-11 px-3 inline-flex items-center text-[#E2E2E7] hover:text-[#FFFFFF]"
            >
              Daftar
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
