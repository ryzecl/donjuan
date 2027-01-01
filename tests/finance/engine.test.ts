import { describe, expect, it } from "bun:test";
import {
  computeActualReport,
  computeBalancePosition,
  computeCurrentPeriodProjection,
  computeDefaultPurchaseWithdrawal,
  computeFutureProjection,
  computePeriodClosePreview,
  simulateWishAllocation,
  validateHistoryBalances,
  validateManualSavingsMove,
} from "@/lib/finance/engine";
import type {
  PlanRecord,
  SavingsEntryRecord,
  TransactionRecord,
} from "@/lib/finance/types";
import { QA_FIXTURE_A, QA_FIXTURE_B1 } from "../fixtures/qa-fixtures";

describe("engine reconciliation (QA A)", () => {
  it("reproduces all 8 steps and final report using real engine functions", () => {
    const scopeEnd = "2027-03-01";
    const txs: TransactionRecord[] = [];
    const savings: SavingsEntryRecord[] = [];
    const plans: PlanRecord[] = [];

    const check = (stepIndex: number) => {
      const pos = computeBalancePosition({
        openingBalance: 3_500_000,
        openingSavings: 500_000,
        transactions: txs,
        savingsEntries: savings,
        plans,
        scopeEndExclusive: scopeEnd,
      });
      expect(pos).toEqual(QA_FIXTURE_A.steps[stepIndex].expected);
      expect(pos.S).toBe(pos.F + pos.R + pos.T);
    };

    check(0);

    plans.push(
      {
        id: "ukt",
        direction: "expense",
        name: "UKT",
        categoryId: "edu",
        groupKind: "wajib",
        amount: 1_500_000,
        targetOn: "2027-02-20",
        dueOn: "2027-02-20",
        status: "open",
        reservedSavings: 0,
      },
      {
        id: "paylater",
        direction: "expense",
        name: "Paylater",
        categoryId: "bill",
        groupKind: "wajib",
        amount: 500_000,
        targetOn: "2027-02-15",
        dueOn: "2027-02-15",
        status: "open",
        reservedSavings: 0,
      }
    );
    check(1);

    txs.push({
      id: "tx-paylater",
      direction: "expense",
      amount: 500_000,
      occurredOn: "2027-02-10",
      categoryId: "bill",
      planId: "paylater",
    });
    plans[1].status = "settled";
    check(2);

    txs.push({
      id: "tx-daily",
      direction: "expense",
      amount: 700_000,
      occurredOn: "2027-02-11",
      categoryId: "daily",
    });
    check(3);

    plans.push({
      id: "mic",
      direction: "expense",
      name: "Mic",
      categoryId: "wish",
      groupKind: "wishes",
      amount: 750_000,
      targetOn: "2027-02-12",
      dueOn: null,
      status: "open",
      wishId: "wish-mic",
      reservedSavings: 0,
    });
    check(4);

    const beforeMicReserve = computeBalancePosition({
      openingBalance: 3_500_000,
      openingSavings: 500_000,
      transactions: txs,
      savingsEntries: savings,
      plans,
      scopeEndExclusive: scopeEnd,
    });
    const sim = simulateWishAllocation(beforeMicReserve, 750_000, {
      alreadyIncluded: true,
      currentReserved: 0,
    });
    expect(sim.suggestedReserve).toBe(450_000);
    plans[2].reservedSavings = sim.suggestedReserve;
    check(5);

    const withdrawal = computeDefaultPurchaseWithdrawal({
      actualAmount: 700_000,
      freeBalanceBeforeItem: 300_000,
      itemReservedSavings: 450_000,
    });
    expect(withdrawal).toBe(400_000);

    txs.push({
      id: "tx-mic",
      direction: "expense",
      amount: 700_000,
      occurredOn: "2027-02-12",
      categoryId: "wish",
      planId: "mic",
    });
    savings.push({
      id: "sav-mic",
      kind: "withdrawal",
      amount: withdrawal,
      occurredOn: "2027-02-12",
      reason: "purchase",
      transactionId: "tx-mic",
    });
    plans[2].status = "settled";
    plans[2].reservedSavings = 0;
    check(6);

    txs.push({
      id: "tx-ukt",
      direction: "expense",
      amount: 1_500_000,
      occurredOn: "2027-02-20",
      categoryId: "edu",
      planId: "ukt",
    });
    plans[0].status = "settled";
    check(7);

    const report = computeActualReport({
      openingBalance: 3_500_000,
      openingSavings: 500_000,
      transactions: txs,
      savingsEntries: savings,
      categoryNames: {
        edu: "Pendidikan",
        bill: "Tagihan & cicilan",
        daily: "Makan & minum",
        wish: "Hiburan",
      },
      rangeStart: "2027-02-01",
      rangeEndExclusive: "2027-03-01",
    });
    expect({
      expenseCount: report.expenseCount,
      totalExpense: report.totalExpense,
      totalIncome: report.totalIncome,
      netSavingsChange: report.netSavingsChange,
    }).toEqual(QA_FIXTURE_A.expectedFinalReport);
  });
});

