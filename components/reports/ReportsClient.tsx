"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import type {
  MonthlyTrendSummary,
  PeakAnalysis,
  PeriodicPatternItem,
} from "@/lib/finance/analytics";
import { formatRupiah } from "@/lib/finance/currency";
import { getInclusiveEndDate } from "@/lib/finance/dates";
import {
  INCOME_SOURCE_LABELS,
  PERIOD_MODE_LABELS,
  type ActualReport,
  type Direction,
  type IncomeSource,
  type PeriodMode,
} from "@/lib/finance/types";
import type { ChangeHistoryItem } from "@/lib/supabase/rpc";

export interface PeriodHistoryItem {
  id: string;
  startedOn: string;
  endedBefore: string | null;
  suggestedNextStart: string | null;
  mode: PeriodMode;
  anchorDay: number | null;
  closedAt: string | null;
  closeSnapshot: Record<string, unknown> | null;
}

export interface ReportTxItem {
  id: string;
  direction: Direction;
  amount: number;
  occurredOn: string;
  source: IncomeSource | null;
  categoryId: string | null;
  description: string | null;
}

const ENTITY_LABELS: Record<string, string> = {
  all: "Semua",
  transaction: "Transaksi",
  plan: "Rencana",
  period: "Periode",
  savings_entry: "Tabungan",
  profile: "Profil",
};

const OPERATION_LABELS: Record<string, string> = {
  correct: "Koreksi",
  void: "Penghapusan",
  cancel: "Pembatalan",
  allocate_wish: "Alokasi wish",
  release_wish: "Pelepasan wish",
  close_period: "Tutup periode",
  update_settings: "Ubah pengaturan",
  settle_plan: "Realisasi rencana",
  save_transaction: "Simpan transaksi",
};

const FIELD_LABELS: Record<string, string> = {
  amount: "Nominal",
  occurred_on: "Tanggal",
  description: "Catatan",
  source: "Sumber",
  status: "Status",
  reserved_savings: "Cadangan uang dingin",
  target_on: "Target",
  withdrawal_amount: "Penarikan tabungan",
  total_income: "Total masuk",
  total_expense: "Total keluar",
  divisible: "Bisa dibagi",
  deposit_amount: "Setoran penutupan",
  spare: "Sisa dibawa",
  closing_balance_yesterday: "Saldo akhir",
  closing_savings_yesterday: "Uang dingin",
  closing_active_yesterday: "Saldo aktif",
  carried_r: "Tanggungan dibawa (R)",
  carried_h: "Cadangan dibawa (H)",
  started_on: "Mulai",
  ended_before: "Batas akhir",
  range_start: "Awal rentang",
  range_end_inclusive: "Akhir rentang",
};

const MONEY_FIELDS = new Set([
  "amount",
  "reserved_savings",
  "withdrawal_amount",
  "total_income",
  "total_expense",
  "divisible",
  "deposit_amount",
  "spare",
  "closing_balance_yesterday",
  "closing_savings_yesterday",
  "closing_active_yesterday",
  "carried_r",
  "carried_h",
]);

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

function formatChangeValue(key: string, value: unknown): string {
  if (value === null || value === undefined) return "Kosong";
  if (
    MONEY_FIELDS.has(key) &&
    (typeof value === "number" || typeof value === "string")
  ) {
    const n = Number(value);
    if (Number.isFinite(n)) return formatRupiah(n);
  }
  if (
    key === "source" &&
    typeof value === "string" &&
    value in INCOME_SOURCE_LABELS
  ) {
    return INCOME_SOURCE_LABELS[value as IncomeSource];
  }
  if (Array.isArray(value)) {
    return `${value.length} item`;
  }
  if (typeof value === "object") {
    return "Ringkasan tersimpan";
  }
  return String(value);
}

