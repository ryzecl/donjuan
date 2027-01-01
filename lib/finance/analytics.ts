import { addMonthsClamped, firstDayOfNextMonth, getInclusiveEndDate } from "./dates";
import type { Direction } from "./types";

export interface AnalyticsTxInput {
  id: string;
  direction: Direction;
  amount: number;
  occurredOn: string;
  categoryId: string | null;
  description: string | null;
}

export interface MonthlyTrendPoint {
  monthKey: string;
  shortLabel: string;
  longLabel: string;
  rangeStart: string;
  rangeEndInclusive: string;
  income: number;
  expense: number;
  isPeak: boolean;
}

export interface MonthlyTrendSummary {
  points: MonthlyTrendPoint[];
  peakMonth: MonthlyTrendPoint | null;
  averageMonthlyExpense: number;
  peakDeltaPercent: number | null;
  activeExpenseMonthCount: number;
  maxValue: number;
}

export interface PeakDriverCategory {
  categoryId: string;
  name: string;
  total: number;
  sharePercent: number;
  count: number;
}

export interface PeakDriverItem {
  id: string;
  description: string;
  categoryName: string;
  amount: number;
  occurredOn: string;
}

export interface PeakAnalysis {
  monthKey: string;
  longLabel: string;
  rangeStart: string;
  rangeEndInclusive: string;
  totalExpense: number;
  topCategories: PeakDriverCategory[];
  topTransactions: PeakDriverItem[];
}

export interface PeriodicPatternItem {
  categoryId: string;
  categoryName: string;
  sampleLabel: string;
  intervalMonths: number;
  intervalLabel: string;
  averageAmount: number;
  occurrenceCount: number;
  distinctMonthCount: number;
  monthLabels: string[];
  lastOccurredOn: string;
  suggestedNextDueOn: string;
}

function monthKeyToIndex(monthKey: string): number {
  const [y, m] = monthKey.split("-").map(Number);
  return y * 12 + (m - 1);
}

function formatMonthLabel(monthKey: string, style: "short" | "long"): string {
  const [y, m] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, 1));
  if (style === "short") {
    return new Intl.DateTimeFormat("id-ID", {
      month: "short",
      timeZone: "UTC",
    })
      .format(date)
      .replace(/\.$/, "");
  }
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

export function computeMonthlyTrend(
  transactions: AnalyticsTxInput[],
  endMonthKey: string,
  monthCount = 6
): MonthlyTrendSummary {
  const count = Math.max(1, Math.floor(monthCount));
  const endDateIso = `${endMonthKey}-01`;
  const monthKeys: string[] = [];

  for (let i = count - 1; i >= 0; i -= 1) {
    const start = addMonthsClamped(endDateIso, -i, 1);
    monthKeys.push(start.slice(0, 7));
  }

  const buckets = new Map<string, { income: number; expense: number }>();
  for (const key of monthKeys) {
    buckets.set(key, { income: 0, expense: 0 });
  }

  for (const tx of transactions) {
    const key = tx.occurredOn.slice(0, 7);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    if (tx.direction === "income") {
      bucket.income += tx.amount;
    } else {
      bucket.expense += tx.amount;
    }
  }

  const points: MonthlyTrendPoint[] = monthKeys.map((monthKey) => {
    const bucket = buckets.get(monthKey) ?? { income: 0, expense: 0 };
    const rangeStart = `${monthKey}-01`;
    const rangeEndInclusive = getInclusiveEndDate(firstDayOfNextMonth(rangeStart));
    return {
      monthKey,
      shortLabel: formatMonthLabel(monthKey, "short"),
      longLabel: formatMonthLabel(monthKey, "long"),
      rangeStart,
      rangeEndInclusive,
      income: bucket.income,
      expense: bucket.expense,
      isPeak: false,
    };
  });

  let peakIndex = -1;
  let peakExpense = 0;
  let totalExpenseAcrossActive = 0;
  let activeExpenseMonthCount = 0;
  let maxValue = 0;

  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    if (p.income > maxValue) maxValue = p.income;
    if (p.expense > maxValue) maxValue = p.expense;

    if (p.expense > 0) {
      totalExpenseAcrossActive += p.expense;
      activeExpenseMonthCount += 1;
      if (p.expense >= peakExpense) {
        peakExpense = p.expense;
        peakIndex = i;
      }
    }
  }

  if (peakIndex >= 0) {
    points[peakIndex].isPeak = true;
  }

  const peakMonth = peakIndex >= 0 ? points[peakIndex] : null;
  const averageMonthlyExpense =
    activeExpenseMonthCount > 0
      ? Math.round(totalExpenseAcrossActive / activeExpenseMonthCount)
      : 0;

  const peakDeltaPercent =
    peakMonth && activeExpenseMonthCount >= 2 && averageMonthlyExpense > 0
      ? Math.round(
          ((peakMonth.expense - averageMonthlyExpense) / averageMonthlyExpense) *
            100
        )
      : null;

  return {
    points,
    peakMonth,
    averageMonthlyExpense,
    peakDeltaPercent,
    activeExpenseMonthCount,
    maxValue,
  };
}

