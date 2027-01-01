import { assertSafeRupiah } from "./currency";
import { addMonthsClamped } from "./dates";
import type { PlanRecord } from "./types";

/**
 * Splits total rupiah evenly across installments, placing any rounding remainder in the final item.
 */
export function splitInstallmentAmounts(
  totalAmount: number,
  installmentCount: number
): number[] {
  assertSafeRupiah(totalAmount, "Total cicilan");
  if (!Number.isInteger(installmentCount) || installmentCount < 2 || installmentCount > 240) {
    throw new Error("Tenor cicilan harus antara 2 sampai 240.");
  }

  const base = Math.floor(totalAmount / installmentCount);
  const remainder = totalAmount - base * installmentCount;
  const amounts = Array.from({ length: installmentCount }, () => base);
  amounts[installmentCount - 1] += remainder;
  return amounts;
}

export function validateInstallmentAmounts(
  totalAmount: number,
  customAmounts: number[]
): boolean {
  assertSafeRupiah(totalAmount, "Total cicilan");
  if (customAmounts.length < 2) {
    throw new Error("Minimal 2 cicilan.");
  }
  let sum = 0;
  for (const amount of customAmounts) {
    assertSafeRupiah(amount, "Nominal cicilan");
    sum += amount;
  }
  if (sum !== totalAmount) {
    throw new Error("Jumlah seluruh cicilan harus sama persis dengan total.");
  }
  return true;
}

export interface GeneratedInstallmentItem {
  sequenceNo: number;
  amount: number;
  dueOn: string;
  targetOn: string;
  status: "open" | "prior_paid";
}

export function generateInstallmentItems(input: {
  totalAmount: number;
  installmentCount: number;
  firstDueOn: string;
  intervalMonths?: number;
  priorPaidCount?: number;
  customAmounts?: number[];
}): GeneratedInstallmentItem[] {
  const interval = input.intervalMonths ?? 1;
  const priorPaid = input.priorPaidCount ?? 0;

  if (priorPaid < 0 || priorPaid >= input.installmentCount) {
    throw new Error("Jumlah cicilan lunas sebelumnya tidak valid.");
  }

  const amounts = input.customAmounts
    ? (validateInstallmentAmounts(input.totalAmount, input.customAmounts), input.customAmounts)
    : splitInstallmentAmounts(input.totalAmount, input.installmentCount);

  const anchorDay = Number(input.firstDueOn.slice(8, 10));

  return amounts.map((amount, index) => {
    const sequenceNo = index + 1;
    const dueOn = addMonthsClamped(input.firstDueOn, index * interval, anchorDay);
    return {
      sequenceNo,
      amount,
      dueOn,
      targetOn: dueOn,
      status: sequenceNo <= priorPaid ? "prior_paid" : "open",
    };
  });
}

export interface GeneratedRecurringOccurrence {
  sequenceNo: number;
  dueOn: string;
  targetOn: string;
}

export function generateRecurringOccurrences(input: {
  firstDueOn: string;
  intervalMonths: number;
  untilRangeOn: string;
  scheduleUntilOn?: string | null;
  stoppedOn?: string | null;
  existingSequenceNos?: Set<number>;
}): GeneratedRecurringOccurrence[] {
  if (!Number.isInteger(input.intervalMonths) || input.intervalMonths < 1) {
    throw new Error("Interval bulan harus minimal 1.");
  }

  const anchorDay = Number(input.firstDueOn.slice(8, 10));
  const maxUntil = addMonthsClamped(input.firstDueOn, 24, anchorDay);

  let effectiveUntil = input.untilRangeOn < maxUntil ? input.untilRangeOn : maxUntil;
  if (input.scheduleUntilOn && input.scheduleUntilOn < effectiveUntil) {
    effectiveUntil = input.scheduleUntilOn;
  }
  if (input.stoppedOn) {
    const lastActive = addMonthsClamped(input.stoppedOn, 0);
    if (lastActive <= effectiveUntil) {
      effectiveUntil = lastActive;
    }
  }

  const results: GeneratedRecurringOccurrence[] = [];
  let sequenceNo = 1;

  while (true) {
    const dueOn = addMonthsClamped(
      input.firstDueOn,
      (sequenceNo - 1) * input.intervalMonths,
      anchorDay
    );
    if (dueOn > effectiveUntil) {
      break;
    }
    if (input.stoppedOn && dueOn >= input.stoppedOn) {
      break;
    }
    if (!input.existingSequenceNos?.has(sequenceNo)) {
      results.push({ sequenceNo, dueOn, targetOn: dueOn });
    }
    sequenceNo += 1;
  }

  return results;
}

export function isPlanInActiveScope(
  plan: Pick<PlanRecord, "status" | "targetOn">,
  scopeEndExclusive: string
): boolean {
  return plan.status === "open" && plan.targetOn < scopeEndExclusive;
}

/**
 * Sorts open plans: overdue first (earliest dueOn), then upcoming by dueOn, then undated items last.
 */
export function sortPlansByPriority(plans: PlanRecord[], todayIso: string): PlanRecord[] {
  return [...plans].sort((a, b) => {
    const aHasDue = a.dueOn !== null;
    const bHasDue = b.dueOn !== null;
    if (aHasDue && !bHasDue) return -1;
    if (!aHasDue && bHasDue) return 1;

    if (a.dueOn && b.dueOn) {
      const aOverdue = a.dueOn < todayIso;
      const bOverdue = b.dueOn < todayIso;
      if (aOverdue && !bOverdue) return -1;
      if (!aOverdue && bOverdue) return 1;
      if (a.dueOn !== b.dueOn) return a.dueOn.localeCompare(b.dueOn);
    }

    if (a.targetOn !== b.targetOn) return a.targetOn.localeCompare(b.targetOn);
    return a.name.localeCompare(b.name);
  });
}

export interface InstallmentSummary {
  totalCount: number;
  paidCount: number;
  openCount: number;
  remainingAmount: number;
  nextDueOn: string | null;
}

export function computeInstallmentSummary(items: PlanRecord[]): InstallmentSummary {
  let paidCount = 0;
  let openCount = 0;
  let remainingAmount = 0;
  let nextDueOn: string | null = null;

  for (const item of items) {
    if (item.status === "settled" || item.status === "prior_paid") {
      paidCount += 1;
    } else if (item.status === "open") {
      openCount += 1;
      remainingAmount += item.amount;
      if (item.dueOn && (!nextDueOn || item.dueOn < nextDueOn)) {
        nextDueOn = item.dueOn;
      }
    }
  }

  return {
    totalCount: items.length,
    paidCount,
    openCount,
    remainingAmount,
    nextDueOn,
  };
}
