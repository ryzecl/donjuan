"use client";

import Link from "next/link";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rounded-[32px] border border-[#931414] bg-[#FFFFFF] p-6 sm:p-8 space-y-5">
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B051D]">
          Halaman ini belum bisa dimuat
        </h1>
        <p className="text-sm text-[#373544] leading-relaxed">
          Koneksi ke server sempat terganggu atau permintaan tidak bisa
          diproses. Coba muat ulang halaman ini. Tidak ada perubahan parsial
          yang disimpan.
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
          href="/beranda"
          className="min-h-11 px-5 inline-flex items-center justify-center rounded-full border border-[#0B051D] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5]"
        >
          Kembali ke beranda
        </Link>
      </div>
    </div>
  );
}
