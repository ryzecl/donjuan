import { describe, expect, test } from "bun:test";
import {
  addDays,
  computeNextPeriodStart,
  getActiveScopeEndExclusive,
  getInclusiveEndDate,
} from "@/lib/finance/dates";
import {
  computeActualReport,
  computePeriodClosePreview,
  validateHistoryBalances,
} from "@/lib/finance/engine";
import { mapRawPeriodReport, type RawPeriodReport } from "@/lib/supabase/rpc";

describe("Tahap 5 periods, reports, and RPC mapper (QA B1-B10)", () => {
  test("mapRawPeriodReport converts SQL snake_case JSON to camelCase ActualReport", () => {
    const raw: RawPeriodReport = {
      range_start: "2027-01-25",
      range_end_exclusive: "2027-02-25",
      range_end_inclusive: "2027-02-24",
      opening_balance: "800000",
      opening_savings: "0",
      opening_active: "800000",
      closing_balance: "500000",
      closing_savings: "100000",
      closing_active: "400000",
      total_income: "100000",
      total_expense: "400000",
      net_cash_flow: "-300000",
      income_count: "1",
      expense_count: "2",
      savings_deposits: "100000",
      savings_withdrawals: "0",
      net_savings_change: "100000",
      expense_by_category: [
        {
          category_id: "cat-1",
          name: "Makan & minum",
          is_archived: true,
          total: "400000",
          count: "2",
        },
      ],
      income_by_source: [
        {
          source: "freelance",
          total: "100000",
          count: "1",
        },
      ],
    };

    const mapped = mapRawPeriodReport(raw);
    expect(mapped.rangeStart).toBe("2027-01-25");
    expect(mapped.rangeEndInclusive).toBe("2027-02-24");
    expect(mapped.openingBalance).toBe(800_000);
    expect(mapped.closingActive).toBe(400_000);
    expect(mapped.totalIncome).toBe(100_000);
    expect(mapped.totalExpense).toBe(400_000);
    expect(mapped.netCashFlow).toBe(-300_000);
    expect(mapped.expenseByCategory).toEqual([
      {
        categoryId: "cat-1",
        name: "Makan & minum",
        isArchived: true,
        total: 400_000,
        count: 2,
      },
    ]);
    expect(mapped.incomeBySource).toEqual([
      {
        source: "freelance",
        total: 100_000,
        count: 1,
      },
    ]);
  });

  test("mapRawPeriodReport handles empty arrays safely with zero totals", () => {
    const mapped = mapRawPeriodReport({
      range_start: "2027-01-01",
      range_end_exclusive: "2027-02-01",
      range_end_inclusive: "2027-01-31",
      opening_balance: 0,
      opening_savings: 0,
      opening_active: 0,
      closing_balance: 0,
      closing_savings: 0,
      closing_active: 0,
      total_income: 0,
      total_expense: 0,
      net_cash_flow: 0,
      income_count: 0,
      expense_count: 0,
      savings_deposits: 0,
      savings_withdrawals: 0,
      net_savings_change: 0,
      expense_by_category: null,
      income_by_source: null,
    });
    expect(mapped.expenseByCategory).toEqual([]);
    expect(mapped.incomeBySource).toEqual([]);
    expect(mapped.totalIncome).toBe(0);
    expect(mapped.totalExpense).toBe(0);
  });

  test("B1 & B2: salary drafted vs already recorded on close date yield identical new position", () => {
    const decisions = [
      {
        planId: "p-utang",
        name: "Utang",
        groupKind: "wajib" as const,
        amount: 200_000,
        reservedSavings: 0,
        action: "carry" as const,
      },
      {
        planId: "p-needs",
        name: "Needs",
        groupKind: "needs" as const,
        amount: 65_000,
        reservedSavings: 0,
        action: "carry" as const,
      },
      {
        planId: "p-wish",
        name: "Wish",
        groupKind: "wishes" as const,
        amount: 350_000,
        reservedSavings: 0,
        action: "release" as const,
      },
    ];

    const withDraftSalary = computePeriodClosePreview({
      closingBalanceYesterday: 800_000,
      closingSavingsYesterday: 0,
      activeTodayBalance: 800_000,
      decisions,
      depositAmount: 300_000,
      salaryAmount: 4_500_000,
    });

    const withRecordedSalary = computePeriodClosePreview({
      closingBalanceYesterday: 800_000,
      closingSavingsYesterday: 0,
      activeTodayBalance: 5_300_000,
      decisions,
      depositAmount: 300_000,
      salaryAmount: 4_500_000,
    });

    expect(withDraftSalary.divisible).toBe(535_000);
    expect(withDraftSalary.spare).toBe(235_000);
    expect(withDraftSalary.newPosition).toEqual({
      S: 5_300_000,
      D: 300_000,
      A: 5_000_000,
      R: 265_000,
      H: 0,
      F: 4_735_000,
      T: 300_000,
    });
    expect(withRecordedSalary.newPosition).toEqual(withDraftSalary.newPosition);
  });

  test("B3: quick close keeps deposit 0 and releases wishes", () => {
    const preview = computePeriodClosePreview({
      closingBalanceYesterday: 800_000,
      closingSavingsYesterday: 0,
      activeTodayBalance: 5_300_000,
      decisions: [
        {
          planId: "p-utang",
          name: "Utang",
          groupKind: "wajib",
          amount: 200_000,
          reservedSavings: 0,
          action: "carry",
        },
        {
          planId: "p-needs",
          name: "Needs",
          groupKind: "needs",
          amount: 65_000,
          reservedSavings: 0,
          action: "carry",
        },
        {
          planId: "p-wish",
          name: "Wish",
          groupKind: "wishes",
          amount: 350_000,
          reservedSavings: 0,
          action: "release",
        },
      ],
      depositAmount: 0,
      salaryAmount: 4_500_000,
    });

    expect(preview.newPosition.D).toBe(0);
    expect(preview.newPosition.F).toBe(5_035_000);
  });

  test("B4: deficit carried liability blocks deposits and stays negative", () => {
    const preview = computePeriodClosePreview({
      closingBalanceYesterday: 100_000,
      closingSavingsYesterday: 0,
      activeTodayBalance: 100_000,
      decisions: [
        {
          planId: "p-utang",
          name: "Utang",
          groupKind: "wajib",
          amount: 150_000,
          reservedSavings: 0,
          action: "carry",
        },
      ],
      depositAmount: 0,
    });
    expect(preview.maxDeposit).toBe(0);
    expect(preview.newPosition.F).toBe(-50_000);
  });

  test("B5, B6, B7, B8: anchor clamping, early payday, late close, flexible scope", () => {
    expect(computeNextPeriodStart("payday", 31, "2027-01-31")).toBe("2027-02-28");
    expect(computeNextPeriodStart("payday", 31, "2027-02-28")).toBe("2027-03-31");
    expect(computeNextPeriodStart("payday", 31, "2028-01-31")).toBe("2028-02-29");
    expect(computeNextPeriodStart("payday", 31, "2028-02-29")).toBe("2028-03-31");

    // B6: Feb 25 schedule superseded by Feb 23 close -> Mar 25
    expect(computeNextPeriodStart("payday", 25, "2027-02-23", "2027-02-25")).toBe(
      "2027-03-25"
    );

    // B7: late close leaves no gap between inclusive end of old period and new start
    const closeDate = "2027-02-27";
    expect(getInclusiveEndDate(closeDate)).toBe("2027-02-26");
    expect(addDays(getInclusiveEndDate(closeDate), 1)).toBe(closeDate);

    // B8: flexible mode has no scheduled suggestion and scopes through end of current month
    expect(computeNextPeriodStart("flexible", null, "2027-12-31")).toBeNull();
    expect(getActiveScopeEndExclusive("flexible", null, "2027-12-15")).toBe(
      "2028-01-01"
    );
  });

  test("B9: period report and calendar month report strictly separate boundary dates", () => {
    const txs = [
      {
        id: "t1",
        direction: "expense" as const,
        amount: 10_000,
        occurredOn: "2027-01-31",
        categoryId: "c1",
      },
      {
        id: "t2",
        direction: "expense" as const,
        amount: 20_000,
        occurredOn: "2027-02-24",
        categoryId: "c1",
      },
      {
        id: "t3",
        direction: "expense" as const,
        amount: 30_000,
        occurredOn: "2027-02-25",
        categoryId: "c1",
      },
    ];

    const period1 = computeActualReport({
      openingBalance: 100_000,
      openingSavings: 0,
      transactions: txs,
      savingsEntries: [],
      categoryNames: { c1: "Makan" },
      rangeStart: "2027-01-25",
      rangeEndExclusive: "2027-02-25",
    });

    const febCalendar = computeActualReport({
      openingBalance: 100_000,
      openingSavings: 0,
      transactions: txs,
      savingsEntries: [],
      categoryNames: { c1: "Makan" },
      rangeStart: "2027-02-01",
      rangeEndExclusive: "2027-03-01",
    });

    expect(period1.totalExpense).toBe(30_000);
    expect(febCalendar.totalExpense).toBe(50_000);
  });

  test("B10: today expense caps close deposit and historical conflict is caught", () => {
    const preview = computePeriodClosePreview({
      closingBalanceYesterday: 500_000,
      closingSavingsYesterday: 0,
      activeTodayBalance: 200_000,
      decisions: [],
      depositAmount: 200_000,
    });
    expect(preview.maxDeposit).toBe(200_000);
    expect(() =>
      computePeriodClosePreview({
        closingBalanceYesterday: 500_000,
        closingSavingsYesterday: 0,
        activeTodayBalance: 200_000,
        decisions: [],
        depositAmount: 250_000,
      })
    ).toThrow();

    const invalidHistory = validateHistoryBalances({
      openingBalance: 100_000,
      openingSavings: 50_000,
      transactions: [
        {
          id: "t-old",
          direction: "expense",
          amount: 80_000,
          occurredOn: "2027-02-10",
        },
      ],
      savingsEntries: [],
      totalReservedSavings: 0,
    });
    expect(invalidHistory.valid).toBe(false);
    expect(invalidHistory.conflictDate).toBe("2027-02-10");
    expect(invalidHistory.reason).toBe("negative_active_balance");
  });
});
