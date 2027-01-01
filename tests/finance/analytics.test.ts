import { describe, expect, test } from "bun:test";
import {
  computeMonthlyTrend,
  computePeakDrivers,
  detectPeriodicExpenses,
  type AnalyticsTxInput,
} from "@/lib/finance/analytics";

const CATEGORIES: Record<string, string> = {
  cat_edu: "Pendidikan",
  cat_food: "Makan & minum",
  cat_care: "Perawatan diri",
  cat_sub: "Langganan",
  cat_auto: "Kendaraan",
};

describe("Laporan analytics engine", () => {
  test("handles empty history cleanly", () => {
    const trend = computeMonthlyTrend([], "2027-02", 6);
    expect(trend.points).toHaveLength(6);
    expect(trend.peakMonth).toBeNull();
    expect(trend.averageMonthlyExpense).toBe(0);
    expect(trend.peakDeltaPercent).toBeNull();
    expect(detectPeriodicExpenses([], CATEGORIES, "2027-02-20")).toEqual([]);
  });

  test("computes 6-month trend, peak month, delta %, and top drivers", () => {
    const txs: AnalyticsTxInput[] = [
      { id: "1", direction: "income", amount: 4_500_000, occurredOn: "2026-12-25", categoryId: null, description: "Gaji" },
      { id: "2", direction: "expense", amount: 1_000_000, occurredOn: "2026-12-28", categoryId: "cat_food", description: "Makan" },
      { id: "3", direction: "income", amount: 4_500_000, occurredOn: "2027-01-25", categoryId: null, description: "Gaji" },
      { id: "4", direction: "expense", amount: 1_000_000, occurredOn: "2027-01-27", categoryId: "cat_food", description: "Makan" },
      { id: "5", direction: "income", amount: 5_000_000, occurredOn: "2027-02-01", categoryId: null, description: "Gaji" },
      { id: "6", direction: "expense", amount: 1_500_000, occurredOn: "2027-02-05", categoryId: "cat_edu", description: "UKT Semester" },
      { id: "7", direction: "expense", amount: 1_500_000, occurredOn: "2027-02-10", categoryId: "cat_auto", description: "Servis & ganti ban" },
    ];

    const trend = computeMonthlyTrend(txs, "2027-02", 6);
    expect(trend.points[5].monthKey).toBe("2027-02");
    expect(trend.peakMonth?.monthKey).toBe("2027-02");
    expect(trend.peakMonth?.expense).toBe(3_000_000);
    expect(trend.peakMonth?.isPeak).toBe(true);
    // Active months: Dec 1jt, Jan 1jt, Feb 3jt -> avg 1.666.667 -> delta +80%
    expect(trend.peakDeltaPercent).toBe(80);

    const drivers = computePeakDrivers(txs, "2027-02", CATEGORIES);
    expect(drivers.totalExpense).toBe(3_000_000);
    expect(drivers.topCategories).toHaveLength(2);
    expect(drivers.topCategories[0].sharePercent).toBe(50);
    expect(drivers.topTransactions[0].amount).toBe(1_500_000);
  });

  test("detects 2-month and monthly recurring patterns while skipping noisy daily food", () => {
    const txs: AnalyticsTxInput[] = [
      // Skincare every 2 months: Oct, Dec, Feb
      { id: "c1", direction: "expense", amount: 180_000, occurredOn: "2026-10-12", categoryId: "cat_care", description: "Skincare" },
      { id: "c2", direction: "expense", amount: 190_000, occurredOn: "2026-12-12", categoryId: "cat_care", description: "Skincare" },
      { id: "c3", direction: "expense", amount: 185_000, occurredOn: "2027-02-12", categoryId: "cat_care", description: "Skincare" },
      // Motor service every 2 months: Dec, Feb
      { id: "a1", direction: "expense", amount: 160_000, occurredOn: "2026-12-08", categoryId: "cat_auto", description: "Servis & oli" },
      { id: "a2", direction: "expense", amount: 160_000, occurredOn: "2027-02-08", categoryId: "cat_auto", description: "Servis & oli" },
      // Monthly subscription: Dec, Jan, Feb
      { id: "s1", direction: "expense", amount: 85_000, occurredOn: "2026-12-15", categoryId: "cat_sub", description: "Langganan" },
      { id: "s2", direction: "expense", amount: 85_000, occurredOn: "2027-01-15", categoryId: "cat_sub", description: "Langganan" },
      { id: "s3", direction: "expense", amount: 85_000, occurredOn: "2027-02-15", categoryId: "cat_sub", description: "Langganan" },
      // High-frequency food (5 tx in 1 month > threshold) should be excluded
      { id: "f1", direction: "expense", amount: 25_000, occurredOn: "2027-01-01", categoryId: "cat_food", description: "Makan" },
      { id: "f2", direction: "expense", amount: 25_000, occurredOn: "2027-01-02", categoryId: "cat_food", description: "Makan" },
      { id: "f3", direction: "expense", amount: 25_000, occurredOn: "2027-01-03", categoryId: "cat_food", description: "Makan" },
      { id: "f4", direction: "expense", amount: 25_000, occurredOn: "2027-01-04", categoryId: "cat_food", description: "Makan" },
      { id: "f5", direction: "expense", amount: 25_000, occurredOn: "2027-01-05", categoryId: "cat_food", description: "Makan" },
      { id: "f6", direction: "expense", amount: 25_000, occurredOn: "2027-02-01", categoryId: "cat_food", description: "Makan" },
      { id: "f7", direction: "expense", amount: 25_000, occurredOn: "2027-02-02", categoryId: "cat_food", description: "Makan" },
      { id: "f8", direction: "expense", amount: 25_000, occurredOn: "2027-02-03", categoryId: "cat_food", description: "Makan" },
      { id: "f9", direction: "expense", amount: 25_000, occurredOn: "2027-02-04", categoryId: "cat_food", description: "Makan" },
      { id: "f10", direction: "expense", amount: 25_000, occurredOn: "2027-02-05", categoryId: "cat_food", description: "Makan" },
    ];

    const patterns = detectPeriodicExpenses(txs, CATEGORIES, "2027-02-20");
    expect(patterns.map((p) => p.categoryId)).toEqual([
      "cat_care",
      "cat_auto",
      "cat_sub",
    ]);
    expect(patterns[0].intervalLabel).toBe("Tiap 2 bulan");
    expect(patterns[0].averageAmount).toBe(185_000);
    expect(patterns[0].suggestedNextDueOn).toBe("2027-04-12");
    expect(patterns[2].intervalLabel).toBe("Tiap bulan");
    expect(patterns[2].suggestedNextDueOn).toBe("2027-03-15");
  });
});
