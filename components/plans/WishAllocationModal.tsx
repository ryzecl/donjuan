"use client";

import { dialogFocus } from "@/components/app/dialogFocus";

import { useEffect, useMemo, useState, useTransition } from "react";
import { allocateWishAction, releaseWishAction } from "@/app/actions/wishes";
import { formatRupiah, parseRupiahInput } from "@/lib/finance/currency";
import { simulateWishAllocation } from "@/lib/finance/engine";
import type { FinancialSnapshot } from "@/lib/finance/types";

export interface WishAllocationTarget {
  wishId: string;
  name: string;
  estimatedAmount: number;
  existingPlanId: string | null;
  existingTargetOn: string | null;
  existingReservedSavings: number;
}

export function WishAllocationModal({
  wish,
  snapshot,
  onClose,
  onSuccess,
}: {
  wish: WishAllocationTarget;
  snapshot: FinancialSnapshot;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const isAlreadyAllocated = Boolean(wish.existingPlanId);
  const [requestId] = useState(() => crypto.randomUUID());
  const [releaseRequestId] = useState(() => crypto.randomUUID());
  const [targetOn, setTargetOn] = useState(
    wish.existingTargetOn ?? snapshot.as_of
  );

  const isInActiveScope = targetOn < snapshot.scope_end_exclusive;

  const simulation = useMemo(
    () =>
      simulateWishAllocation(snapshot, wish.estimatedAmount, {
        alreadyIncluded:
          isAlreadyAllocated &&
          (wish.existingTargetOn ?? "") < snapshot.scope_end_exclusive,
        currentReserved: wish.existingReservedSavings,
      }),
    [
      snapshot,
      wish.estimatedAmount,
      isAlreadyAllocated,
      wish.existingTargetOn,
      wish.existingReservedSavings,
    ]
  );

  const [reservedRaw, setReservedRaw] = useState(
    String(
      isAlreadyAllocated
        ? wish.existingReservedSavings
        : 0
    )
  );
  const [savingsApproved, setSavingsApproved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const parsedReserved = useMemo(() => {
    if (!isInActiveScope) return 0;
    if (!reservedRaw.trim()) return 0;
    try {
      return parseRupiahInput(reservedRaw, { allowZero: true });
    } catch {
      return null;
    }
  }, [isInActiveScope, reservedRaw]);

  const needsApproval =
    isInActiveScope &&
    parsedReserved !== null &&
    parsedReserved > wish.existingReservedSavings;

  const projectedF = useMemo(() => {
    if (!isInActiveScope) return snapshot.F;
    const res = parsedReserved ?? 0;
    return simulation.afterWithoutSavings.F + res;
  }, [isInActiveScope, parsedReserved, simulation.afterWithoutSavings.F, snapshot.F]);

  const projectedT = useMemo(() => {
    if (!isInActiveScope) return snapshot.T;
    const res = parsedReserved ?? 0;
    return simulation.afterWithoutSavings.T - res;
  }, [isInActiveScope, parsedReserved, simulation.afterWithoutSavings.T, snapshot.T]);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (isInActiveScope && parsedReserved === null) {
      setError("Masukkan nominal cadangan tabungan yang valid.");
      return;
    }
    if (needsApproval && !savingsApproved) {
      setError(
        "Centang persetujuan untuk mencadangkan sebagian tabungan uang dingin."
      );
      return;
    }

    startTransition(async () => {
      const res = await allocateWishAction({
        requestId,
        wishId: wish.wishId,
        targetOn,
        reservedSavingsRaw: isInActiveScope ? reservedRaw : "0",
        savingsApproved,
        expectedVersion: snapshot.data_version,
      });
      if (!res.ok) {
        setError(res.message ?? "Alokasi wish belum berhasil disimpan.");
        return;
      }
      onSuccess?.();
      onClose();
    });
  }

  function handleRelease() {
    setError(null);
    startTransition(async () => {
      const res = await releaseWishAction({
        requestId: releaseRequestId,
        wishId: wish.wishId,
        expectedVersion: snapshot.data_version,
      });
      if (!res.ok) {
        setError(res.message ?? "Gagal melepas wish dari rencana.");
        return;
      }
      onSuccess?.();
      onClose();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B051D]/50 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogFocus}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wish-alloc-title"
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-[32px] sm:rounded-[32px] bg-[#FFFFFF] border border-[#E2E2E7] p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#615F6D]">
              Simulasi tanpa mengunci tabungan sebelum kamu setuju
            </p>
            <h2
              id="wish-alloc-title"
              className="font-display text-xl font-bold text-[#0B051D]"
            >
              Masukkan {wish.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-full text-sm font-medium text-[#373544] hover:bg-[#F3F3F5]"
            aria-label="Tutup dialog"
          >
            Tutup
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="alloc-target"
              className="block text-sm font-medium text-[#0B051D]"
            >
              Tanggal target
            </label>
            <input
              id="alloc-target"
              type="date"
              value={targetOn}
              onChange={(e) => setTargetOn(e.target.value)}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
              required
            />
            <p className="text-xs text-[#615F6D]">
              {isInActiveScope
                ? "Target masuk periode aktif, sehingga akan dihitung ke R dan F."
                : "Target berada di bulan mendatang. Hanya muncul di Proyeksi dan tidak mengunci tabungan sekarang."}
            </p>
          </div>

          <div className="rounded-2xl bg-[#F3F3F5] p-4 space-y-2 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#615F6D]">Harga wish</span>
              <span className="font-bold text-[#0B051D] tabular-nums">
                {formatRupiah(wish.estimatedAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#615F6D]">Sisa bebas (F) sekarang</span>
              <span className="font-semibold text-[#0B051D] tabular-nums">
                {formatRupiah(snapshot.F)}
              </span>
            </div>
            {isInActiveScope ? (
              <>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E2E7]">
                  <span className="text-[#615F6D]">
                    Proyeksi F setelah masuk
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      projectedF < 0 ? "text-[#931414]" : "text-[#0B051D]"
                    }`}
                  >
                    {formatRupiah(projectedF)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#615F6D]">
                    Proyeksi tabungan tersedia (T)
                  </span>
                  <span className="font-semibold text-[#0B051D] tabular-nums">
                    {formatRupiah(projectedT)}
                  </span>
                </div>
              </>
            ) : null}
          </div>

          {isInActiveScope ? (
            <div className="space-y-2 rounded-2xl border border-[#E2E2E7] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="alloc-reserved"
                  className="text-sm font-medium text-[#0B051D]"
                >
                  Cadangan uang dingin (Rp)
                </label>
                {simulation.suggestedReserve > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setReservedRaw(String(simulation.suggestedReserve))
                    }
                    className="min-h-9 px-3 rounded-full bg-[#F3F3F5] text-xs font-medium text-[#0B051D] hover:bg-[#E2E2E7]"
                  >
                    Pakai saran: {formatRupiah(simulation.suggestedReserve)}
                  </button>
                ) : null}
              </div>

              <input
                id="alloc-reserved"
                type="text"
                inputMode="numeric"
                value={reservedRaw}
                onChange={(e) => setReservedRaw(e.target.value)}
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
              />
              <p className="text-xs text-[#615F6D]">
                Maksimal{" "}
                {formatRupiah(
                  Math.min(
                    wish.estimatedAmount,
                    Math.max(0, simulation.afterWithoutSavings.T)
                  )
                )}
                . Saran hanya menutup kekurangan wish ini, bukan defisit lama.
              </p>

              {needsApproval ? (
                <label className="mt-2 flex items-start gap-2.5 text-sm text-[#664600] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={savingsApproved}
                    onChange={(e) => setSavingsApproved(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#0B051D]"
                  />
                  <span>
                    Saya setuju mencadangkan{" "}
                    <strong className="tabular-nums">
                      {formatRupiah(parsedReserved ?? 0)}
                    </strong>{" "}
                    dari uang dingin untuk wish ini.
                  </span>
                </label>
              ) : null}
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="text-sm text-[#931414]">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {isAlreadyAllocated ? (
              <button
                type="button"
                onClick={handleRelease}
                disabled={isPending}
                className="min-h-11 px-4 inline-flex items-center justify-center rounded-full border border-[#931414] text-sm font-medium text-[#931414] hover:bg-[#F3F3F5] disabled:opacity-60"
              >
                Lepas dari rencana
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 px-5 inline-flex items-center justify-center rounded-full border border-[#E2E2E7] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="min-h-11 px-6 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A] disabled:opacity-60"
              >
                {isPending ? "Menyimpan..." : "Simpan alokasi"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
