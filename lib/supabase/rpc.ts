import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ActualReport,
  Direction,
  FinancialSnapshot,
  IncomeSource,
  PeriodMode,
  PlanGroupKind,
  RolloverAction,
  SavingsKind,
  ScheduleKind,
} from "@/lib/finance/types";
import { parseSupabaseError, type AppError } from "./errors";

export type RpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: AppError };

export interface MutationResponse<TIds = Record<string, unknown>> {
  result_ids: TIds;
  snapshot?: FinancialSnapshot;
}

export function createRequestId(): string {
  return crypto.randomUUID();
}

async function callRpc<T>(
  supabase: SupabaseClient,
  fnName: string,
  params?: Record<string, unknown>
): Promise<RpcResult<T>> {
  const { data, error } = await supabase.rpc(fnName, params);
  if (error) {
    return { ok: false, error: parseSupabaseError(error) };
  }
  return { ok: true, data: data as T };
}

export function rpcGetFinancialPosition(
  supabase: SupabaseClient,
  asOf?: string
) {
  return callRpc<FinancialSnapshot>(supabase, "get_financial_position", {
    p_as_of: asOf ?? null,
  });
}

export interface RawPeriodReport {
  range_start: string;
  range_end_exclusive: string;
  range_end_inclusive: string;
  opening_balance: number | string;
  opening_savings: number | string;
  opening_active: number | string;
  closing_balance: number | string;
  closing_savings: number | string;
  closing_active: number | string;
  total_income: number | string;
  total_expense: number | string;
  net_cash_flow: number | string;
  income_count: number | string;
  expense_count: number | string;
  savings_deposits: number | string;
  savings_withdrawals: number | string;
  net_savings_change: number | string;
  expense_by_category: Array<{
    category_id: string;
    name: string;
    is_archived?: boolean;
    total: number | string;
    count: number | string;
  }> | null;
  income_by_source: Array<{
    source: IncomeSource;
    total: number | string;
    count: number | string;
  }> | null;
}

export function mapRawPeriodReport(raw: RawPeriodReport): ActualReport {
  return {
    rangeStart: raw.range_start,
    rangeEndExclusive: raw.range_end_exclusive,
    rangeEndInclusive: raw.range_end_inclusive,
    openingBalance: Number(raw.opening_balance),
    openingSavings: Number(raw.opening_savings),
    openingActive: Number(raw.opening_active),
    closingBalance: Number(raw.closing_balance),
    closingSavings: Number(raw.closing_savings),
    closingActive: Number(raw.closing_active),
    totalIncome: Number(raw.total_income),
    totalExpense: Number(raw.total_expense),
    netCashFlow: Number(raw.net_cash_flow),
    incomeCount: Number(raw.income_count),
    expenseCount: Number(raw.expense_count),
    savingsDeposits: Number(raw.savings_deposits),
    savingsWithdrawals: Number(raw.savings_withdrawals),
    netSavingsChange: Number(raw.net_savings_change),
    expenseByCategory: (raw.expense_by_category ?? []).map((row) => ({
      categoryId: row.category_id,
      name: row.name,
      total: Number(row.total),
      count: Number(row.count),
      isArchived: Boolean(row.is_archived),
    })),
    incomeBySource: (raw.income_by_source ?? []).map((row) => ({
      source: row.source,
      total: Number(row.total),
      count: Number(row.count),
    })),
  };
}

export async function rpcGetPeriodReport(
  supabase: SupabaseClient,
  rangeStart: string,
  rangeEndExclusive: string
): Promise<RpcResult<ActualReport>> {
  const res = await callRpc<RawPeriodReport>(supabase, "get_period_report", {
    p_range_start: rangeStart,
    p_range_end_exclusive: rangeEndExclusive,
  });
  if (!res.ok) {
    return res;
  }
  return { ok: true, data: mapRawPeriodReport(res.data) };
}

export function rpcCompleteOnboarding(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    displayName: string;
    openingBalance: number;
    openingSavings?: number;
    periodMode: PeriodMode;
    anchorDay?: number | null;
    timezone: string;
    trackingStart?: string | null;
  }
) {
  return callRpc<MutationResponse<{ user_id: string; period_id: string; already_completed: boolean }>>(
    supabase,
    "complete_onboarding",
    {
      p_request_id: input.requestId,
      p_display_name: input.displayName,
      p_opening_balance: input.openingBalance,
      p_opening_savings: input.openingSavings ?? 0,
      p_period_mode: input.periodMode,
      p_anchor_day: input.anchorDay ?? null,
      p_timezone: input.timezone,
      p_tracking_start: input.trackingStart ?? null,
    }
  );
}