export function computePeakDrivers(
  transactions: AnalyticsTxInput[],
  peakMonthKey: string,
  categoryNames: Record<string, string>
): PeakAnalysis {
  const rangeStart = `${peakMonthKey}-01`;
  const rangeEndInclusive = getInclusiveEndDate(firstDayOfNextMonth(rangeStart));
  const expenses = transactions.filter(
    (tx) => tx.direction === "expense" && tx.occurredOn.slice(0, 7) === peakMonthKey
  );

  const totalExpense = expenses.reduce((sum, tx) => sum + tx.amount, 0);
  const byCat = new Map<string, { total: number; count: number }>();

  for (const tx of expenses) {
    const key = tx.categoryId ?? "uncategorized";
    const prev = byCat.get(key) ?? { total: 0, count: 0 };
    byCat.set(key, {
      total: prev.total + tx.amount,
      count: prev.count + 1,
    });
  }

  const topCategories: PeakDriverCategory[] = [...byCat.entries()]
    .map(([categoryId, agg]) => ({
      categoryId,
      name:
        categoryId === "uncategorized"
          ? "Lainnya"
          : categoryNames[categoryId] ?? "Kategori",
      total: agg.total,
      sharePercent:
        totalExpense > 0 ? Math.round((agg.total / totalExpense) * 100) : 0,
      count: agg.count,
    }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    .slice(0, 3);

  const topTransactions: PeakDriverItem[] = [...expenses]
    .sort((a, b) => b.amount - a.amount || b.occurredOn.localeCompare(a.occurredOn))
    .slice(0, 3)
    .map((tx) => {
      const catName = tx.categoryId
        ? categoryNames[tx.categoryId] ?? "Kategori"
        : "Pengeluaran";
      return {
        id: tx.id,
        description: tx.description?.trim() || catName,
        categoryName: catName,
        amount: tx.amount,
        occurredOn: tx.occurredOn,
      };
    });

  return {
    monthKey: peakMonthKey,
    longLabel: formatMonthLabel(peakMonthKey, "long"),
    rangeStart,
    rangeEndInclusive,
    totalExpense,
    topCategories,
    topTransactions,
  };
}

function classifyInterval(gaps: number[]): number | null {
  if (gaps.length === 0) return null;
  const med = median(gaps);
  const max = Math.max(...gaps);
  const min = Math.min(...gaps);

  // Require >= 2 gaps (3 distinct months) for monthly cadence so random pairs aren't flagged.
  if (med === 1 && gaps.length >= 2 && max <= 2) {
    return 1;
  }
  if (med === 2 && min >= 1 && max <= 3) {
    if (gaps.length === 1 && gaps[0] !== 2) return null;
    return 2;
  }
  if (med === 3 && min >= 2 && max <= 4) {
    if (gaps.length === 1 && gaps[0] !== 3) return null;
    return 3;
  }
  if (med === 6 && min >= 5 && max <= 7) {
    if (gaps.length === 1 && gaps[0] !== 6) return null;
    return 6;
  }
  return null;
}

export function detectPeriodicExpenses(
  transactions: AnalyticsTxInput[],
  categoryNames: Record<string, string>,
  todayIso: string
): PeriodicPatternItem[] {
  const byCategory = new Map<string, AnalyticsTxInput[]>();

  for (const tx of transactions) {
    if (tx.direction !== "expense" || !tx.categoryId) continue;
    const list = byCategory.get(tx.categoryId) ?? [];
    list.push(tx);
    byCategory.set(tx.categoryId, list);
  }

  const results: PeriodicPatternItem[] = [];

  for (const [categoryId, items] of byCategory.entries()) {
    const months = [...new Set(items.map((tx) => tx.occurredOn.slice(0, 7)))].sort();
    if (months.length < 2) continue;

    // Exclude high-frequency daily categories like food & drinks.
    const avgTxPerMonth = items.length / months.length;
    if (avgTxPerMonth > 4) continue;

    const gaps: number[] = [];
    for (let i = 1; i < months.length; i += 1) {
      gaps.push(monthKeyToIndex(months[i]) - monthKeyToIndex(months[i - 1]));
    }

    const intervalMonths = classifyInterval(gaps);
    if (!intervalMonths) continue;

    const totalAmount = items.reduce((sum, tx) => sum + tx.amount, 0);
    const averageAmount = Math.round(totalAmount / items.length);
    const sortedByDate = [...items].sort((a, b) =>
      b.occurredOn.localeCompare(a.occurredOn)
    );
    const lastOccurredOn = sortedByDate[0].occurredOn;

    // Pick the most recent non-empty description or fall back to category name.
    const descCounts = new Map<string, number>();
    for (const tx of sortedByDate) {
      const desc = tx.description?.trim();
      if (!desc) continue;
      descCounts.set(desc, (descCounts.get(desc) ?? 0) + 1);
    }
    const rawCategoryName = categoryNames[categoryId] ?? "Pengeluaran";
    const categoryName = rawCategoryName.replace(/\s*\(diarsipkan\)$/i, "");
    const sampleLabel =
      [...descCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ??
      categoryName;

    let suggestedNextDueOn = addMonthsClamped(lastOccurredOn, intervalMonths);
    while (suggestedNextDueOn < todayIso) {
      suggestedNextDueOn = addMonthsClamped(suggestedNextDueOn, intervalMonths);
    }

    results.push({
      categoryId,
      categoryName,
      sampleLabel,
      intervalMonths,
      intervalLabel:
        intervalMonths === 1 ? "Tiap bulan" : `Tiap ${intervalMonths} bulan`,
      averageAmount,
      occurrenceCount: items.length,
      distinctMonthCount: months.length,
      monthLabels: months.map((m) => formatMonthLabel(m, "short")),
      lastOccurredOn,
      suggestedNextDueOn,
    });
  }

  return results
    .sort(
      (a, b) =>
        (b.intervalMonths >= 2 ? 1 : 0) - (a.intervalMonths >= 2 ? 1 : 0) ||
        b.averageAmount - a.averageAmount
    )
    .slice(0, 6);
}
