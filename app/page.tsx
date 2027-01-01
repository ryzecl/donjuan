import Image from "next/image";
import { BugReportLink, DevelopmentNotice } from "@/components/DevelopmentNotice";
import Link from "next/link";
import { LandingExampleCard } from "@/components/landing/LandingExampleCard";

const PLAN_GROUPS = [
  {
    name: "Wajib",
    image: "/images/landing/group-wajib.png",
    alt: "Meja kerja rapi dengan laptop untuk mencatat kewajiban rutin",
    copy: "Paylater, utang teman, UKT, pajak motor. Masuk otomatis dengan jatuh tempo pasti.",
    badge: null,
  },
  {
    name: "Subscription",
    image: "/images/landing/group-subscription.png",
    alt: "Headphone nirkabel minimalis untuk menggambarkan langganan bulanan",
    copy: "Langganan bulanan atau tahunan agar tagihan kecil tak diam-diam menggerus saldo.",
    badge: null,
  },
  {
    name: "Needs",
    image: "/images/landing/group-needs.png",
    alt: "Perlengkapan perawatan harian minimalis di atas meja bersih",
    copy: "Face wash, deodorant, kebutuhan rutin dengan target periode fleksibel.",
    badge: null,
  },
  {
    name: "Wishes",
    image: "/images/landing/group-wishes.png",
    alt: "Mikrofon studio minimalis di meja kerja",
    copy: "Daftar keinginan terpisah, simulasi dulu sebelum beli.",
    badge: "Konfirmasi uang dingin",
  },
] as const;

const PERSONA_CARDS = [
  {
    title: "Karyawan dengan tanggal gajian dinamis",
    copy: "Mulai periode baru tepat saat gaji masuk, maju atau mundur tetap rapi.",
    surface: "bg-[#AA89F2] text-[#0B051D]",
  },
  {
    title: "Mahasiswa dengan tagihan semester",
    copy: "Siapkan UKT dan utang teman dari uang saku tanpa anggaran harian yang rumit.",
    surface: "bg-[#F3F3F5] text-[#0B051D]",
  },
  {
    title: "Freelancer dengan pemasukan bertahap",
    copy: "Pakai periode fleksibel untuk evaluasi sisa uang kapan pun kamu siap.",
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
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14 pt-14 pb-16 sm:pt-20 sm:pb-24 lg:pt-24 lg:pb-28 grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6 space-y-6">
              <span className="inline-flex items-center rounded-full bg-[#FFD0E2] px-3.5 py-1 text-xs font-semibold text-[#0B051D]">
                Don&apos;t Just Use All Now
              </span>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold leading-[1.06] tracking-tight text-[#FFFFFF]">
                Taklukkan godaan, selamatkan tabungan.
              </h1>
              <p className="text-base sm:text-lg text-[#E2E2E7] leading-relaxed max-w-xl">
                Setelah menyisihkan uang dingin dan menyiapkan tagihan, berapa
                uang yang tersisa kalau kamu beli barang ini sekarang?
              </p>
              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <Link
                  href="/daftar"
                  className="min-h-11 px-6 py-3 inline-flex items-center justify-center rounded-full bg-[#FFFFFF] text-base font-medium text-[#0B051D] hover:bg-[#F3F3F5] transition-colors"
                >
                  Buat akun DonJuan
                </Link>
                <a
                  href="#cara-kerja"
                  className="min-h-11 px-6 py-3 inline-flex items-center justify-center rounded-full border border-[#FFFFFF] text-base font-medium text-[#FFFFFF] hover:bg-[#1D192A] transition-colors"
                >
                  Lihat cara hitungnya
                </a>
              </div>
              <p className="text-xs text-[#C4C3CA] leading-relaxed max-w-lg">
                DonJuan adalah proyek pribadi untuk mencatat keuangan.
                Aplikasi ini tidak terhubung ke bank dan tidak memindahkan uang.
              </p>
            </div>

            <div className="lg:col-span-6 relative">
              <div className="relative aspect-[4/3] sm:aspect-[4/5] max-h-[600px] w-full rounded-[32px] overflow-hidden border border-[#373544] bg-[#1D192A]">
                <Image
                  src="/images/landing/hero-cafe.png"
                  alt="Seseorang berhenti sejenak memeriksa saldo di ponselnya di ruang kafe yang tenang"
                  fill
                  priority
                  sizes="(min-width: 1024px) 660px, 100vw"
                  className="object-cover object-top"
                />
                <div className="absolute inset-0 bg-[#0B051D]/20" aria-hidden="true" />
              </div>

              <div className="mt-4 lg:mt-0 lg:absolute lg:-bottom-8 lg:-left-8 lg:right-8">
                <LandingExampleCard />
              </div>
            </div>
          </div>
        </section>

        <section
          id="kelompok"
          className="bg-[#FFFFFF] border-b border-[#E2E2E7]"
        >
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14 py-16 sm:py-20 space-y-10">
            <h2 className="font-display text-3xl sm:text-4xl font-bold leading-[1.1] tracking-tight text-[#0B051D] max-w-xl">
              Empat kelompok rencana, satu tempat keputusan.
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
                    {group.badge ? (
                      <span className="absolute top-3 left-3 inline-flex items-center rounded-full bg-[#FFD0E2] px-3 py-1 text-xs font-semibold text-[#0B051D]">
                        {group.badge}
                      </span>
                    ) : null}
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
                  Satu rumus agar angka selalu cocok.
                </h2>
                <p className="text-base text-[#373544] leading-relaxed max-w-lg">
                  DonJuan memisahkan uang tabungan (uang dingin) dari uang yang
                  siap dipakai. Sisa uang bebas selalu dihitung langsung dari
                  saldo aktual dan rencana terbuka.
                </p>
              </div>

              <div className="lg:col-span-6 rounded-[24px] bg-[#F3F3F5] border border-[#E2E2E7] p-6 sm:p-8">
                <p className="font-display text-3xl sm:text-4xl font-bold text-[#0B051D] tracking-tight tabular-nums">
                  S = F + R + T
                </p>
                <p className="mt-2 text-sm text-[#373544] leading-relaxed">
                  Saldo aktual = Sisa uang bebas + Rencana terbuka + Tabungan
                  tersedia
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
                  Siap lihat sisa uang bebasmu hari ini?
                </h2>
                <p className="text-base text-[#373544] leading-relaxed max-w-md">
                  Daftar gratis, atur saldo awal sekali, dan mulai catat tanpa
                  ribet.
                </p>
                <div className="pt-1">
                  <Link
                    href="/daftar"
                    className="min-h-11 px-6 py-3 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-base font-medium text-[#FFFFFF] hover:bg-[#1D192A] transition-colors"
                  >
                    Coba dengan dompetmu sendiri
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