export function rpcSaveTransaction(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    direction: Direction;
    amount: number;
    occurredOn: string;
    source?: IncomeSource | null;
    categoryId?: string | null;
    description?: string | null;
    planId?: string | null;
    withdrawalAmount?: number;
    savingsApproved?: boolean;
    expectedVersion?: number | null;
  }
) {
  return callRpc<MutationResponse<{ transaction_id: string; plan_id?: string; withdrawal_id?: string | null }>>(
    supabase,
    "save_transaction",
    {
      p_request_id: input.requestId,
      p_direction: input.direction,
      p_amount: input.amount,
      p_occurred_on: input.occurredOn,
      p_source: input.source ?? null,
      p_category_id: input.categoryId ?? null,
      p_description: input.description ?? null,
      p_plan_id: input.planId ?? null,
      p_withdrawal_amount: input.withdrawalAmount ?? 0,
      p_savings_approved: input.savingsApproved ?? false,
      p_expected_version: input.expectedVersion ?? null,
    }
  );
}

export function rpcMoveSavings(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    kind: SavingsKind;
    amount: number;
    occurredOn?: string | null;
    note?: string | null;
    expectedVersion?: number | null;
  }
) {
  return callRpc<MutationResponse<{ savings_entry_id: string }>>(
    supabase,
    "move_savings",
    {
      p_request_id: input.requestId,
      p_kind: input.kind,
      p_amount: input.amount,
      p_occurred_on: input.occurredOn ?? null,
      p_note: input.note ?? null,
      p_expected_version: input.expectedVersion ?? null,
    }
  );
}

export function rpcSavePlan(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    direction: Direction;
    name: string;
    amount: number;
    targetOn: string;
    dueOn?: string | null;
    groupKind?: Exclude<PlanGroupKind, "wishes"> | null;
    source?: IncomeSource | null;
    categoryId?: string | null;
    planId?: string | null;
    expectedVersion?: number | null;
  }
) {
  return callRpc<MutationResponse<{ plan_id: string }>>(supabase, "save_plan", {
    p_request_id: input.requestId,
    p_direction: input.direction,
    p_name: input.name,
    p_amount: input.amount,
    p_target_on: input.targetOn,
    p_due_on: input.dueOn ?? null,
    p_group_kind: input.groupKind ?? null,
    p_source: input.source ?? null,
    p_category_id: input.categoryId ?? null,
    p_plan_id: input.planId ?? null,
    p_expected_version: input.expectedVersion ?? null,
  });
}

export function rpcSaveSchedule(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    name: string;
    kind: ScheduleKind;
    firstDueOn: string;
    defaultAmount: number;
    direction?: Direction;
    groupKind?: Exclude<PlanGroupKind, "wishes"> | null;
    source?: IncomeSource | null;
    categoryId?: string | null;
    intervalMonths?: number;
    untilOn?: string | null;
    totalAmount?: number | null;
    installmentCount?: number | null;
    priorPaidCount?: number;
    customAmounts?: number[] | null;
    materializeUntil?: string | null;
  }
) {
  return callRpc<MutationResponse<{ schedule_id: string }>>(
    supabase,
    "save_schedule",
    {
      p_request_id: input.requestId,
      p_name: input.name,
      p_kind: input.kind,
      p_first_due_on: input.firstDueOn,
      p_default_amount: input.defaultAmount,
      p_direction: input.direction ?? "expense",
      p_group_kind: input.groupKind ?? null,
      p_source: input.source ?? null,
      p_category_id: input.categoryId ?? null,
      p_interval_months: input.intervalMonths ?? 1,
      p_until_on: input.untilOn ?? null,
      p_total_amount: input.totalAmount ?? null,
      p_installment_count: input.installmentCount ?? null,
      p_prior_paid_count: input.priorPaidCount ?? 0,
      p_custom_amounts: input.customAmounts ?? null,
      p_materialize_until: input.materializeUntil ?? null,
    }
  );
}

export function rpcAllocateWish(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    wishId: string;
    targetOn: string;
    reservedSavings?: number;
    savingsApproved?: boolean;
    expectedVersion?: number | null;
  }
) {
  return callRpc<
    MutationResponse<{ plan_id: string; wish_id: string; reserved_savings: number }>
  >(supabase, "allocate_wish", {
    p_request_id: input.requestId,
    p_wish_id: input.wishId,
    p_target_on: input.targetOn,
    p_reserved_savings: input.reservedSavings ?? 0,
    p_savings_approved: input.savingsApproved ?? false,
    p_expected_version: input.expectedVersion ?? null,
  });
}