describe("period close & history invariants (QA B1–B4, B9, B10)", () => {
  it("computes B1 close preview and B3 quick close accurately", () => {
    const decisions = QA_FIXTURE_B1.openItems.map((item) => ({
      planId: item.id,
      name: item.label,
      groupKind: item.groupKind,
      amount: item.amount,
      reservedSavings: 0,
      action: item.decision,
    }));

    const b1 = computePeriodClosePreview({
      closingBalanceYesterday: QA_FIXTURE_B1.previousPosition.S,
      closingSavingsYesterday: QA_FIXTURE_B1.previousPosition.D,
      activeTodayBalance: QA_FIXTURE_B1.previousPosition.S,
      decisions,
      depositAmount: QA_FIXTURE_B1.depositAmount,
      salaryAmount: QA_FIXTURE_B1.salaryAmount,
    });
    expect(b1.divisible).toBe(535_000);
    expect(b1.spare).toBe(235_000);
    expect(b1.newPosition).toEqual(QA_FIXTURE_B1.expected.newPosition);

    const b3 = computePeriodClosePreview({
      closingBalanceYesterday: 800_000,
      closingSavingsYesterday: 0,
      activeTodayBalance: 800_000,
      decisions,
      depositAmount: 0,
      salaryAmount: 4_500_000,
    });
    expect(b3.newPosition.D).toBe(0);
    expect(b3.newPosition.F).toBe(5_035_000);
  });

  it("blocks deposits when divisible is negative (B4) or reduced by today's expense (B10)", () => {
    const b4 = computePeriodClosePreview({
      closingBalanceYesterday: 100_000,
      closingSavingsYesterday: 0,
      activeTodayBalance: 100_000,
      decisions: [
        {
          planId: "debt",
          name: "Utang",
          groupKind: "wajib",
          amount: 150_000,
          reservedSavings: 0,
          action: "carry",
        },
      ],
      depositAmount: 0,
    });
    expect(b4.maxDeposit).toBe(0);
    expect(b4.newPosition.F).toBe(-50_000);

    expect(() =>
      computePeriodClosePreview({
        closingBalanceYesterday: 800_000,
        closingSavingsYesterday: 0,
        activeTodayBalance: 300_000,
        decisions: [],
        depositAmount: 500_000,
      })
    ).toThrow();
  });

  it("detects invalid historical correction dates (B10)", () => {
    const check = validateHistoryBalances({
      openingBalance: 500_000,
      openingSavings: 200_000,
      transactions: [
        {
          id: "t1",
          direction: "expense",
          amount: 400_000,
          occurredOn: "2027-02-10",
        },
      ],
      savingsEntries: [],
      totalReservedSavings: 0,
    });
    expect(check).toEqual({
      valid: false,
      conflictDate: "2027-02-10",
      reason: "negative_active_balance",
    });
  });

  it("separates period report and calendar month report cleanly (B9)", () => {
    const txs: TransactionRecord[] = [
      { id: "t1", direction: "expense", amount: 10_000, occurredOn: "2027-01-31", categoryId: "c1" },
      { id: "t2", direction: "expense", amount: 20_000, occurredOn: "2027-02-24", categoryId: "c1" },
      { id: "t3", direction: "expense", amount: 30_000, occurredOn: "2027-02-25", categoryId: "c1" },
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
});

describe("transactions, savings, wishes, and projections (QA C2, C5, C6, C7)", () => {
  it("tracks estimation variance when paying and correcting (C2)", () => {
    const plan: PlanRecord = {
      id: "fw",
      direction: "expense",
      name: "Face wash",
      groupKind: "needs",
      amount: 65_000,
      targetOn: "2027-02-01",
      dueOn: null,
      status: "open",
      reservedSavings: 0,
    };
    const before = computeBalancePosition({
      openingBalance: 200_000,
      openingSavings: 0,
      transactions: [],
      savingsEntries: [],
      plans: [plan],
      scopeEndExclusive: "2027-03-01",
    });
    expect(before.F).toBe(135_000);

    const afterPay = computeBalancePosition({
      openingBalance: 200_000,
      openingSavings: 0,
      transactions: [
        { id: "t1", direction: "expense", amount: 59_000, occurredOn: "2027-02-05", planId: "fw" },
      ],
      savingsEntries: [],
      plans: [{ ...plan, status: "settled" }],
      scopeEndExclusive: "2027-03-01",
    });
    expect(afterPay.F - before.F).toBe(6_000);

    const afterCorrect = computeBalancePosition({
      openingBalance: 200_000,
      openingSavings: 0,
      transactions: [
        { id: "t1", direction: "expense", amount: 60_000, occurredOn: "2027-02-05", planId: "fw" },
      ],
      savingsEntries: [],
      plans: [{ ...plan, status: "settled" }],
      scopeEndExclusive: "2027-03-01",
    });
    expect(afterCorrect.F - afterPay.F).toBe(-1_000);
  });

  it("does not silently cover pre-existing deficit when simulating a wish (C5)", () => {
    const sim = simulateWishAllocation(
      { S: 500_000, D: 500_000, A: 0, R: 100_000, H: 0, F: -100_000, T: 500_000 },
      200_000
    );
    expect(sim.suggestedReserve).toBe(200_000);
    expect(sim.afterWithSuggested.F).toBe(-100_000);
    expect(sim.remainingDeficit).toBe(100_000);
  });

  it("validates manual savings caps against F and T (C6)", () => {
    const pos = { S: 500_000, D: 200_000, A: 300_000, R: 100_000, H: 50_000, F: 250_000, T: 150_000 };
    expect(validateManualSavingsMove({ kind: "deposit", amount: 100_000, position: pos }).ok).toBe(true);
    expect(validateManualSavingsMove({ kind: "deposit", amount: 300_000, position: pos }).ok).toBe(false);
    expect(validateManualSavingsMove({ kind: "withdrawal", amount: 150_000, position: pos }).ok).toBe(true);
    expect(validateManualSavingsMove({ kind: "withdrawal", amount: 160_000, position: pos }).ok).toBe(false);
  });

  it("projects future months and current period accurately (C7)", () => {
    expect(
      computeFutureProjection({
        openingActive: 500_000,
        incomePlans: [3_500_000],
        expensePlansActive: [3_185_000],
      })
    ).toBe(815_000);
    expect(
      computeFutureProjection({
        openingActive: 500_000,
        incomePlans: [3_500_000],
        expensePlansActive: [3_185_000, 750_000],
      })
    ).toBe(65_000);
    expect(computeCurrentPeriodProjection(300_000, 3_500_000)).toBe(3_800_000);
  });
});
