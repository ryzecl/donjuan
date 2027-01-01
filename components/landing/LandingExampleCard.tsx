"use client";

import { Mic } from "lucide-react";
import { useState } from "react";
import { formatRupiah } from "@/lib/finance/currency";
import { simulateWishAllocation } from "@/lib/finance/engine";
import type { BalancePosition } from "@/lib/finance/types";

const BASE_POSITION: BalancePosition = {
  S: 2_300_000,
  D: 500_000,
  A: 1_800_000,
  R: 1_500_000,
  H: 0,
  F: 300_000,
  T: 500_000,
};

const WISH_PRICE = 750_000;

export function LandingExampleCard() {
  const [includeWish, setIncludeWish] = useState(true);
  const [useColdSavings, setUseColdSavings] = useState(false);

  const simulation = simulateWishAllocation(BASE_POSITION, WISH_PRICE);

  const view: BalancePosition = !includeWish
    ? BASE_POSITION
    : useColdSavings
      ? simulation.afterWithSuggested
      : simulation.afterWithoutSavings;

  const isDeficit = view.F < 0;

  return (
    <div className="rounded-[28px] bg-[#1D192A]/95 backdrop-blur-md border border-[#373544] p-5 text-[#FFFFFF]">
      <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[#373544]">
        <p className="font-display text-base font-bold text-[#FFFFFF]">
          Simulasi Dompet
        </p>
        <span className="inline-flex items-center rounded-full bg-[#FFD0E2] px-3 py-1 text-xs font-semibold text-[#0B051D]">
          Contoh
        </span>
      </div>

      <dl className="space-y-1.5 pb-3 mb-3 text-sm border-b border-[#373544]">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[#C4C3CA]">Saldo aktual (S)</dt>
          <dd className="font-semibold text-[#FFFFFF] tabular-nums">
            {formatRupiah(view.S)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[#C4C3CA]">Uang dingin (D)</dt>
          <dd className="font-semibold text-[#FFFFFF] tabular-nums">
            {formatRupiah(view.D)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[#C4C3CA]">Rencana terbuka (R)</dt>
          <dd className="font-semibold text-[#FFFFFF] tabular-nums">
            {formatRupiah(view.R)}
          </dd>
        </div>
      </dl>

      <div className="pb-3 border-b border-[#373544]">
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#0B051D]/80 border border-[#373544] px-3.5 py-2.5 mb-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-8 w-8 rounded-full bg-[#1D192A] inline-flex items-center justify-center text-[#FFD0E2] shrink-0">
              <Mic className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#FFFFFF] truncate">
                Wishlist: Mic
              </p>
              <p className="text-xs text-[#C4C3CA] tabular-nums">
                {formatRupiah(WISH_PRICE)}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={includeWish}
            aria-label="Masukkan Wish Mic Rp750.000 ke estimasi"
            onClick={() => {
              setIncludeWish((prev) => {
                const next = !prev;
                if (!next) setUseColdSavings(false);
                return next;
              });
            }}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              includeWish ? "bg-[#FFA8CD]" : "bg-[#373544]"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-[#FFFFFF] transition-transform ${
                includeWish ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        <div className="flex items-baseline justify-between gap-3 mb-2">
          <p className="text-sm text-[#E2E2E7]">Sisa uang bebas (F)</p>
          <p
            className={`font-display text-lg sm:text-xl font-bold tabular-nums text-right ${
              isDeficit ? "text-[#FFD0E2]" : "text-[#FFFFFF]"
            }`}
          >
            {formatRupiah(view.F)}
            {isDeficit ? (
              <span className="ml-1.5 text-xs font-semibold text-[#FFD0E2]">
                (Defisit)
              </span>
            ) : null}
          </p>
        </div>

        {includeWish ? (
          <button
            type="button"
            onClick={() => setUseColdSavings((prev) => !prev)}
            aria-pressed={useColdSavings}
            className="w-full min-h-10 rounded-xl border border-[#373544] bg-[#0B051D]/80 px-3.5 py-2 text-left text-xs text-[#E2E2E7] hover:border-[#FFD0E2] transition-colors cursor-pointer"
          >
            {useColdSavings
              ? `Cadangan uang dingin aktif (${formatRupiah(view.H)}). Tabungan tersedia (T) jadi ${formatRupiah(view.T)}. Ketuk untuk melepas.`
              : "Setujui cadangan uang dingin Rp450.000? Tabungan tersedia (T) jadi Rp50.000."}
          </button>
        ) : (
          <p className="text-xs text-[#C4C3CA]">
            Rencana wajib aman. Uang dingin utuh (T:{" "}
            <span className="tabular-nums">{formatRupiah(view.T)}</span>).
          </p>
        )}
      </div>

      <p className="mt-2.5 text-[11px] text-[#C4C3CA] tabular-nums">
        Cek silang: {formatRupiah(view.S)} = {formatRupiah(view.F)} +{" "}
        {formatRupiah(view.R)} + {formatRupiah(view.T)}
      </p>
    </div>
  );
}
