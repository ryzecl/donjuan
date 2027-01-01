import type { RolloverAction } from "./types";

export interface ClosePreviewPlan {
  amount: number;
  reservedSavings: number;
  targetOn: string;
}

export interface ClosingPreviewPlan extends ClosePreviewPlan {
  id: string;
  direction: "income" | "expense";
}

export interface ClosePreviewDecision {
  action: RolloverAction;
  newTargetOn?: string;
}

/** Calculates the new period's F/T using the same target-date scope as the DB snapshot. */
export function computeClosePeriodPreview(input: {
  balanceToday: number;
  savingsToday: number;
  salaryAmount: number;
  depositAmount: number;
  scopeEndExclusive: string;
  closingPlans: ClosingPreviewPlan[];
  activeScopePlans: ClosePreviewPlan[];
  decisions: Record<string, ClosePreviewDecision | undefined>;
}) {
  let carriedR = 0;
  let carriedH = 0;

  for (const plan of input.closingPlans) {
    if (plan.direction !== "expense") continue;
    const decision = input.decisions[plan.id];
    const action = decision?.action ?? "carry";
    const targetOn = action === "reschedule" ? decision?.newTargetOn : plan.targetOn;
    if (
      (action === "carry" || action === "reschedule") &&
      targetOn &&
      targetOn < input.scopeEndExclusive
    ) {
      carriedR += plan.amount;
      carriedH += plan.reservedSavings;
    }
  }

  for (const plan of input.activeScopePlans) {
    if (plan.targetOn < input.scopeEndExclusive) {
      carriedR += plan.amount;
      carriedH += plan.reservedSavings;
    }
  }

  const newS = input.balanceToday + input.salaryAmount;
  const newD = input.savingsToday + input.depositAmount;
  const newA = newS - newD;
  return {
    carriedR,
    carriedH,
    newF: newA - (carriedR - carriedH),
    newT: newD - carriedH,
  };
}

export function omitRealizedSalaryPlanDecision<T extends { plan_id: string }>(
  decisions: T[],
  salaryPlanId: string | null | undefined
): T[] {
  return salaryPlanId
    ? decisions.filter((decision) => decision.plan_id !== salaryPlanId)
    : decisions;
}
