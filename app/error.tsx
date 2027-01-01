"use client";

import Link from "next/link";

export default function RootError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-dvh bg-[#FFFFFF] text-[#0B051D] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-8 space-y-5">
        <p className="font-display text-2xl font-bold tracking-tight">
          donjuan<span className="text-[#FFA8CD]">.</span>
        </p>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B051D]">
            Terjadi kendala saat memuat halaman
          </h1>
          <p className="text-sm text-[#373544] leading-relaxed">
            Halaman ini belum bisa ditampilkan sekarang. Datamu tetap aman; coba
            muat ulang atau kembali ke halaman utama.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A] cursor-pointer"
          >
            Coba lagi
          </button>
          <Link
            href="/"
            className="min-h-11 px-5 inline-flex items-center justify-center rounded-full border border-[#0B051D] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5]"
          >
            Kembali ke beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