export function rpcSettlePlan(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    planId: string;
    actualAmount: number;
    occurredOn?: string | null;
    categoryId?: string | null;
    description?: string | null;
    withdrawalAmount?: number;
    savingsApproved?: boolean;
    expectedVersion?: number | null;
  }
) {
  return callRpc<
    MutationResponse<{ transaction_id: string; plan_id: string; withdrawal_id: string | null }>
  >(supabase, "settle_plan", {
    p_request_id: input.requestId,
    p_plan_id: input.planId,
    p_actual_amount: input.actualAmount,
    p_occurred_on: input.occurredOn ?? null,
    p_category_id: input.categoryId ?? null,
    p_description: input.description ?? null,
    p_withdrawal_amount: input.withdrawalAmount ?? 0,
    p_savings_approved: input.savingsApproved ?? false,
    p_expected_version: input.expectedVersion ?? null,
  });
}

export function rpcClosePeriod(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    expectedVersion: number;
    decisions: Array<{ plan_id: string; action: RolloverAction; new_target_on?: string }>;
    depositAmount: number;
    salary?: { amount: number; description?: string; plan_id?: string | null } | null;
    nextSuggestedStart?: string | null;
    closeOn?: string | null;
  }
) {
  return callRpc<
    MutationResponse<{
      closed_period_id: string;
      new_period_id: string;
      rollover_entry_id: string | null;
      salary_transaction_id: string | null;
      divisible: number;
      deposit_amount: number;
      spare: number;
    }>
  >(supabase, "close_period", {
    p_request_id: input.requestId,
    p_expected_version: input.expectedVersion,
    p_decisions: input.decisions,
    p_deposit_amount: input.depositAmount,
    p_salary: input.salary ?? null,
    p_next_suggested_start: input.nextSuggestedStart ?? null,
    p_close_on: input.closeOn ?? null,
  });
}

export function rpcCorrectTransaction(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    transactionId: string;
    amount: number;
    occurredOn: string;
    source?: IncomeSource | null;
    categoryId?: string | null;
    description?: string | null;
    withdrawalAmount?: number | null;
    savingsApproved?: boolean;
    expectedVersion?: number | null;
  }
) {
  return callRpc<
    MutationResponse<{ transaction_id: string; withdrawal_amount: number }>
  >(supabase, "correct_transaction", {
    p_request_id: input.requestId,
    p_transaction_id: input.transactionId,
    p_amount: input.amount,
    p_occurred_on: input.occurredOn,
    p_source: input.source ?? null,
    p_category_id: input.categoryId ?? null,
    p_description: input.description ?? null,
    p_withdrawal_amount: input.withdrawalAmount ?? null,
    p_savings_approved: input.savingsApproved ?? false,
    p_expected_version: input.expectedVersion ?? null,
  });
}

export function rpcVoidTransaction(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    transactionId: string;
    expectedVersion?: number | null;
  }
) {
  return callRpc<
    MutationResponse<{ transaction_id: string; reopened_plan_id: string | null }>
  >(supabase, "void_transaction", {
    p_request_id: input.requestId,
    p_transaction_id: input.transactionId,
    p_expected_version: input.expectedVersion ?? null,
  });
}

export function rpcUpdateSettings(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    displayName: string;
    timezone: string;
    periodMode: PeriodMode;
    anchorDay?: number | null;
    expectedVersion?: number | null;
  }
) {
  return callRpc<MutationResponse<{ user_id: string; period_id: string }>>(
    supabase,
    "update_settings",
    {
      p_request_id: input.requestId,
      p_display_name: input.displayName,
      p_timezone: input.timezone,
      p_period_mode: input.periodMode,
      p_anchor_day: input.anchorDay ?? null,
      p_expected_version: input.expectedVersion ?? null,
    }
  );
}

export function rpcSaveCategory(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    name: string;
    categoryId?: string | null;
  }
) {
  return callRpc<MutationResponse<{ category_id: string }>>(
    supabase,
    "save_category",
    {
      p_request_id: input.requestId,
      p_name: input.name,
      p_category_id: input.categoryId ?? null,
    }
  );
}

export function rpcArchiveCategory(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    categoryId: string;
    archived?: boolean;
  }
) {
  return callRpc<MutationResponse<{ category_id: string; archived: boolean }>>(
    supabase,
    "archive_category",
    {
      p_request_id: input.requestId,
      p_category_id: input.categoryId,
      p_archived: input.archived ?? true,
    }
  );
}