function formatTimestampId(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

function readSnapshotNumber(
  snap: Record<string, unknown> | null,
  key: string
): number | null {
  if (!snap || !(key in snap)) return null;
  const n = Number(snap[key]);
  return Number.isFinite(n) ? n : null;
}

function buildRecurringPlanHref(pattern: PeriodicPatternItem): string {
  const qs = new URLSearchParams({
    new: "plan",
    mode: "recurring",
    name: pattern.sampleLabel,
    amount: String(pattern.averageAmount),
    interval: String(pattern.intervalMonths),
    category: pattern.categoryId,
    due: pattern.suggestedNextDueOn,
  });
  return `/rencana?${qs.toString()}`;
}

export function ReportsClient({
  activeTab,
  mode,
  periods,
  selectedPeriodId,
  monthOptions,
  selectedMonth,
  report,
  transactions,
  categoryMap,
  trend,
  peakAnalysis,
  periodicPatterns,
  historyItems,
  historyError,
}: {
  activeTab: "ringkasan" | "histori";
  mode: "period" | "month";
  periods: PeriodHistoryItem[];
  selectedPeriodId: string;
  monthOptions: string[];
  selectedMonth: string;
  report: ActualReport;
  transactions: ReportTxItem[];
  categoryMap: Record<string, string>;
  trend: MonthlyTrendSummary;
  peakAnalysis: PeakAnalysis | null;
  periodicPatterns: PeriodicPatternItem[];
  historyItems: ChangeHistoryItem[];
  historyError: string | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [entityFilter, setEntityFilter] = useState("all");

  const selectedPeriod = useMemo(
    () => periods.find((p) => p.id === selectedPeriodId) ?? null,
    [periods, selectedPeriodId]
  );

  const filteredHistory = useMemo(() => {
    if (entityFilter === "all") return historyItems;
    return historyItems.filter((item) => item.entity_type === entityFilter);
  }, [historyItems, entityFilter]);

  function updateQuery(patch: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (!value) next.delete(key);
      else next.set(key, value);
    }
    const qs = next.toString();
    router.replace(qs ? `/laporan?${qs}` : "/laporan", { scroll: false });
  }

  const snap =
    mode === "period" && selectedPeriod?.closeSnapshot
      ? selectedPeriod.closeSnapshot
      : null;

  const snapIncome = readSnapshotNumber(snap, "total_income");
  const snapExpense = readSnapshotNumber(snap, "total_expense");
  const snapClosingS = readSnapshotNumber(snap, "closing_balance_yesterday");
  const snapDivisible = readSnapshotNumber(snap, "divisible");
  const snapDeposit = readSnapshotNumber(snap, "deposit_amount");
  const snapSpare = readSnapshotNumber(snap, "spare");

  const hasHistoricalCorrectionDiff =
    snap !== null &&
    ((snapIncome !== null && snapIncome !== report.totalIncome) ||
      (snapExpense !== null && snapExpense !== report.totalExpense));

  const txRangeHref = `/transaksi?from=${report.rangeStart}&to=${report.rangeEndInclusive}`;
  const hasTrendData = trend.maxValue > 0;
  const maxCategoryTotal = report.expenseByCategory[0]?.total ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B051D]">
            Laporan
          </h1>
          <p className="mt-1 text-sm text-[#373544]">
            Analisis arus kas aktual, puncak pengeluaran, dan pola berkala.
          </p>
        </div>
        <Link
          href="/periode/tutup"
          className="min-h-11 px-5 inline-flex items-center justify-center rounded-full border border-[#0B051D] bg-[#FFFFFF] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5] transition-colors"
        >
          Tutup periode
        </Link>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Tampilan laporan"
          className="flex gap-1.5 rounded-2xl bg-[#F3F3F5] p-1.5 lg:w-auto w-full"
        >
          {(
            [
              ["ringkasan", "Ringkasan & Grafik"],
              ["histori", "Histori koreksi"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              type="button"
              aria-selected={activeTab === key}
              onClick={() => updateQuery({ tab: key })}
              className={`min-h-11 flex-1 lg:flex-none lg:px-5 rounded-xl px-4 text-sm font-medium transition-colors cursor-pointer ${
                activeTab === key
                  ? "bg-[#0B051D] text-[#FFFFFF]"
                  : "text-[#615F6D] hover:text-[#0B051D]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === "ringkasan" ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-[#F3F3F5] p-1">
              <button
                type="button"
                onClick={() => updateQuery({ mode: "period" })}
                className={`min-h-11 px-4 rounded-full text-xs sm:text-sm font-medium cursor-pointer ${
                  mode === "period"
                    ? "bg-[#FFFFFF] text-[#0B051D] border border-[#E2E2E7]"
                    : "text-[#615F6D] hover:text-[#0B051D]"
                }`}
              >
                Per periode
              </button>
              <button
                type="button"
                onClick={() => updateQuery({ mode: "month" })}
                className={`min-h-11 px-4 rounded-full text-xs sm:text-sm font-medium cursor-pointer ${
                  mode === "month"
                    ? "bg-[#FFFFFF] text-[#0B051D] border border-[#E2E2E7]"
                    : "text-[#615F6D] hover:text-[#0B051D]"
                }`}
              >
                Bulan kalender
              </button>
            </div>

            {mode === "period" ? (
              <select
                aria-label="Pilih periode"
                value={selectedPeriodId}
                onChange={(e) =>
                  updateQuery({ mode: "period", period: e.target.value })
                }
                className="min-h-11 rounded-full border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              >
                {periods.map((p) => {
                  const endLabel = p.endedBefore
                    ? getInclusiveEndDate(p.endedBefore)
                    : "Sekarang (aktif)";
                  return (
                    <option key={p.id} value={p.id}>
                      {p.startedOn} s.d. {endLabel} ({PERIOD_MODE_LABELS[p.mode]})
                    </option>
                  );
                })}
              </select>
            ) : (
              <select
                aria-label="Pilih bulan kalender"
                value={selectedMonth}
                onChange={(e) =>
                  updateQuery({ mode: "month", month: e.target.value })
                }
                className="min-h-11 rounded-full border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              >
                {monthOptions.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthLabel(m)}
                  </option>
                ))}
              </select>
            )}
          </div>
        ) : null}
      </div>

      {activeTab === "ringkasan" ? (
        <div className="space-y-6">
          <p className="text-xs text-[#615F6D] tabular-nums">
            Cakupan inklusif terpilih: {report.rangeStart} s.d.{" "}
            {report.rangeEndInclusive}
          </p>

          <section
            aria-label="Ringkasan angka utama"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <div className="rounded-[24px] border border-[#E2E2E7] bg-[#FFFFFF] p-4 sm:p-5 min-w-0">
              <p className="text-xs text-[#615F6D]">
                Total masuk ({report.incomeCount})
              </p>
              <p className="mt-2 font-display text-xl sm:text-2xl font-bold text-[#046234] tabular-nums break-words">
                +{formatRupiah(report.totalIncome)}
              </p>
            </div>
            <div className="rounded-[24px] border border-[#E2E2E7] bg-[#FFFFFF] p-4 sm:p-5 min-w-0">
              <p className="text-xs text-[#615F6D]">
                Total keluar ({report.expenseCount})
              </p>
              <p className="mt-2 font-display text-xl sm:text-2xl font-bold text-[#0B051D] tabular-nums break-words">
                -{formatRupiah(report.totalExpense)}
              </p>
            </div>
            <div className="rounded-[24px] border border-[#E2E2E7] bg-[#FFFFFF] p-4 sm:p-5 min-w-0">
              <p className="text-xs text-[#615F6D]">Selisih arus kas</p>
              <p
                className={`mt-2 font-display text-xl sm:text-2xl font-bold tabular-nums break-words ${
                  report.netCashFlow < 0 ? "text-[#931414]" : "text-[#0B051D]"
                }`}
              >
                {report.netCashFlow > 0 ? "+" : ""}
                {formatRupiah(report.netCashFlow)}
              </p>
            </div>
            <div className="rounded-[24px] border border-[#E2E2E7] bg-[#FFFFFF] p-4 sm:p-5 min-w-0 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="text-xs text-[#615F6D]">Tabungan internal</p>
                <span className="rounded-full bg-[#F3F3F5] px-2 py-0.5 text-[10px] font-medium text-[#373544]">
                  Di luar belanja
                </span>
              </div>
              <p
                className={`mt-2 font-display text-xl sm:text-2xl font-bold tabular-nums break-words ${
                  report.netSavingsChange < 0
                    ? "text-[#931414]"
                    : "text-[#0B051D]"
                }`}
              >
                {report.netSavingsChange > 0 ? "+" : ""}
                {formatRupiah(report.netSavingsChange)}
              </p>
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-12">
            <section className="lg:col-span-8 rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0B051D]">
                    Grafik Tren Masuk vs Keluar (6 Bulan)
                  </h2>
                  <p className="text-xs text-[#615F6D]">
                    Klik salah satu bulan untuk membuka rinciannya.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#373544]">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full bg-[#AA89F2]"
                      aria-hidden="true"
                    />
                    Masuk
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full bg-[#0B051D]"
                      aria-hidden="true"
                    />
                    Keluar
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full bg-[#FFA8CD]"
                      aria-hidden="true"
                    />
                    Tertinggi
                  </span>
                </div>
              </div>

              {!hasTrendData ? (
                <div className="rounded-2xl bg-[#F3F3F5] p-8 text-center text-sm text-[#373544]">
                  Belum ada transaksi aktual dalam 6 bulan terakhir. Grafik akan
                  terisi otomatis saat kamu mulai mencatat.
                </div>
              ) : (
                <div className="pt-4">
                  <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-56 border-b border-[#E2E2E7] pb-2">
                    {trend.points.map((point) => {
                      const incomePct =
                        point.income > 0
                          ? Math.max(6, Math.round((point.income / trend.maxValue) * 100))
                          : 0;
                      const expensePct =
                        point.expense > 0
                          ? Math.max(6, Math.round((point.expense / trend.maxValue) * 100))
                          : 0;
                      const isActiveMonth =
                        mode === "month" && selectedMonth === point.monthKey;

                      return (
                        <Link
                          key={point.monthKey}
                          href={`/laporan?mode=month&month=${point.monthKey}`}
                          title={`${point.longLabel}: Masuk ${formatRupiah(point.income)}, Keluar ${formatRupiah(point.expense)}`}
                          aria-label={`Lihat laporan ${point.longLabel}: Masuk ${formatRupiah(point.income)}, Keluar ${formatRupiah(point.expense)}`}
                          className={`group flex flex-col items-center justify-end h-full rounded-xl px-1 transition-colors ${
                            isActiveMonth ? "bg-[#F3F3F5]" : "hover:bg-[#F3F3F5]/60"
                          }`}
                        >
                          <div className="w-full flex-1 flex flex-col justify-end items-center">
                            {point.isPeak ? (
                              <span className="mb-1.5 rounded-full bg-[#FFD0E2] px-2 py-0.5 text-[10px] font-semibold text-[#0B051D] whitespace-nowrap">
                                Tertinggi
                              </span>
                            ) : null}
                            <div className="w-full flex items-end justify-center gap-1 sm:gap-1.5 h-36">
                              <div
                                className="w-2.5 sm:w-5 rounded-t-lg bg-[#AA89F2] transition-opacity group-hover:opacity-85"
                                style={{ height: `${incomePct}%` }}
                              />
                              <div
                                className={`w-2.5 sm:w-5 rounded-t-lg transition-opacity group-hover:opacity-85 ${
                                  point.isPeak ? "bg-[#FFA8CD]" : "bg-[#0B051D]"
                                }`}
                                style={{ height: `${expensePct}%` }}
                              />
                            </div>
                          </div>
                          <span
                            className={`mt-2 text-xs tabular-nums ${
                              point.isPeak || isActiveMonth
                                ? "font-bold text-[#0B051D]"
                                : "text-[#615F6D]"
                            }`}
                          >
                            {point.shortLabel}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            <section className="lg:col-span-4 rounded-[32px] bg-[#0B051D] text-[#FFFFFF] p-6 flex flex-col justify-between gap-5 min-w-0">
              <div className="space-y-4">
                <span className="inline-flex items-center rounded-full bg-[#FFD0E2] px-3 py-1 text-xs font-semibold text-[#0B051D]">
                  Pengeluaran tertinggi
                </span>

                {peakAnalysis ? (
                  <>
                    <div>
                      <p className="text-sm text-[#E2E2E7]">
                        {peakAnalysis.longLabel}
                      </p>
                      <p className="mt-1 font-display text-3xl font-bold tabular-nums break-words">
                        {formatRupiah(peakAnalysis.totalExpense)}
                      </p>
                      <p className="mt-1 text-xs text-[#C4C3CA] tabular-nums">
                        {trend.peakDeltaPercent !== null
                          ? `${trend.peakDeltaPercent >= 0 ? "+" : ""}${trend.peakDeltaPercent}% dibanding rata-rata (${formatRupiah(trend.averageMonthlyExpense)})`
                          : "Belum cukup bulan pembanding untuk menghitung rata-rata."}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#373544] space-y-2.5">
                      <p className="text-xs font-semibold text-[#C4C3CA]">
                        Penyebab utama
                      </p>
                      <ul className="space-y-2 text-sm">
                        {peakAnalysis.topCategories.map((cat, idx) => (
                          <li
                            key={cat.categoryId}
                            className="flex items-start justify-between gap-2"
                          >
                            <span className="text-[#E2E2E7] min-w-0 truncate">
                              {idx + 1}. {cat.name}
                            </span>
                            <span className="font-semibold tabular-nums text-[#FFFFFF] shrink-0">
                              {formatRupiah(cat.total)} ({cat.sharePercent}%)
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {peakAnalysis.topTransactions.length > 0 ? (
                      <div className="pt-3 border-t border-[#373544] space-y-1.5">
                        <p className="text-[11px] font-semibold text-[#C4C3CA]">
                          Transaksi terbesar bulan ini
                        </p>
                        {peakAnalysis.topTransactions.slice(0, 2).map((tx) => (
                          <p
                            key={tx.id}
                            className="flex items-center justify-between gap-2 text-xs text-[#E2E2E7]"
                          >
                            <span className="truncate">{tx.description}</span>
                            <span className="tabular-nums shrink-0">
                              {formatRupiah(tx.amount)}
                            </span>
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </>
                ) : (
                  <p className="text-sm text-[#E2E2E7] leading-relaxed">
                    Belum ada pengeluaran tercatat dalam 6 bulan terakhir.
                  </p>
                )}
              </div>

              {peakAnalysis ? (
                <Link
                  href={`/transaksi?from=${peakAnalysis.rangeStart}&to=${peakAnalysis.rangeEndInclusive}&direction=expense`}
                  className="w-full min-h-11 px-4 inline-flex items-center justify-center rounded-full border border-[#FFFFFF] text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A] transition-colors"
                >
                  Lihat transaksi {peakAnalysis.longLabel.split(" ")[0]}
                </Link>
              ) : null}
            </section>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0B051D]">
                Komposisi Kategori Pengeluaran
              </h2>
              {report.expenseByCategory.length === 0 ? (
                <p className="rounded-2xl bg-[#F3F3F5] p-4 text-sm text-[#373544]">
                  Belum ada pengeluaran pada rentang ini (Rp0).
                </p>
              ) : (
                <ul className="space-y-3.5">
                  {report.expenseByCategory.map((row, idx) => {
                    const share =
                      report.totalExpense > 0
                        ? Math.round((row.total / report.totalExpense) * 100)
                        : 0;
                    const barWidth =
                      maxCategoryTotal > 0
                        ? Math.max(4, Math.round((row.total / maxCategoryTotal) * 100))
                        : 0;

                    return (
                      <li key={row.categoryId}>
                        <Link
                          href={`${txRangeHref}&direction=expense&category=${row.categoryId}`}
                          className="block rounded-2xl p-2 -mx-2 hover:bg-[#F3F3F5] transition-colors space-y-1.5"
                        >
                          <div className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="font-semibold text-[#0B051D] truncate">
                              {row.name}
                              {row.isArchived ? " (diarsipkan)" : ""}
                            </span>
                            <span className="tabular-nums text-[#0B051D] shrink-0">
                              <strong>{formatRupiah(row.total)}</strong>{" "}
                              <span className="text-xs text-[#615F6D]">
                                ({share}% · {row.count} tx)
                              </span>
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#F3F3F5] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                idx === 1 ? "bg-[#AA89F2]" : "bg-[#0B051D]"
                              }`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B051D]">
                  Pola Pengeluaran Berkala Terdeteksi
                </h2>
                <p className="text-xs text-[#615F6D] mt-0.5">
                  Dihitung dari histori aktualmu agar mudah dijadikan rencana
                  rutin.
                </p>
              </div>

              {periodicPatterns.length === 0 ? (
                <div className="rounded-2xl bg-[#F3F3F5] p-5 text-sm text-[#373544] leading-relaxed">
                  Belum cukup histori untuk mendeteksi pola berkala (seperti
                  tiap 2 bulan atau tiap bulan). Terus catat transaksimu secara
                  rutin agar pola muncul di sini.
                </div>
              ) : (
                <ul className="space-y-3">
                  {periodicPatterns.map((pattern) => (
                    <li
                      key={pattern.categoryId}
                      className="rounded-2xl bg-[#F3F3F5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-sm text-[#0B051D] truncate">
                            {pattern.categoryName}
                            {pattern.sampleLabel !== pattern.categoryName
                              ? ` (${pattern.sampleLabel})`
                              : ""}
                          </p>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              pattern.intervalMonths >= 2
                                ? "bg-[#FFD0E2] text-[#0B051D]"
                                : "bg-[#FFFFFF] border border-[#E2E2E7] text-[#373544]"
                            }`}
                          >
                            {pattern.intervalLabel}
                          </span>
                        </div>
                        <p className="text-xs text-[#615F6D] tabular-nums">
                          Rata-rata {formatRupiah(pattern.averageAmount)} ·{" "}
                          Tercatat {pattern.monthLabels.join(", ")}
                        </p>
                      </div>

                      <Link
                        href={buildRecurringPlanHref(pattern)}
                        className="min-h-11 px-4 inline-flex items-center justify-center rounded-full border border-[#0B051D] bg-[#FFFFFF] text-xs font-medium text-[#0B051D] hover:bg-[#E2E2E7] transition-colors shrink-0"
                      >
                        Jadikan rencana
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="rounded-[24px] bg-[#F3F3F5] border border-[#E2E2E7] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-sm">
            <div className="space-y-1 tabular-nums">
              <p className="font-semibold text-[#0B051D]">
                Posisi saldo (bukan arus uang)
              </p>
              <p className="text-xs sm:text-sm text-[#373544]">
                Saldo aktual (S): {formatRupiah(report.openingBalance)} →{" "}
                <strong>{formatRupiah(report.closingBalance)}</strong> · Uang
                dingin (D): <strong>{formatRupiah(report.closingSavings)}</strong>{" "}
                · Saldo aktif (A):{" "}
                <strong>{formatRupiah(report.closingActive)}</strong>
              </p>
            </div>
            <Link
              href={txRangeHref}
              className="min-h-11 px-4 inline-flex items-center justify-center rounded-full border border-[#0B051D] bg-[#FFFFFF] text-xs sm:text-sm font-medium text-[#0B051D] hover:bg-[#E2E2E7] shrink-0"
            >
              Buka di Transaksi
            </Link>
          </section>

          {snap ? (
            <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0B051D]">
                    Ringkasan asli saat penutupan (snapshot)
                  </h2>
                  <p className="text-xs text-[#615F6D]">
                    Disimpan permanen saat periode ditutup dan tidak ikut
                    berubah ketika ada koreksi histori.
                  </p>
                </div>
                {hasHistoricalCorrectionDiff ? (
                  <span className="rounded-full border border-[#664600] px-3 py-1 text-xs font-medium text-[#664600]">
                    Berbeda dari aktual terbaru
                  </span>
                ) : (
                  <span className="rounded-full bg-[#F3F3F5] px-3 py-1 text-xs font-medium text-[#373544]">
                    Sesuai aktual terbaru
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-sm tabular-nums">
                <div className="rounded-2xl bg-[#F3F3F5] p-3 min-w-0">
                  <p className="text-xs text-[#615F6D]">Saldo akhir</p>
                  <p className="mt-1 font-bold text-[#0B051D] break-words">
                    {snapClosingS !== null ? formatRupiah(snapClosingS) : "Rp0"}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F3F3F5] p-3 min-w-0">
                  <p className="text-xs text-[#615F6D]">Masuk asli</p>
                  <p className="mt-1 font-bold text-[#046234] break-words">
                    {snapIncome !== null ? formatRupiah(snapIncome) : "Rp0"}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F3F3F5] p-3 min-w-0">
                  <p className="text-xs text-[#615F6D]">Keluar asli</p>
                  <p className="mt-1 font-bold text-[#0B051D] break-words">
                    {snapExpense !== null ? formatRupiah(snapExpense) : "Rp0"}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F3F3F5] p-3 min-w-0">
                  <p className="text-xs text-[#615F6D]">Bisa dibagi</p>
                  <p className="mt-1 font-bold text-[#0B051D] break-words">
                    {snapDivisible !== null ? formatRupiah(snapDivisible) : "Rp0"}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F3F3F5] p-3 min-w-0">
                  <p className="text-xs text-[#615F6D]">Setor tutup</p>
                  <p className="mt-1 font-bold text-[#0B051D] break-words">
                    {snapDeposit !== null ? formatRupiah(snapDeposit) : "Rp0"}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F3F3F5] p-3 min-w-0">
                  <p className="text-xs text-[#615F6D]">Sisa (spare)</p>
                  <p className="mt-1 font-bold text-[#0B051D] break-words">
                    {snapSpare !== null ? formatRupiah(snapSpare) : "Rp0"}
                  </p>
                </div>
              </div>
            </section>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0B051D]">
                Pemasukan per sumber
              </h2>
              {report.incomeBySource.length === 0 ? (
                <p className="rounded-2xl bg-[#F3F3F5] p-4 text-sm text-[#373544]">
                  Belum ada pemasukan pada rentang ini (Rp0). Saldo awal tidak
                  dihitung sebagai pendapatan.
                </p>
              ) : (
                <ul className="divide-y divide-[#E2E2E7]">
                  {report.incomeBySource.map((row) => (
                    <li key={row.source}>
                      <Link
                        href={`${txRangeHref}&direction=income&source=${row.source}`}
                        className="py-3 flex items-center justify-between gap-3 text-sm hover:bg-[#F3F3F5] px-2 -mx-2 rounded-xl transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0B051D] truncate">
                            {INCOME_SOURCE_LABELS[row.source] ?? row.source}
                          </p>
                          <p className="text-xs text-[#615F6D]">
                            {row.count} transaksi
                          </p>
                        </div>
                        <span className="font-bold text-[#046234] tabular-nums shrink-0">
                          +{formatRupiah(row.total)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-[#0B051D]">
                  Jejak transaksi ({transactions.length})
                </h2>
                <Link
                  href={txRangeHref}
                  className="min-h-11 px-2 inline-flex items-center text-sm font-medium text-[#0B051D] underline underline-offset-4"
                >
                  Lihat semua
                </Link>
              </div>

              {transactions.length === 0 ? (
                <p className="rounded-2xl bg-[#F3F3F5] p-4 text-sm text-[#373544]">
                  Belum ada transaksi aktual pada rentang tanggal ini.
                </p>
              ) : (
                <ul className="divide-y divide-[#E2E2E7]">
                  {transactions.slice(0, 8).map((tx) => {
                    const label =
                      tx.direction === "income"
                        ? tx.source
                          ? INCOME_SOURCE_LABELS[tx.source]
                          : "Pemasukan"
                        : tx.categoryId
                          ? categoryMap[tx.categoryId] ?? "Pengeluaran"
                          : "Pengeluaran";
                    return (
                      <li
                        key={tx.id}
                        className="py-3 flex items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0B051D] truncate">
                            {tx.description || label}
                          </p>
                          <p className="text-xs text-[#615F6D] tabular-nums">
                            {tx.occurredOn} · {label}
                          </p>
                        </div>
                        <span
                          className={`font-bold tabular-nums shrink-0 ${
                            tx.direction === "income"
                              ? "text-[#046234]"
                              : "text-[#0B051D]"
                          }`}
                        >
                          {tx.direction === "income" ? "+" : "-"}
                          {formatRupiah(tx.amount)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      ) : (
        <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B051D]">
                Histori koreksi dan perubahan penting
              </h2>
              <p className="text-xs text-[#615F6D]">
                Menampilkan 50 catatan terbaru dari log perubahan akunmu.
              </p>
            </div>
            <select
              aria-label="Filter jenis catatan histori"
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 text-sm text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
            >
              {Object.entries(ENTITY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {historyError ? (
            <p role="alert" className="text-sm text-[#931414]">
              {historyError}
            </p>
          ) : filteredHistory.length === 0 ? (
            <div className="rounded-2xl bg-[#F3F3F5] p-5 text-sm text-[#373544]">
              Belum ada histori koreksi atau penutupan periode pada filter ini.
            </div>
          ) : (
            <ul className="divide-y divide-[#E2E2E7]">
              {filteredHistory.map((item) => {
                const afterEntries = Object.entries(item.after_values ?? {}).filter(
                  ([k]) => k in FIELD_LABELS
                );
                const beforeEntries = Object.entries(item.before_values ?? {}).filter(
                  ([k]) => k in FIELD_LABELS
                );

                return (
                  <li key={item.id} className="py-4 space-y-2 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#F3F3F5] px-2.5 py-0.5 text-xs font-semibold text-[#0B051D]">
                          {OPERATION_LABELS[item.operation] ?? item.operation}
                        </span>
                        <span className="text-xs font-medium text-[#615F6D]">
                          {ENTITY_LABELS[item.entity_type] ?? item.entity_type}
                        </span>
                      </div>
                      <span className="text-xs text-[#615F6D] tabular-nums">
                        {formatTimestampId(item.created_at)}
                      </span>
                    </div>

                    {beforeEntries.length > 0 || afterEntries.length > 0 ? (
                      <div className="grid gap-2 sm:grid-cols-2 text-xs">
                        {beforeEntries.length > 0 ? (
                          <div className="rounded-xl bg-[#F3F3F5] p-3 space-y-1">
                            <p className="font-semibold text-[#615F6D]">
                              Sebelumnya
                            </p>
                            {beforeEntries.map(([k, v]) => (
                              <p
                                key={k}
                                className="flex items-center justify-between gap-2 tabular-nums"
                              >
                                <span className="text-[#615F6D]">
                                  {FIELD_LABELS[k]}
                                </span>
                                <span className="text-[#0B051D] font-medium">
                                  {formatChangeValue(k, v)}
                                </span>
                              </p>
                            ))}
                          </div>
                        ) : null}
                        {afterEntries.length > 0 ? (
                          <div className="rounded-xl border border-[#E2E2E7] p-3 space-y-1">
                            <p className="font-semibold text-[#0B051D]">
                              Sesudahnya
                            </p>
                            {afterEntries.map(([k, v]) => (
                              <p
                                key={k}
                                className="flex items-center justify-between gap-2 tabular-nums"
                              >
                                <span className="text-[#615F6D]">
                                  {FIELD_LABELS[k]}
                                </span>
                                <span className="text-[#0B051D] font-semibold">
                                  {formatChangeValue(k, v)}
                                </span>
                              </p>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
