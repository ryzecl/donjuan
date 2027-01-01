"use client";

import { dialogFocus } from "@/components/app/dialogFocus";

import { useEffect, useMemo, useState, useTransition } from "react";
import { settlePlanAction } from "@/app/actions/plans";
import { formatRupiah, parseRupiahInput } from "@/lib/finance/currency";
import { computeDefaultPurchaseWithdrawal } from "@/lib/finance/engine";
import {
  PLAN_GROUP_LABELS,
  type Direction,
  type FinancialSnapshot,
  type PlanGroupKind,
} from "@/lib/finance/types";

export interface SettlePlanTarget {
  id: string;
  direction: Direction;
  name: string;
  amount: number;
  categoryId: string | null;
  groupKind: PlanGroupKind | null;
  reservedSavings: number;
  targetOn: string;
}

export interface CategoryOption {
  id: string;
  name: string;
  archivedAt: string | null;
}

export function SettlePlanModal({
  plan,
  snapshot,
  categories,
  trackingStart,
  onClose,
  onSuccess,
}: {
  plan: SettlePlanTarget;
  snapshot: FinancialSnapshot;
  categories: CategoryOption[];
  trackingStart: string;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const isExpense = plan.direction === "expense";
  const isInActiveScope = plan.targetOn < snapshot.scope_end_exclusive;
  const freeBeforeItem = isExpense && isInActiveScope
    ? snapshot.F + plan.amount - plan.reservedSavings
    : snapshot.F;

  const initialWithdrawal = useMemo(() => {
    if (!isExpense) return 0;
    return computeDefaultPurchaseWithdrawal({
      actualAmount: plan.amount,
      freeBalanceBeforeItem: freeBeforeItem,
      itemReservedSavings: plan.reservedSavings,
    });
  }, [isExpense, plan.amount, freeBeforeItem, plan.reservedSavings]);

  const [requestId] = useState(() => crypto.randomUUID());
  const [actualAmountRaw, setActualAmountRaw] = useState(String(plan.amount));
  const [occurredOn, setOccurredOn] = useState(snapshot.as_of);
  const [categoryId, setCategoryId] = useState(
    plan.categoryId ?? categories.find((c) => !c.archivedAt)?.id ?? ""
  );
  const [description, setDescription] = useState(plan.name);
  const [withdrawalRaw, setWithdrawalRaw] = useState(
    initialWithdrawal > 0 ? String(initialWithdrawal) : "0"
  );
  const [withdrawalEdited, setWithdrawalEdited] = useState(false);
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

  const parsedActual = useMemo(() => {
    try {
      return parseRupiahInput(actualAmountRaw);
    } catch {
      return null;
    }
  }, [actualAmountRaw]);

  const suggestedWithdrawal = useMemo(() => {
    if (!isExpense || parsedActual === null) return 0;
    return computeDefaultPurchaseWithdrawal({
      actualAmount: parsedActual,
      freeBalanceBeforeItem: freeBeforeItem,
      itemReservedSavings: plan.reservedSavings,
    });
  }, [isExpense, parsedActual, freeBeforeItem, plan.reservedSavings]);

  const effectiveWithdrawalRaw = withdrawalEdited
    ? withdrawalRaw
    : String(suggestedWithdrawal);

  const parsedWithdrawal = useMemo(() => {
    if (!isExpense) return 0;
    if (!effectiveWithdrawalRaw.trim()) return 0;
    try {
      return parseRupiahInput(effectiveWithdrawalRaw, { allowZero: true });
    } catch {
      return null;
    }
  }, [isExpense, effectiveWithdrawalRaw]);

  const maxWithdrawal = Math.max(0, snapshot.T + plan.reservedSavings);
  const needsApproval =
    isExpense &&
    parsedWithdrawal !== null &&
    parsedWithdrawal > plan.reservedSavings;
  const variance = parsedActual !== null ? parsedActual - plan.amount : null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (parsedActual === null) {
      setError("Masukkan nominal aktual yang valid.");
      return;
    }
    if (isExpense && parsedWithdrawal === null) {
      setError("Masukkan nominal penarikan tabungan yang valid.");
      return;
    }
    if (needsApproval && !savingsApproved) {
      setError(
        "Centang persetujuan untuk mengambil tambahan dari tabungan uang dingin."
      );
      return;
    }

    startTransition(async () => {
      const res = await settlePlanAction({
        requestId,
        planId: plan.id,
        actualAmountRaw,
        occurredOn,
        categoryId: isExpense ? categoryId : null,
        description,
        withdrawalAmountRaw: isExpense ? effectiveWithdrawalRaw : "0",
        savingsApproved,
        expectedVersion: snapshot.data_version,
      });

      if (!res.ok) {
        setError(res.message ?? "Realisasi belum berhasil disimpan.");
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
        aria-labelledby="settle-plan-title"
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-[32px] sm:rounded-[32px] bg-[#FFFFFF] border border-[#E2E2E7] p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#615F6D]">
              {isExpense
                ? plan.groupKind
                  ? PLAN_GROUP_LABELS[plan.groupKind]
                  : "Rencana keluar"
                : "Estimasi masuk"}
            </p>
            <h2
              id="settle-plan-title"
              className="font-display text-xl font-bold text-[#0B051D]"
            >
              {isExpense ? `Bayar ${plan.name}` : `Realisasikan ${plan.name}`}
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-2xl bg-[#F3F3F5] p-4 text-sm space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#615F6D]">Estimasi rencana</span>
              <span className="font-bold text-[#0B051D] tabular-nums">
                {formatRupiah(plan.amount)}
              </span>
            </div>
            {isExpense && plan.reservedSavings > 0 ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#615F6D]">Cadangan uang dingin</span>
                <span className="font-semibold text-[#0B051D] tabular-nums">
                  {formatRupiah(plan.reservedSavings)}
                </span>
              </div>
            ) : null}
            {variance !== null && variance !== 0 ? (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E2E2E7]">
                <span className="text-[#615F6D]">Selisih dari rencana</span>
                <span
                  className={`font-semibold tabular-nums ${
                    variance > 0
                      ? isExpense
                        ? "text-[#931414]"
                        : "text-[#046234]"
                      : isExpense
                        ? "text-[#046234]"
                        : "text-[#664600]"
                  }`}
                >
                  {variance > 0 ? "+" : ""}
                  {formatRupiah(variance)}
                </span>
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settle-amount"
              className="block text-sm font-medium text-[#0B051D]"
            >
              Nominal aktual (Rp)
            </label>
            <input
              id="settle-amount"
              type="text"
              inputMode="numeric"
              value={actualAmountRaw}
              onChange={(e) => setActualAmountRaw(e.target.value)}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="settle-date"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Tanggal aktual
              </label>
              <input
                id="settle-date"
                type="date"
                min={trackingStart}
                max={snapshot.as_of}
                value={occurredOn}
                onChange={(e) => setOccurredOn(e.target.value)}
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                required
              />
            </div>

            {isExpense ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="settle-category"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Kategori
                </label>
                <select
                  id="settle-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                  required
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                      {cat.archivedAt ? " (diarsipkan)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settle-description"
              className="block text-sm font-medium text-[#0B051D]"
            >
              Catatan transaksi
            </label>
            <input
              id="settle-description"
              type="text"
              maxLength={120}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
              required
            />
          </div>

          {isExpense ? (
            <div className="space-y-2 rounded-2xl border border-[#E2E2E7] p-4">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="settle-withdrawal"
                  className="text-sm font-medium text-[#0B051D]"
                >
                  Ambil dari tabungan uang dingin (Rp)
                </label>
                <span className="text-xs text-[#615F6D] tabular-nums">
                  Maks {formatRupiah(maxWithdrawal)}
                </span>
              </div>
              <input
                id="settle-withdrawal"
                type="text"
                inputMode="numeric"
                value={effectiveWithdrawalRaw}
                onChange={(e) => {
                  setWithdrawalEdited(true);
                  setWithdrawalRaw(e.target.value);
                }}
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
              />
              <p className="text-xs text-[#615F6D]">
                Saran otomatis mengikuti kekurangan setelah uang bebas sebelum
                item ini, dibatasi cadangan yang sudah disetujui.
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
                    Saya setuju mengambil{" "}
                    <strong className="tabular-nums">
                      {formatRupiah(
                        (parsedWithdrawal ?? 0) - plan.reservedSavings
                      )}
                    </strong>{" "}
                    tambahan dari tabungan uang dingin.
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

          <div className="flex items-center justify-end gap-2 pt-2">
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
              {isPending
                ? "Menyimpan..."
                : isExpense
                  ? "Simpan pembayaran"
                  : "Simpan pemasukan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
