import { describe, expect, it } from "bun:test";
import {
  computeInstallmentSummary,
  generateInstallmentItems,
  generateRecurringOccurrences,
  sortPlansByPriority,
  splitInstallmentAmounts,
} from "@/lib/finance/plans";
import type { PlanRecord } from "@/lib/finance/types";

describe("plans, installments, and recurring schedules (QA C3, C4)", () => {
  it("splits 100000 into 3 with remainder on final installment (C3)", () => {
    expect(splitInstallmentAmounts(100_000, 3)).toEqual([33_333, 33_333, 33_334]);
  });

  it("creates 6-month installment with 2 prior_paid leaving 2,000,000 open (C3)", () => {
    const generated = generateInstallmentItems({
      totalAmount: 3_000_000,
      installmentCount: 6,
      firstDueOn: "2027-01-15",
      priorPaidCount: 2,
    });

    const records: PlanRecord[] = generated.map((item) => ({
      id: `inst-${item.sequenceNo}`,
      direction: "expense",
      name: `Cicilan ${item.sequenceNo}`,
      groupKind: "wajib",
      amount: item.amount,
      targetOn: item.targetOn,
      dueOn: item.dueOn,
      status: item.status,
      reservedSavings: 0,
    }));

    expect(computeInstallmentSummary(records)).toEqual({
      totalCount: 6,
      paidCount: 2,
      openCount: 4,
      remainingAmount: 2_000_000,
      nextDueOn: "2027-03-15",
    });
  });

  it("generates recurring occurrences idempotently and preserves day 31 (C4)", () => {
    const firstPass = generateRecurringOccurrences({
      firstDueOn: "2027-01-31",
      intervalMonths: 1,
      untilRangeOn: "2027-04-30",
    });
    expect(firstPass.map((x) => x.dueOn)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
    ]);

    const secondPass = generateRecurringOccurrences({
      firstDueOn: "2027-01-31",
      intervalMonths: 1,
      untilRangeOn: "2027-04-30",
      existingSequenceNos: new Set(firstPass.map((x) => x.sequenceNo)),
    });
    expect(secondPass).toEqual([]);

    const ukt = generateRecurringOccurrences({
      firstDueOn: "2027-01-10",
      intervalMonths: 6,
      untilRangeOn: "2028-02-01",
    });
    expect(ukt.map((x) => x.dueOn)).toEqual([
      "2027-01-10",
      "2027-07-10",
      "2028-01-10",
    ]);
  });

  it("sorts overdue before upcoming and undated items last", () => {
    const sorted = sortPlansByPriority(
      [
        {
          id: "undated",
          direction: "expense",
          name: "Face wash",
          groupKind: "needs",
          amount: 65_000,
          targetOn: "2027-02-01",
          dueOn: null,
          status: "open",
          reservedSavings: 0,
        },
        {
          id: "upcoming",
          direction: "expense",
          name: "Spotify",
          groupKind: "subscription",
          amount: 55_000,
          targetOn: "2027-02-28",
          dueOn: "2027-02-28",
          status: "open",
          reservedSavings: 0,
        },
        {
          id: "overdue",
          direction: "expense",
          name: "Paylater",
          groupKind: "wajib",
          amount: 500_000,
          targetOn: "2027-02-20",
          dueOn: "2027-02-20",
          status: "open",
          reservedSavings: 0,
        },
      ],
      "2027-02-25"
    );

    expect(sorted.map((x) => x.id)).toEqual(["overdue", "upcoming", "undated"]);
  });
});
