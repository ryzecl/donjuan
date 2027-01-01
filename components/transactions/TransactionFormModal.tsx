"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { saveTransactionAction } from "@/app/actions/transactions";
import {
  formatRupiah,
  formatRupiahInput,
  parseRupiahInput,
} from "@/lib/finance/currency";
import {
  INCOME_SOURCE_LABELS,
  type Direction,
  type FinancialSnapshot,
  type IncomeSource,
} from "@/lib/finance/types";

export interface TxCategoryOption {
  id: string;
  name: string;
  archivedAt: string | null;
}

export interface TxOpenPlanOption {
  id: string;
  direction: Direction;
  name: string;
  amount: number;
  source: IncomeSource | null;
  categoryId: string | null;
  reservedSavings: number;
  groupKind: string | null;
}

const INCOME_SOURCES = Object.keys(INCOME_SOURCE_LABELS) as IncomeSource[];

export function TransactionFormModal({
  open,
  initialDirection,
  onClose,
  onSaved,
  snapshot,
  trackingStart,
  categories,
  openPlans,
}: {
  open: boolean;
  initialDirection: Direction;
  onClose: () => void;
  onSaved: () => void;
  snapshot: FinancialSnapshot;
  trackingStart: string;
  categories: TxCategoryOption[];
  openPlans: TxOpenPlanOption[];
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const requestIdRef = useRef<string | null>(null);
  const lastFingerprintRef = useRef<string>("");

  const activeCategories = useMemo(
    () => categories.filter((c) => !c.archivedAt),
    [categories]
  );

  const [direction, setDirection] = useState<Direction>(initialDirection);
  const [amountRaw, setAmountRaw] = useState("");
  const [occurredOn, setOccurredOn] = useState(snapshot.as_of);
  const [source, setSource] = useState<IncomeSource>("gaji");
  const [categoryId, setCategoryId] = useState(activeCategories[0]?.id ?? "");
  const [description, setDescription] = useState("");
  const [planId, setPlanId] = useState("");
  const [withdrawalRaw, setWithdrawalRaw] = useState("");
  const [savingsApproved, setSavingsApproved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const matchingPlans = useMemo(
    () => openPlans.filter((p) => p.direction === direction),
    [openPlans, direction]
  );

  const selectedPlan = useMemo(
    () => matchingPlans.find((p) => p.id === planId) ?? null,
    [matchingPlans, planId]
  );

  const parsedAmount = useMemo(() => {
    if (!amountRaw.trim()) return null;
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

  if (!open) return null;

  const isFutureDate = occurredOn > snapshot.as_of;
  const exceedsActive =
    direction === "expense" &&
    parsedAmount !== null &&
    parsedAmount - parsedWithdrawal > snapshot.A;
  const exceedsFree =
    direction === "expense" &&
    parsedAmount !== null &&
    !exceedsActive &&
    parsedAmount >
      snapshot.F +
        (selectedPlan ? selectedPlan.amount - selectedPlan.reservedSavings : 0) +
        parsedWithdrawal;

  const estimateVariance =
    selectedPlan && parsedAmount !== null
      ? selectedPlan.amount - parsedAmount
      : null;

  function handlePlanChange(nextPlanId: string) {
    setPlanId(nextPlanId);
    const chosen = matchingPlans.find((p) => p.id === nextPlanId);
    if (!chosen) return;
    setAmountRaw(formatRupiahInput(String(chosen.amount)));
    setDescription(chosen.name);
    if (direction === "income" && chosen.source) {
      setSource(chosen.source);
    }
    if (direction === "expense" && chosen.categoryId) {
      setCategoryId(chosen.categoryId);
    }
    if (chosen.reservedSavings > 0) {
      setWithdrawalRaw(formatRupiahInput(String(chosen.reservedSavings)));
      setSavingsApproved(false);
    } else {
      setWithdrawalRaw("");
      setSavingsApproved(false);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (isFutureDate) {
      setError(
        "Tanggal mendatang sebaiknya dicatat di halaman Rencana, bukan transaksi aktual."
      );
      return;
    }
    if (parsedAmount === null) {
      setError("Masukkan nominal rupiah bulat lebih dari Rp0.");
      return;
    }
    if (exceedsActive) {
      setError(
        "Saldo aktif tidak cukup untuk pengeluaran ini. Kurangi nominal atau tarik tabungan terlebih dahulu."
      );
      return;
    }
    if (direction === "expense" && parsedWithdrawal > 0 && !savingsApproved) {
      setError("Centang persetujuan penggunaan uang dingin sebelum menyimpan.");
      return;
    }

    const fingerprint = JSON.stringify({
      direction,
      amountRaw,
      occurredOn,
      source,
      categoryId,
      description,
      planId,
      withdrawalRaw,
      savingsApproved,
    });
    if (!requestIdRef.current || lastFingerprintRef.current !== fingerprint) {
      requestIdRef.current = crypto.randomUUID();
      lastFingerprintRef.current = fingerprint;
    }

    setSubmitting(true);
    try {
      const result = await saveTransactionAction({
        requestId: requestIdRef.current,
        direction,
        amountRaw,
        occurredOn,
        source: direction === "income" ? source : null,
        categoryId: direction === "expense" ? categoryId : null,
        description: description.trim() || null,
        planId: planId || null,
        withdrawalAmountRaw:
          direction === "expense" && planId ? withdrawalRaw : "",
        savingsApproved,
        expectedVersion: snapshot.data_version,
      });

      if (!result.ok) {
        setError(result.message ?? "Transaksi belum berhasil disimpan.");
        setSubmitting(false);
        return;
      }

      setSubmitting(false);
      onSaved();
    } catch {
      setError("Koneksi terputus saat menyimpan. Coba kirim ulang.");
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
        aria-labelledby="tx-modal-title"
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-[32px] sm:rounded-[32px] bg-[#FFFFFF] border border-[#E2E2E7] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E2E2E7]">
          <h2
            id="tx-modal-title"
            className="font-display text-xl font-bold text-[#0B051D]"
          >
            Catat transaksi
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

        <form onSubmit={handleSubmit} className="pt-5 space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-full bg-[#F3F3F5] p-1">
            {(["expense", "income"] as Direction[]).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => {
                  setDirection(dir);
                  setPlanId("");
                  setWithdrawalRaw("");
                  setSavingsApproved(false);
                  setError(null);
                }}
                aria-pressed={direction === dir}
                className={`min-h-11 rounded-full text-sm font-medium transition-colors cursor-pointer ${
                  direction === dir
                    ? "bg-[#0B051D] text-[#FFFFFF]"
                    : "text-[#373544] hover:text-[#0B051D]"
                }`}
              >
                {dir === "expense" ? "Uang keluar" : "Uang masuk"}
              </button>
            ))}
          </div>

          {matchingPlans.length > 0 ? (
            <div className="space-y-1.5">
              <label
                htmlFor="tx-plan"
                className="block text-sm font-medium text-[#0B051D]"
              >
                {direction === "expense"
                  ? "Hubungkan ke rencana terbuka (opsional)"
                  : "Cocokkan estimasi pemasukan (opsional)"}
              </label>
              <select
                id="tx-plan"
                value={planId}
                onChange={(e) => handlePlanChange(e.target.value)}
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              >
                <option value="">Tidak dihubungkan</option>
                {matchingPlans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} ({formatRupiah(plan.amount)})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="tx-amount"
              className="block text-sm font-medium text-[#0B051D]"
            >
              Nominal
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#615F6D]">
                Rp
              </span>
              <input
                id="tx-amount"
                type="text"
                inputMode="numeric"
                value={amountRaw}
                onChange={(e) => setAmountRaw(formatRupiahInput(e.target.value))}
                placeholder="0"
                required
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] pl-10 pr-3.5 py-2.5 text-base tabular-nums text-[#0B051D] placeholder:text-[#615F6D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              />
            </div>
            {estimateVariance !== null ? (
              <p className="text-xs text-[#373544] tabular-nums">
                {estimateVariance > 0
                  ? `Lebih hemat ${formatRupiah(estimateVariance)} dari estimasi.`
                  : estimateVariance < 0
                    ? `Lebih besar ${formatRupiah(Math.abs(estimateVariance))} dari estimasi.`
                    : "Sesuai dengan estimasi rencana."}
              </p>
            ) : null}
          </div>

          {direction === "income" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="tx-source"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Sumber pemasukan
              </label>
              <select
                id="tx-source"
                value={source}
                onChange={(e) => setSource(e.target.value as IncomeSource)}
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
                htmlFor="tx-category"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Kategori
              </label>
              <select
                id="tx-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              >
                {activeCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="tx-desc"
              className="block text-sm font-medium text-[#0B051D]"
            >
              {direction === "expense" ? "Tujuan singkat" : "Catatan (opsional)"}
            </label>
            <input
              id="tx-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                direction === "expense"
                  ? "Contoh: Makan siang, bayar listrik"
                  : "Contoh: Gaji Februari"
              }
              maxLength={200}
              required={direction === "expense"}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] placeholder:text-[#615F6D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tx-date"
              className="block text-sm font-medium text-[#0B051D]"
            >
              Tanggal
            </label>
            <input
              id="tx-date"
              type="date"
              value={occurredOn}
              min={trackingStart}
              max={snapshot.as_of}
              onChange={(e) => setOccurredOn(e.target.value)}
              required
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base tabular-nums text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
            />
            {isFutureDate ? (
              <p className="text-xs text-[#931414]">
                Tanggal mendatang dicatat sebagai rencana.{" "}
                <Link href="/rencana" className="underline underline-offset-2">
                  Buka Rencana
                </Link>
              </p>
            ) : null}
          </div>

          {direction === "income" &&
          source === "gaji" &&
          occurredOn === snapshot.as_of &&
          snapshot.as_of > snapshot.active_period.started_on ? (
            <div className="rounded-2xl bg-[#F3F3F5] border border-[#E2E2E7] p-4 space-y-2.5 text-sm">
              <p className="font-semibold text-[#0B051D]">
                Mau mulai periode baru hari ini?
              </p>
              <p className="text-xs text-[#373544] leading-relaxed">
                Tombol <strong>Simpan transaksi</strong> akan mencatat gaji ini
                di periode lama (Catat saja). Bila ingin memulai periode baru
                sekaligus, gaji ditahan sebagai draf sampai kamu konfirmasi.
              </p>
              <Link
                href={(() => {
                  const qs = new URLSearchParams();
                  if (parsedAmount !== null) {
                    qs.set("salary_amount", String(parsedAmount));
                  }
                  if (description.trim()) {
                    qs.set("salary_desc", description.trim());
                  }
                  if (planId) {
                    qs.set("salary_plan", planId);
                  }
                  const query = qs.toString();
                  return query ? `/periode/tutup?${query}` : "/periode/tutup";
                })()}
                onClick={onClose}
                className="min-h-11 px-4 inline-flex items-center justify-center rounded-full border border-[#0B051D] bg-[#FFFFFF] text-xs font-medium text-[#0B051D] hover:bg-[#E2E2E7]"
              >
                Mulai periode hari ini
              </Link>
            </div>
          ) : null}

          {direction === "expense" && selectedPlan && selectedPlan.reservedSavings > 0 ? (
            <div className="rounded-2xl bg-[#F3F3F5] p-4 space-y-3">
              <p className="text-xs text-[#373544]">
                Rencana ini punya cadangan uang dingin{" "}
                <strong className="tabular-nums">
                  {formatRupiah(selectedPlan.reservedSavings)}
                </strong>
                . Tentukan nominal yang ditarik saat beli.
              </p>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#615F6D]">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Nominal penarikan uang dingin"
                  value={withdrawalRaw}
                  onChange={(e) =>
                    setWithdrawalRaw(formatRupiahInput(e.target.value))
                  }
                  placeholder="0"
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] pl-10 pr-3.5 py-2.5 text-base tabular-nums text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
                />
              </div>
              {parsedWithdrawal > 0 ? (
                <label className="flex items-start gap-2.5 text-sm text-[#0B051D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={savingsApproved}
                    onChange={(e) => setSavingsApproved(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#0B051D]"
                  />
                  <span>
                    Saya setuju menarik uang dingin{" "}
                    <strong className="tabular-nums">
                      {formatRupiah(parsedWithdrawal)}
                    </strong>{" "}
                    untuk pembelian ini.
                  </span>
                </label>
              ) : null}
            </div>
          ) : null}

          {exceedsActive ? (
            <div
              role="alert"
              className="rounded-2xl border border-[#931414] bg-[#FFFFFF] p-3 text-sm text-[#931414]"
            >
              Saldo aktif ({formatRupiah(snapshot.A)}) tidak cukup.{" "}
              {snapshot.T > 0 ? (
                <Link href="/tabungan" className="underline underline-offset-2">
                  Tarik tabungan ({formatRupiah(snapshot.T)} tersedia)
                </Link>
              ) : (
                "Ubah nominal terlebih dahulu."
              )}
            </div>
          ) : exceedsFree ? (
            <div
              role="status"
              className="rounded-2xl border border-[#664600] bg-[#FFFFFF] p-3 text-sm text-[#664600]"
            >
              Peringatan: belanja ini memakai alokasi rencana lain karena
              melebihi sisa uang bebas ({formatRupiah(snapshot.F)}).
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
              onClick={onClose}
              disabled={submitting}
              className="sm:w-1/3 min-h-11 rounded-full border border-[#0B051D] bg-[#FFFFFF] px-5 py-2.5 text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || exceedsActive || isFutureDate}
              className="flex-1 min-h-11 rounded-full bg-[#FFA8CD] px-5 py-2.5 text-base font-medium text-[#0B051D] hover:bg-[#FFD0E2] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? "Menyimpan..." : "Simpan transaksi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
