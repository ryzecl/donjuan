import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-dvh bg-[#FFFFFF] text-[#0B051D] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-8 space-y-5">
        <p className="font-display text-2xl font-bold tracking-tight">
          donjuan<span className="text-[#FFA8CD]">.</span>
        </p>
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#615F6D] tabular-nums">
            404
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B051D]">
            Halaman tidak ditemukan
          </h1>
          <p className="text-sm text-[#373544] leading-relaxed">
            Alamat yang kamu buka tidak tersedia atau sudah dipindahkan.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <Link
            href="/"
            className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A]"
          >
            Halaman utama
          </Link>
          <Link
            href="/beranda"
            className="min-h-11 px-5 inline-flex items-center justify-center rounded-full border border-[#0B051D] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5]"
          >
            Buka beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
