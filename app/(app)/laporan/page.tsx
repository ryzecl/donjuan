import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ReportsClient,
  type PeriodHistoryItem,
  type ReportTxItem,
} from "@/components/reports/ReportsClient";
import { requireOnboardedUser } from "@/lib/auth/session";
import {
  computeMonthlyTrend,
  computePeakDrivers,
  detectPeriodicExpenses,
  type AnalyticsTxInput,
} from "@/lib/finance/analytics";
import {
  addDays,
  addMonthsClamped,
  firstDayOfNextMonth,
  isValidIsoDate,
} from "@/lib/finance/dates";
import type { Direction, IncomeSource, PeriodMode } from "@/lib/finance/types";
import {
  rpcGetChangeHistory,
  rpcGetFinancialPosition,
  rpcGetPeriodReport,
} from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Laporan",
};

function buildMonthOptions(trackingStart: string, today: string): string[] {
  const startYm = trackingStart.slice(0, 7);
  const endYm = today.slice(0, 7);
  const months: string[] = [];
  let cursor = `${startYm}-01`;
  let guard = 0;
  while (cursor.slice(0, 7) <= endYm && guard < 120) {
    months.push(cursor.slice(0, 7));
    cursor = firstDayOfNextMonth(cursor);
    guard += 1;
  }
  return months.reverse();
}

