import { assertSafeRupiah } from "./currency";
import { getInclusiveEndDate, isDateInRange } from "./dates";
import type {
  ActualReport,
  BalancePosition,
  IncomeSource,
  PeriodClosePreview,
  PlanRecord,
  RolloverDecisionItem,
  SavingsEntryRecord,
  TransactionRecord,
} from "./types";

export function computeBalancePosition(input: {
  openingBalance: number;
  openingSavings: number;
  transactions: TransactionRecord[];
  savingsEntries: SavingsEntryRecord[];
  plans: PlanRecord[];
  scopeEndExclusive: string;
  asOfDate?: string;
}): BalancePosition {
  let S = assertSafeRupiah(input.openingBalance, "Saldo awal", { allowZero: true });
  let D = assertSafeRupiah(input.openingSavings, "Tabungan awal", { allowZero: true });

  for (const tx of input.transactions) {
    if (tx.voidedAt) continue;
    if (input.asOfDate && tx.occurredOn > input.asOfDate) continue;
    S += tx.direction === "income" ? tx.amount : -tx.amount;
  }

  for (const entry of input.savingsEntries) {
    if (entry.voidedAt) continue;
    if (input.asOfDate && entry.occurredOn > input.asOfDate) continue;
    D += entry.kind === "deposit" ? entry.amount : -entry.amount;
  }

  let R = 0;
  let H = 0;
  for (const plan of input.plans) {
    if (plan.status !== "open" || plan.direction !== "expense") continue;
    if (plan.targetOn >= input.scopeEndExclusive) continue;
    R += plan.amount;
    H += plan.reservedSavings;
  }

  const A = S - D;
  const F = A - (R - H);
  const T = D - H;

  return { S, D, A, R, H, F, T };
}

export interface WishSimulationResult {
  before: BalancePosition;
  afterWithoutSavings: BalancePosition;
  suggestedReserve: number;
  afterWithSuggested: BalancePosition;
  remainingDeficit: number;
}

/**
 * Simulates adding a wish to the active scope without mutating state.
 * Suggested cold-savings reserve only covers this item's shortfall (never silently covers existing deficit).
 */
export function simulateWishAllocation(
  current: BalancePosition,
  wishAmount: number,
  options: { alreadyIncluded?: boolean; currentReserved?: number } = {}
): WishSimulationResult {
  assertSafeRupiah(wishAmount, "Harga wish");
  const prevR = options.alreadyIncluded ? current.R - wishAmount : current.R;
  const prevH = options.alreadyIncluded
    ? current.H - (options.currentReserved ?? 0)
    : current.H;
  const freeBeforeItem = current.A - (prevR - prevH);
  const availableT = current.D - prevH;

  const afterWithoutSavings: BalancePosition = {
    S: current.S,
    D: current.D,
    A: current.A,
    R: prevR + wishAmount,
    H: prevH,
    F: current.A - (prevR + wishAmount - prevH),
    T: availableT,
  };

  // Shortfall caused strictly by this item, clamped to [0, min(wishAmount, availableT)].
  const itemShortfall = Math.max(0, wishAmount - Math.max(freeBeforeItem, 0));
  const suggestedReserve = Math.min(itemShortfall, wishAmount, Math.max(availableT, 0));

  const afterWithSuggested: BalancePosition = {
    S: current.S,
    D: current.D,
    A: current.A,
    R: afterWithoutSavings.R,
    H: prevH + suggestedReserve,
    F: current.A - (afterWithoutSavings.R - (prevH + suggestedReserve)),
    T: availableT - suggestedReserve,
  };

  return {
    before: current,
    afterWithoutSavings,
    suggestedReserve,
    afterWithSuggested,
    remainingDeficit: Math.max(0, -afterWithSuggested.F),
  };
}

/**
 * Default cold-savings withdrawal when purchasing a wish: shortfall after free balance before the item,
 * capped at the item's existing reserved amount.
 */
export function computeDefaultPurchaseWithdrawal(input: {
  actualAmount: number;
  freeBalanceBeforeItem: number;
  itemReservedSavings: number;
}): number {
  assertSafeRupiah(input.actualAmount, "Nominal aktual");
  const shortfall = Math.max(
    0,
    input.actualAmount - Math.max(input.freeBalanceBeforeItem, 0)
  );
  return Math.min(shortfall, Math.max(0, input.itemReservedSavings));
}