export interface ChangeHistoryItem {
  id: string;
  entity_type: string;
  entity_id: string;
  operation: string;
  before_values: Record<string, unknown> | null;
  after_values: Record<string, unknown> | null;
  created_at: string;
}

export function rpcGetChangeHistory(
  supabase: SupabaseClient,
  input: {
    entityType?: string | null;
    entityId?: string | null;
    limit?: number;
    offset?: number;
  } = {}
) {
  return callRpc<{ items: ChangeHistoryItem[]; limit: number; offset: number }>(
    supabase,
    "get_change_history",
    {
      p_entity_type: input.entityType ?? null,
      p_entity_id: input.entityId ?? null,
      p_limit: input.limit ?? 50,
      p_offset: input.offset ?? 0,
    }
  );
}

export function rpcCancelPlan(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    planId: string;
    expectedVersion?: number | null;
  }
) {
  return callRpc<MutationResponse<{ plan_id: string }>>(supabase, "cancel_plan", {
    p_request_id: input.requestId,
    p_plan_id: input.planId,
    p_expected_version: input.expectedVersion ?? null,
  });
}

export function rpcUpdateSchedule(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    scheduleId: string;
    name: string;
    defaultAmount: number;
    categoryId?: string | null;
    untilOn?: string | null;
    fromSequenceNo?: number;
    expectedVersion?: number | null;
  }
) {
  return callRpc<MutationResponse<{ schedule_id: string }>>(
    supabase,
    "update_schedule",
    {
      p_request_id: input.requestId,
      p_schedule_id: input.scheduleId,
      p_name: input.name,
      p_default_amount: input.defaultAmount,
      p_category_id: input.categoryId ?? null,
      p_until_on: input.untilOn ?? null,
      p_from_sequence_no: input.fromSequenceNo ?? 1,
      p_expected_version: input.expectedVersion ?? null,
    }
  );
}

export function rpcStopSchedule(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    scheduleId: string;
    stopOn?: string | null;
    expectedVersion?: number | null;
  }
) {
  return callRpc<MutationResponse<{ schedule_id: string; cancelled_count: number }>>(
    supabase,
    "stop_schedule",
    {
      p_request_id: input.requestId,
      p_schedule_id: input.scheduleId,
      p_stop_on: input.stopOn ?? null,
      p_expected_version: input.expectedVersion ?? null,
    }
  );
}

export function rpcMaterializeRecurringPlans(
  supabase: SupabaseClient,
  untilOn: string
) {
  return callRpc<{ inserted_count: number }>(
    supabase,
    "materialize_recurring_plans",
    {
      p_until_on: untilOn,
    }
  );
}

export function rpcSaveWish(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    name: string;
    categoryId: string;
    estimatedAmount: number;
    note?: string | null;
    wishId?: string | null;
    expectedVersion?: number | null;
  }
) {
  return callRpc<MutationResponse<{ wish_id: string }>>(supabase, "save_wish", {
    p_request_id: input.requestId,
    p_name: input.name,
    p_category_id: input.categoryId,
    p_estimated_amount: input.estimatedAmount,
    p_note: input.note ?? null,
    p_wish_id: input.wishId ?? null,
    p_expected_version: input.expectedVersion ?? null,
  });
}

export function rpcArchiveWish(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    wishId: string;
    archived?: boolean;
    expectedVersion?: number | null;
  }
) {
  return callRpc<MutationResponse<{ wish_id: string }>>(supabase, "archive_wish", {
    p_request_id: input.requestId,
    p_wish_id: input.wishId,
    p_archived: input.archived ?? true,
    p_expected_version: input.expectedVersion ?? null,
  });
}

export function rpcReleaseWish(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    wishId: string;
    expectedVersion?: number | null;
  }
) {
  return callRpc<MutationResponse<{ wish_id: string; released_plan_id: string }>>(
    supabase,
    "release_wish",
    {
      p_request_id: input.requestId,
      p_wish_id: input.wishId,
      p_expected_version: input.expectedVersion ?? null,
    }
  );
}

export function rpcSaveForecastInput(
  supabase: SupabaseClient,
  input: {
    requestId: string;
    rangeStart: string;
    rangeEndExclusive: string;
    openingActive: number;
  }
) {
  return callRpc<MutationResponse<{ forecast_input_id: string }>>(
    supabase,
    "save_forecast_input",
    {
      p_request_id: input.requestId,
      p_range_start: input.rangeStart,
      p_range_end_exclusive: input.rangeEndExclusive,
      p_opening_active: input.openingActive,
    }
  );
}
