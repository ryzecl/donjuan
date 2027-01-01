import { describe, expect, test } from "bun:test";
import {
  computeBalancePosition,
  computeCurrentPeriodProjection,
  computeDefaultPurchaseWithdrawal,
  computeFutureProjection,
  simulateWishAllocation,
} from "@/lib/finance/engine";
import {
  generateInstallmentItems,
  generateRecurringOccurrences,
  splitInstallmentAmounts,
  validateInstallmentAmounts,
} from "@/lib/finance/plans";

describe("Tahap 4 planning domain (QA A7, C2, C5, C7, C8)", () => {
  test("A7: wishlist item simulation never silently covers pre-existing deficit", () => {
    const deficitPosition = {
      S: 1_000_000,
      D: 500_000,
      A: 500_000,
      R: 700_000,
      H: 0,
      F: -200_000,
      T: 500_000,
    };

    const sim = simulateWishAllocation(deficitPosition, 300_000);
    // Shortfall caused strictly by this wish is 300_000 (not 500_000).
    expect(sim.suggestedReserve).toBe(300_000);
    expect(sim.afterWithSuggested.F).toBe(-200_000);
    expect(sim.afterWithSuggested.T).toBe(200_000);
    expect(sim.remainingDeficit).toBe(200_000);
  });

  test("A7: purchase default withdrawal uses shortfall capped by reserved savings", () => {
    expect(
      computeDefaultPurchaseWithdrawal({
        actualAmount: 800_000,
        freeBalanceBeforeItem: 500_000,
        itemReservedSavings: 250_000,
      })
    ).toBe(250_000);

    expect(
      computeDefaultPurchaseWithdrawal({
        actualAmount: 400_000,
        freeBalanceBeforeItem: 500_000,
        itemReservedSavings: 250_000,
      })
    ).toBe(0);
  });

  test("C2: current period projection adds open income estimates without mutating F", () => {
    const pos = computeBalancePosition({
      openingBalance: 1_000_000,
      openingSavings: 0,
      transactions: [],
      savingsEntries: [],
      plans: [
        {
          id: "inc-1",
          direction: "income",
          name: "Freelance",
          amount: 500_000,
          targetOn: "2027-01-20",
          dueOn: null,
          status: "open",
          reservedSavings: 0,
        },
        {
          id: "exp-1",
          direction: "expense",
          name: "Listrik",
          amount: 200_000,
          targetOn: "2027-01-15",
          dueOn: "2027-01-15",
          status: "open",
          groupKind: "wajib",
          reservedSavings: 0,
        },
      ],
      scopeEndExclusive: "2027-02-01",
    });

    expect(pos.F).toBe(800_000);
    expect(computeCurrentPeriodProjection(pos.F, 500_000)).toBe(1_300_000);
  });

  test("C5: installment split puts rounding remainder in last installment and honors prior paid", () => {
    const split = splitInstallmentAmounts(1_000_000, 3);
    expect(split).toEqual([333_333, 333_333, 333_334]);

    const items = generateInstallmentItems({
      totalAmount: 1_000_000,
      installmentCount: 3,
      firstDueOn: "2027-01-31",
      priorPaidCount: 1,
    });
    expect(items.map((i) => i.status)).toEqual(["prior_paid", "open", "open"]);
    expect(items[1].dueOn).toBe("2027-02-28");
    expect(items[2].dueOn).toBe("2027-03-31");

    expect(validateInstallmentAmounts(1_000_000, [400_000, 300_000, 300_000])).toBe(
      true
    );
    expect(() =>
      validateInstallmentAmounts(1_000_000, [400_000, 300_000, 299_999])
    ).toThrow();
  });

  test("C7: recurring occurrence generator respects stoppedOn and existing sequence numbers", () => {
    const occurrences = generateRecurringOccurrences({
      firstDueOn: "2027-01-15",
      intervalMonths: 1,
      untilRangeOn: "2027-06-30",
      stoppedOn: "2027-04-01",
      existingSequenceNos: new Set([1, 2]),
    });

    expect(occurrences).toEqual([
      { sequenceNo: 3, dueOn: "2027-03-15", targetOn: "2027-03-15" },
    ]);
  });

  test("C8: future projection uses explicit opening active balance", () => {
    expect(
      computeFutureProjection({
        openingActive: 5_000_000,
        incomePlans: [1_000_000],
        expensePlansActive: [2_500_000, 750_000],
      })
    ).toBe(2_750_000);
  });
});
