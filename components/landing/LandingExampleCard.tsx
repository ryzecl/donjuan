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
  const [includeWish, setIncludeWish] = useState(false);
  const [useColdSavings, setUseColdSavings] = useState(false);

  const simulation = simulateWishAllocation(BASE_POSITION, WISH_PRICE);

  const view: BalancePosition = !includeWish
    ? BASE_POSITION
    : useColdSavings
      ? simulation.afterWithSuggested
      : simulation.afterWithoutSavings;

  const isDeficit = view.F < 0;

  return (
    <div className="flex h-full flex-col justify-center gap-4 p-5 text-[#0B051D] sm:gap-6 sm:p-9">
      <div aria-live="polite" aria-atomic="true">
        <p className="text-sm font-semibold">Simulasi beli mikrofon</p>
        <p className="mt-4 text-sm">{isDeficit ? "Masih kurang" : "Sisa uang bebas"}</p>
        <p className="font-display text-[clamp(1.8rem,4vw,3rem)] font-bold tracking-tight tabular-nums">
          {formatRupiah(Math.abs(view.F))}
        </p>
      </div>
      <dl className="space-y-2 border-y border-[#0B051D]/20 py-4 text-sm sm:text-base">
        {([
          ["Saldo", view.S],
          ["Tabungan tersedia", view.T],
          ["Total rencana", view.R],
        ] as const).map(([label, amount]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-2">
            <dt>{label}</dt>
            <dd className="font-semibold tabular-nums">{formatRupiah(amount)}</dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        role="switch"
        aria-checked={includeWish}
        aria-label="Masukkan mikrofon Rp750.000 ke rencana"
        onClick={() => {
          setIncludeWish(!includeWish);
          setUseColdSavings(false);
        }}
        className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl bg-white p-3 text-left"
      >
        <Mic className="hidden shrink-0 sm:block" aria-hidden="true" />
        <span className="flex-1 text-sm">
          <strong className="block">Beli mikrofon</strong>
          {formatRupiah(WISH_PRICE)}
        </span>
        <span className={`flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${includeWish ? "bg-[#0B051D]" : "bg-[#767484]"}`}>
          <span className={`size-5 rounded-full bg-white transition-transform ${includeWish ? "translate-x-6" : "translate-x-1"}`} />
        </span>
      </button>
      <div className="flex min-h-12 items-center text-sm">
        {includeWish ? (
          <button
            type="button"
            onClick={() => setUseColdSavings(!useColdSavings)}
            className="min-h-12 w-full cursor-pointer rounded-full bg-[#0B051D] px-3 py-2 font-semibold text-white hover:bg-[#373544]"
          >
            {useColdSavings ? "Batalkan pemakaian tabungan" : `Pakai ${formatRupiah(-view.F)} dari tabungan`}
          </button>
        ) : (
          <p>Mau mulai podcast? Coba nyalain opsi beli mikrofon, terus lihat sisanya.</p>
        )}
      </div>
    </div>
  );
}