export function validateManualSavingsMove(input: {
  kind: "deposit" | "withdrawal";
  amount: number;
  position: BalancePosition;
}): { ok: boolean; maxAllowed: number; reason?: string } {
  assertSafeRupiah(input.amount, "Nominal tabungan");

  if (input.kind === "deposit") {
    const maxDeposit = Math.max(0, input.position.F);
    if (input.amount > maxDeposit) {
      return {
        ok: false,
        maxAllowed: maxDeposit,
        reason: "Setoran melebihi sisa uang bebas (F).",
      };
    }
    return { ok: true, maxAllowed: maxDeposit };
  }

  const maxWithdraw = Math.max(0, input.position.T);
  if (input.amount > maxWithdraw) {
    return {
      ok: false,
      maxAllowed: maxWithdraw,
      reason: "Penarikan melebihi tabungan yang tersedia (T).",
    };
  }
  return { ok: true, maxAllowed: maxWithdraw };
}

export function computePeriodClosePreview(input: {
  closingBalanceYesterday: number;
  closingSavingsYesterday: number;
  activeTodayBalance: number;
  decisions: RolloverDecisionItem[];
  depositAmount: number;
  salaryAmount?: number;
}): PeriodClosePreview {
  const closingActiveYesterday =
    input.closingBalanceYesterday - input.closingSavingsYesterday;

  let carriedR = 0;
  let carriedH = 0;
  for (const item of input.decisions) {
    if (item.action === "carry") {
      carriedR += item.amount;
      carriedH += item.reservedSavings;
    }
  }

  const divisible = closingActiveYesterday - (carriedR - carriedH);
  const salaryAmount = input.salaryAmount ?? 0;
  const availableTodayActive =
    input.activeTodayBalance + salaryAmount - (carriedR - carriedH);
  const maxDeposit = Math.max(
    0,
    Math.min(Math.max(divisible, 0), Math.max(availableTodayActive, 0))
  );

  const requestedDeposit = assertSafeRupiah(input.depositAmount, "Setoran tabungan", {
    allowZero: true,
  });
  if (requestedDeposit > maxDeposit) {
    throw new Error("Setoran melebihi batas sisa yang bisa dibagi.");
  }

  const spare = divisible - requestedDeposit;
  const newS = input.closingBalanceYesterday + salaryAmount;
  const newD = input.closingSavingsYesterday + requestedDeposit;
  const newA = newS - newD;
  const newF = newA - (carriedR - carriedH);
  const newT = newD - carriedH;

  return {
    closingBalanceYesterday: input.closingBalanceYesterday,
    closingSavingsYesterday: input.closingSavingsYesterday,
    closingActiveYesterday,
    carriedR,
    carriedH,
    divisible,
    availableTodayActive,
    maxDeposit,
    depositAmount: requestedDeposit,
    spare,
    salaryAmount,
    newPosition: {
      S: newS,
      D: newD,
      A: newA,
      R: carriedR,
      H: carriedH,
      F: newF,
      T: newT,
    },
  };
}

export function computeCurrentPeriodProjection(
  freeBalance: number,
  openIncomeEstimatesInScope: number
): number {
  return freeBalance + openIncomeEstimatesInScope;
}

export function computeFutureProjection(input: {
  openingActive: number;
  incomePlans: number[];
  expensePlansActive: number[];
}): number {
  const totalIncome = input.incomePlans.reduce((sum, n) => sum + n, 0);
  const totalExpense = input.expensePlansActive.reduce((sum, n) => sum + n, 0);
  return input.openingActive + totalIncome - totalExpense;
}

