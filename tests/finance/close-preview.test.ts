import { describe, expect, test } from "bun:test";
import {
  computeClosePeriodPreview,
  omitRealizedSalaryPlanDecision,
} from "@/lib/finance/close-preview";

describe("close period preview", () => {
  test("includes open expense plans inside the new period scope in F and T", () => {
    const preview = computeClosePeriodPreview({
      balanceToday: 1_000,
      savingsToday: 400,
      salaryAmount: 200,
      depositAmount: 100,
      scopeEndExclusive: "2027-02-01",
      closingPlans: [
        {
          id: "old-carry",
          direction: "expense",
          amount: 250,
          reservedSavings: 50,
          targetOn: "2026-12-31",
        },
        {
          id: "old-cancel",
          direction: "expense",
          amount: 300,
          reservedSavings: 100,
          targetOn: "2026-12-30",
        },
      ],
      activeScopePlans: [
        { amount: 150, reservedSavings: 25, targetOn: "2027-01-20" },
        { amount: 700, reservedSavings: 0, targetOn: "2027-02-01" },
      ],
      decisions: {
        "old-carry": { action: "carry" },
        "old-cancel": { action: "cancel" },
      },
    });

    expect(preview).toEqual({
      carriedR: 400,
      carriedH: 75,
      newF: 375,
      newT: 425,
    });
  });

  test("counts a rescheduled old expense only when it falls inside scope", () => {
    const preview = computeClosePeriodPreview({
      balanceToday: 1_000,
      savingsToday: 300,
      salaryAmount: 0,
      depositAmount: 0,
      scopeEndExclusive: "2027-02-01",
      closingPlans: [
        {
          id: "rescheduled",
          direction: "expense",
          amount: 100,
          reservedSavings: 20,
          targetOn: "2026-12-31",
        },
      ],
      activeScopePlans: [],
      decisions: {
        rescheduled: { action: "reschedule", newTargetOn: "2027-02-01" },
      },
    });

    expect(preview.newF).toBe(700);
    expect(preview.newT).toBe(300);
  });

  test("removes the salary plan from conflicting review decisions", () => {
    const decisions = [
      { plan_id: "salary-plan", action: "cancel" },
      { plan_id: "other-plan", action: "carry" },
    ];

    expect(omitRealizedSalaryPlanDecision(decisions, "salary-plan")).toEqual([
      { plan_id: "other-plan", action: "carry" },
    ]);
    expect(omitRealizedSalaryPlanDecision(decisions, null)).toBe(decisions);
  });
});
