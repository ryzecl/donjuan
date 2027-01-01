"use client";

import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  correctTransactionAction,
  voidTransactionAction,
} from "@/app/actions/transactions";
import {
  formatRupiah,
  formatRupiahInput,
  parseRupiahInput,
} from "@/lib/finance/currency";
import {
  INCOME_SOURCE_LABELS,
  type Direction,
  type IncomeSource,
} from "@/lib/finance/types";
import type { TxCategoryOption } from "./TransactionFormModal";

export interface TransactionListItem {
  id: string;
  direction: Direction;
  amount: number;
  occurredOn: string;
  source: IncomeSource | null;
  categoryId: string | null;
  description: string | null;
  planId: string | null;
  withdrawalAmount: number;
}

const INCOME_SOURCES = Object.keys(INCOME_SOURCE_LABELS) as IncomeSource[];

export function TransactionDetailModal({
  item,
  onClose,
  onUpdated,
  categories,
  trackingStart,
  today,
  activePeriodStart,
  dataVersion,
}: {
  item: TransactionListItem | null;
  onClose: () => void;
  onUpdated: () => void;
  categories: TxCategoryOption[];
  trackingStart: string;
  today: string;
  activePeriodStart?: string;
  dataVersion: number;
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const requestIdRef = useRef<string | null>(null);

  const [amountRaw, setAmountRaw] = useState(() =>
    item ? formatRupiahInput(String(item.amount)) : ""
  );
  const [occurredOn, setOccurredOn] = useState(item?.occurredOn ?? "");
  const [source, setSource] = useState<IncomeSource>(item?.source ?? "gaji");
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [withdrawalRaw, setWithdrawalRaw] = useState(() =>
    item ? formatRupiahInput(String(item.withdrawalAmount)) : "0"
  );
  const [savingsApproved, setSavingsApproved] = useState(false);
  const [confirmVoid, setConfirmVoid] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [item, onClose]);

  const parsedAmount = useMemo(() => {
    try {
      return parseRupiahInput(amountRaw);
    } catch {
      return null;
    }
  }, [amountRaw]);

  const parsedWithdrawal = useMemo(() => {
    if (!withdrawalRaw.trim()) return 0;
    try {
      return parseRupiahInput(withdrawalRaw, { allowZero: true });
    } catch {
      return 0;
    }
  }, [withdrawalRaw]);

  if (!item) return null;

  const needsApproval =
    item.direction === "expense" && parsedWithdrawal > item.withdrawalAmount;
  const amountChanged = parsedAmount !== null && parsedAmount !== item.amount;

  async function handleSaveCorrection(event: React.FormEvent) {
    event.preventDefault();
    if (!item) return;
    setError(null);
    if (needsApproval && !savingsApproved) {
      setError("Centang persetujuan tambahan uang dingin untuk menyimpan koreksi.");
      return;
    }
    if (!requestIdRef.current) {
      requestIdRef.current = crypto.randomUUID();
    }
    setSubmitting(true);
    try {
      const res = await correctTransactionAction({
        requestId: requestIdRef.current,
        transactionId: item.id,
        direction: item.direction,
        amountRaw,
        occurredOn,
        source: item.direction === "income" ? source : null,
        categoryId: item.direction === "expense" ? categoryId : null,
        description,
        withdrawalAmountRaw:
          item.direction === "expense" ? withdrawalRaw : null,
        savingsApproved,
        expectedVersion: dataVersion,
      });
      if (!res.ok) {
        setError(res.message ?? "Koreksi belum berhasil disimpan.");
        setSubmitting(false);
        return;
      }
      setSubmitting(false);
      onUpdated();
    } catch {
      setError("Koneksi terputus saat menyimpan koreksi. Coba lagi.");
      setSubmitting(false);
    }
  }

  async function handleConfirmVoid() {
    if (!item) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await voidTransactionAction({
        requestId: crypto.randomUUID(),
        transactionId: item.id,
        expectedVersion: dataVersion,
      });
      if (!res.ok) {
        setError(res.message ?? "Transaksi belum bisa dihapus.");
        setSubmitting(false);
        return;
      }
      setSubmitting(false);
      onUpdated();
    } catch {
      setError("Koneksi terputus saat menghapus transaksi. Coba lagi.");
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B051D]/50 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tx-detail-title"
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-[32px] sm:rounded-[32px] bg-[#FFFFFF] border border-[#E2E2E7] p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E2E2E7]">
          <h2
            id="tx-detail-title"
            className="font-display text-xl font-bold text-[#0B051D]"
          >
            Detail & koreksi
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="h-11 w-11 inline-flex items-center justify-center rounded-full hover:bg-[#F3F3F5] text-[#0B051D] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#F3F3F5] p-4 text-sm space-y-1">
          <p className="text-[#615F6D]">
            {item.direction === "income" ? "Uang masuk" : "Uang keluar"}
            {item.planId ? " (terhubung ke rencana)" : ""}
          </p>
          <p className="font-semibold text-[#0B051D] tabular-nums">
            Nilai lama: {formatRupiah(item.amount)} ({item.occurredOn})
          </p>
          {amountChanged ? (
            <p className="text-[#373544] tabular-nums">
              Nilai baru: {formatRupiah(parsedAmount)}
            </p>
          ) : null}
        </div>

        {activePeriodStart && item.occurredOn < activePeriodStart ? (
          <div
            role="status"
            className="rounded-2xl border border-[#664600] bg-[#FFFFFF] p-3.5 text-xs text-[#664600] leading-relaxed"
          >
            Transaksi ini berada di periode yang sudah ditutup. Koreksi atau
            penghapusan akan menghitung ulang laporan aktual berdasarkan
            tanggal, sementara ringkasan asli (snapshot) dan setoran penutupan
            tetap dipertahankan. Perubahan yang membuat saldo historis tidak
            valid akan ditolak.
          </div>
        ) : null}

        {confirmVoid ? (
          <div className="rounded-2xl border border-[#931414] bg-[#FFFFFF] p-4 space-y-3">
            <p className="text-sm font-semibold text-[#931414]">
              Hapus transaksi ini?
            </p>
            <p className="text-sm text-[#373544] leading-relaxed">
              Saldo akan dikembalikan ke posisi sebelumnya
              {item.withdrawalAmount > 0
                ? `, penarikan uang dingin ${formatRupiah(item.withdrawalAmount)} ikut dibatalkan`
                : ""}
              {item.planId
                ? ", dan rencana yang terhubung akan dibuka kembali tanpa cadangan lama."
                : "."}
            </p>
            {error ? (
              <p role="alert" className="text-sm text-[#931414]">
                {error}
              </p>
            ) : null}
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setConfirmVoid(false)}
                disabled={submitting}
                className="flex-1 min-h-11 rounded-full border border-[#0B051D] bg-[#FFFFFF] text-sm font-medium text-[#0B051D] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmVoid}
                disabled={submitting}
                className="flex-1 min-h-11 rounded-full bg-[#931414] text-sm font-medium text-[#FFFFFF] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Menghapus..." : "Ya, hapus transaksi"}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveCorrection} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-amount"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Nominal
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#615F6D]">
                  Rp
                </span>
                <input
                  id="edit-amount"
                  type="text"
                  inputMode="numeric"
                  value={amountRaw}
                  onChange={(e) => {
                    setAmountRaw(formatRupiahInput(e.target.value));
                    requestIdRef.current = null;
                  }}
                  required
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] pl-10 pr-3.5 py-2.5 text-base tabular-nums text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
                />
              </div>
            </div>

            {item.direction === "income" ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-source"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Sumber
                </label>
                <select
                  id="edit-source"
                  value={source}
                  onChange={(e) => {
                    setSource(e.target.value as IncomeSource);
                    requestIdRef.current = null;
                  }}
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
                >
                  {INCOME_SOURCES.map((key) => (
                    <option key={key} value={key}>
                      {INCOME_SOURCE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-category"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Kategori
                </label>
                <select
                  id="edit-category"
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    requestIdRef.current = null;
                  }}
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                      {cat.archivedAt ? " (diarsipkan)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="edit-desc"
                className="block text-sm font-medium text-[#0B051D]"
              >
                {item.direction === "expense" ? "Tujuan singkat" : "Catatan"}
              </label>
              <input
                id="edit-desc"
                type="text"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  requestIdRef.current = null;
                }}
                maxLength={200}
                required={item.direction === "expense"}
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-date"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Tanggal
              </label>
              <input
                id="edit-date"
                type="date"
                value={occurredOn}
                min={trackingStart}
                max={today}
                onChange={(e) => {
                  setOccurredOn(e.target.value);
                  requestIdRef.current = null;
                }}
                required
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base tabular-nums text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              />
            </div>

            {item.direction === "expense" &&
            (item.withdrawalAmount > 0 || item.planId) ? (
              <div className="space-y-2 rounded-2xl bg-[#F3F3F5] p-3.5">
                <label
                  htmlFor="edit-withdrawal"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Penarikan uang dingin terkait
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#615F6D]">
                    Rp
                  </span>
                  <input
                    id="edit-withdrawal"
                    type="text"
                    inputMode="numeric"
                    value={withdrawalRaw}
                    onChange={(e) => {
                      setWithdrawalRaw(formatRupiahInput(e.target.value));
                      requestIdRef.current = null;
                    }}
                    className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] pl-10 pr-3.5 py-2.5 text-base tabular-nums text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
                  />
                </div>
                {needsApproval ? (
                  <label className="flex items-start gap-2.5 text-sm text-[#0B051D] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={savingsApproved}
                      onChange={(e) => setSavingsApproved(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-[#0B051D]"
                    />
                    <span>
                      Setujui tambahan penarikan uang dingin menjadi{" "}
                      <strong className="tabular-nums">
                        {formatRupiah(parsedWithdrawal)}
                      </strong>
                      .
                    </span>
                  </label>
                ) : null}
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="rounded-2xl border border-[#931414] bg-[#FFFFFF] p-3 text-sm text-[#931414]"
              >
                {error}
              </div>
            ) : null}

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmVoid(true)}
                disabled={submitting}
                className="min-h-11 px-5 rounded-full border border-[#931414] bg-[#FFFFFF] text-sm font-medium text-[#931414] hover:bg-[#F3F3F5] cursor-pointer"
              >
                Hapus
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 min-h-11 rounded-full bg-[#FFA8CD] px-5 py-2.5 text-base font-medium text-[#0B051D] hover:bg-[#FFD0E2] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Menyimpan..." : "Simpan koreksi"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