export function computeActualReport(input: {
  openingBalance: number;
  openingSavings: number;
  transactions: TransactionRecord[];
  savingsEntries: SavingsEntryRecord[];
  categoryNames: Record<string, string>;
  rangeStart: string;
  rangeEndExclusive: string;
}): ActualReport {
  let openS = input.openingBalance;
  let openD = input.openingSavings;
  let closeS = input.openingBalance;
  let closeD = input.openingSavings;
  let totalIncome = 0;
  let totalExpense = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  let savingsDeposits = 0;
  let savingsWithdrawals = 0;

  const categoryTotals = new Map<string, { total: number; count: number }>();
  const sourceTotals = new Map<IncomeSource, { total: number; count: number }>();

  for (const tx of input.transactions) {
    if (tx.voidedAt) continue;
    const signed = tx.direction === "income" ? tx.amount : -tx.amount;

    if (tx.occurredOn < input.rangeStart) {
      openS += signed;
    }
    if (tx.occurredOn < input.rangeEndExclusive) {
      closeS += signed;
    }

    if (isDateInRange(tx.occurredOn, input.rangeStart, input.rangeEndExclusive)) {
      if (tx.direction === "income") {
        totalIncome += tx.amount;
        incomeCount += 1;
        if (tx.source) {
          const prev = sourceTotals.get(tx.source) ?? { total: 0, count: 0 };
          sourceTotals.set(tx.source, {
            total: prev.total + tx.amount,
            count: prev.count + 1,
          });
        }
      } else {
        totalExpense += tx.amount;
        expenseCount += 1;
        if (tx.categoryId) {
          const prev = categoryTotals.get(tx.categoryId) ?? { total: 0, count: 0 };
          categoryTotals.set(tx.categoryId, {
            total: prev.total + tx.amount,
            count: prev.count + 1,
          });
        }
      }
    }
  }

  for (const entry of input.savingsEntries) {
    if (entry.voidedAt) continue;
    const signed = entry.kind === "deposit" ? entry.amount : -entry.amount;

    if (entry.occurredOn < input.rangeStart) {
      openD += signed;
    }
    if (entry.occurredOn < input.rangeEndExclusive) {
      closeD += signed;
    }

    if (isDateInRange(entry.occurredOn, input.rangeStart, input.rangeEndExclusive)) {
      if (entry.kind === "deposit") {
        savingsDeposits += entry.amount;
      } else {
        savingsWithdrawals += entry.amount;
      }
    }
  }

  return {
    rangeStart: input.rangeStart,
    rangeEndExclusive: input.rangeEndExclusive,
    rangeEndInclusive: getInclusiveEndDate(input.rangeEndExclusive),
    openingBalance: openS,
    openingSavings: openD,
    openingActive: openS - openD,
    closingBalance: closeS,
    closingSavings: closeD,
    closingActive: closeS - closeD,
    totalIncome,
    totalExpense,
    netCashFlow: totalIncome - totalExpense,
    incomeCount,
    expenseCount,
    savingsDeposits,
    savingsWithdrawals,
    netSavingsChange: savingsDeposits - savingsWithdrawals,
    expenseByCategory: [...categoryTotals.entries()]
      .map(([categoryId, agg]) => ({
        categoryId,
        name: input.categoryNames[categoryId] ?? "Kategori",
        total: agg.total,
        count: agg.count,
      }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
    incomeBySource: [...sourceTotals.entries()]
      .map(([source, agg]) => ({
        source,
        total: agg.total,
        count: agg.count,
      }))
      .sort((a, b) => b.total - a.total || a.source.localeCompare(b.source)),
  };
}

export interface HistoryValidationResult {
  valid: boolean;
  conflictDate?: string;
  reason?: "negative_savings" | "negative_active_balance" | "reserved_exceeds_savings";
}

export function validateHistoryBalances(input: {
  openingBalance: number;
  openingSavings: number;
  transactions: TransactionRecord[];
  savingsEntries: SavingsEntryRecord[];
  totalReservedSavings: number;
}): HistoryValidationResult {
  const dates = new Set<string>();
  const txDelta = new Map<string, number>();
  const savDelta = new Map<string, number>();

  for (const tx of input.transactions) {
    if (tx.voidedAt) continue;
    dates.add(tx.occurredOn);
    const prev = txDelta.get(tx.occurredOn) ?? 0;
    txDelta.set(
      tx.occurredOn,
      prev + (tx.direction === "income" ? tx.amount : -tx.amount)
    );
  }

  for (const entry of input.savingsEntries) {
    if (entry.voidedAt) continue;
    dates.add(entry.occurredOn);
    const prev = savDelta.get(entry.occurredOn) ?? 0;
    savDelta.set(
      entry.occurredOn,
      prev + (entry.kind === "deposit" ? entry.amount : -entry.amount)
    );
  }

  let s = input.openingBalance;
  let d = input.openingSavings;

  for (const date of [...dates].sort()) {
    s += txDelta.get(date) ?? 0;
    d += savDelta.get(date) ?? 0;
    if (d < 0) {
      return { valid: false, conflictDate: date, reason: "negative_savings" };
    }
    if (s < d) {
      return {
        valid: false,
        conflictDate: date,
        reason: "negative_active_balance",
      };
    }
  }

  if (input.totalReservedSavings > d) {
    return {
      valid: false,
      conflictDate: [...dates].sort().at(-1),
      reason: "reserved_exceeds_savings",
    };
  }

  return { valid: true };
}