async function LaporanContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { profile } = await requireOnboardedUser();
  const params = await searchParams;

  const tabParam = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const activeTab: "ringkasan" | "histori" =
    tabParam === "histori" ? "histori" : "ringkasan";

  const modeParam = Array.isArray(params.mode) ? params.mode[0] : params.mode;
  const mode: "period" | "month" =
    modeParam === "month" ? "month" : "period";

  const periodParam = Array.isArray(params.period)
    ? params.period[0]
    : params.period;
  const monthParam = Array.isArray(params.month)
    ? params.month[0]
    : params.month;

  const supabase = await createClient();
  const [posRes, periodsRes, categoriesRes, historyRes] = await Promise.all([
    rpcGetFinancialPosition(supabase),
    supabase
      .from("periods")
      .select(
        "id, started_on, ended_before, suggested_next_start, mode, anchor_day, closed_at, close_snapshot"
      )
      .order("started_on", { ascending: false }),
    supabase.from("categories").select("id, name, archived_at"),
    rpcGetChangeHistory(supabase, { limit: 50, offset: 0 }),
  ]);

  if (!posRes.ok) {
    return (
      <div className="rounded-[32px] border border-[#931414] bg-[#FFFFFF] p-6 space-y-3">
        <h1 className="font-display text-2xl font-bold text-[#0B051D]">
          Laporan belum bisa dimuat
        </h1>
        <p className="text-sm text-[#931414]">{posRes.error.message}</p>
        <Link
          href="/laporan"
          className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF]"
        >
          Coba muat ulang
        </Link>
      </div>
    );
  }

  const today = posRes.data.as_of;
  const periods: PeriodHistoryItem[] = (periodsRes.data ?? []).map((row) => ({
    id: row.id as string,
    startedOn: row.started_on as string,
    endedBefore: (row.ended_before as string | null) ?? null,
    suggestedNextStart: (row.suggested_next_start as string | null) ?? null,
    mode: row.mode as PeriodMode,
    anchorDay: (row.anchor_day as number | null) ?? null,
    closedAt: (row.closed_at as string | null) ?? null,
    closeSnapshot: (row.close_snapshot as Record<string, unknown> | null) ?? null,
  }));

  const activePeriod =
    periods.find((p) => p.endedBefore === null) ?? periods[0] ?? null;

  const monthOptions = buildMonthOptions(profile.tracking_start, today);
  const selectedMonth =
    monthParam && /^\d{4}-\d{2}$/.test(monthParam) && isValidIsoDate(`${monthParam}-01`)
      ? monthParam
      : today.slice(0, 7);

  const selectedPeriod =
    periods.find((p) => p.id === periodParam) ?? activePeriod;

  let rangeStart: string;
  let rangeEndExclusive: string;

  if (mode === "month") {
    rangeStart = `${selectedMonth}-01`;
    rangeEndExclusive = firstDayOfNextMonth(rangeStart);
  } else if (selectedPeriod) {
    rangeStart = selectedPeriod.startedOn;
    rangeEndExclusive = selectedPeriod.endedBefore ?? addDays(today, 1);
  } else {
    rangeStart = profile.tracking_start;
    rangeEndExclusive = addDays(today, 1);
  }

  const twelveMonthsStart = addMonthsClamped(`${today.slice(0, 7)}-01`, -11, 1);

  const [reportRes, txRes, analyticsTxRes] = await Promise.all([
    rpcGetPeriodReport(supabase, rangeStart, rangeEndExclusive),
    supabase
      .from("transactions")
      .select(
        "id, direction, amount, occurred_on, source, category_id, description"
      )
      .is("voided_at", null)
      .gte("occurred_on", rangeStart)
      .lt("occurred_on", rangeEndExclusive)
      .order("occurred_on", { ascending: false })
      .order("id", { ascending: false })
      .limit(100),
    supabase
      .from("transactions")
      .select("id, direction, amount, occurred_on, category_id, description")
      .is("voided_at", null)
      .gte("occurred_on", twelveMonthsStart)
      .lte("occurred_on", today)
      .order("occurred_on", { ascending: true }),
  ]);

  if (!reportRes.ok) {
    return (
      <div className="rounded-[32px] border border-[#931414] bg-[#FFFFFF] p-6 space-y-3">
        <h1 className="font-display text-2xl font-bold text-[#0B051D]">
          Ringkasan laporan belum bisa dimuat
        </h1>
        <p className="text-sm text-[#931414]">{reportRes.error.message}</p>
        <Link
          href="/laporan"
          className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF]"
        >
          Coba muat ulang
        </Link>
      </div>
    );
  }

  const categoryMap: Record<string, string> = {};
  for (const row of categoriesRes.data ?? []) {
    categoryMap[row.id as string] = `${row.name as string}${
      row.archived_at ? " (diarsipkan)" : ""
    }`;
  }

  const transactions: ReportTxItem[] = (txRes.data ?? []).map((row) => ({
    id: row.id as string,
    direction: row.direction as Direction,
    amount: Number(row.amount),
    occurredOn: row.occurred_on as string,
    source: (row.source as IncomeSource | null) ?? null,
    categoryId: (row.category_id as string | null) ?? null,
    description: (row.description as string | null) ?? null,
  }));

  const analyticsTxs: AnalyticsTxInput[] = (analyticsTxRes.data ?? []).map(
    (row) => ({
      id: row.id as string,
      direction: row.direction as Direction,
      amount: Number(row.amount),
      occurredOn: row.occurred_on as string,
      categoryId: (row.category_id as string | null) ?? null,
      description: (row.description as string | null) ?? null,
    })
  );

  const trend = computeMonthlyTrend(analyticsTxs, today.slice(0, 7), 6);
  const peakAnalysis = trend.peakMonth
    ? computePeakDrivers(analyticsTxs, trend.peakMonth.monthKey, categoryMap)
    : null;
  const periodicPatterns = detectPeriodicExpenses(
    analyticsTxs,
    categoryMap,
    today
  );

  return (
    <ReportsClient
      activeTab={activeTab}
      mode={mode}
      periods={periods}
      selectedPeriodId={selectedPeriod?.id ?? ""}
      monthOptions={monthOptions}
      selectedMonth={selectedMonth}
      report={reportRes.data}
      transactions={transactions}
      categoryMap={categoryMap}
      trend={trend}
      peakAnalysis={peakAnalysis}
      periodicPatterns={periodicPatterns}
      historyItems={historyRes.ok ? historyRes.data.items : []}
      historyError={historyRes.ok ? null : historyRes.error.message}
    />
  );
}

export default function LaporanPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="py-6 text-sm text-[#615F6D]">Memuat laporan...</div>
      }
    >
      <LaporanContent searchParams={searchParams} />
    </Suspense>
  );
}
