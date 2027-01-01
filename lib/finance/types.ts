export type PeriodMode = "calendar" | "payday" | "flexible";

export type Direction = "income" | "expense";

export type IncomeSource =
  | "gaji"
  | "freelance"
  | "uang_saku"
  | "hadiah"
  | "pengembalian_utang"
  | "lainnya";

export type PlanGroupKind = "wajib" | "subscription" | "needs" | "wishes";

export type ScheduleKind = "recurring" | "installment";

export type PlanStatus = "open" | "settled" | "prior_paid" | "cancelled";

export type WishState = "available" | "purchased" | "archived";

export type SavingsKind = "deposit" | "withdrawal";

export type SavingsReason = "manual" | "rollover" | "purchase";

export type RolloverAction = "carry" | "cancel" | "release" | "reschedule";

export const DEFAULT_TIMEZONE = "Asia/Jakarta";

export const DEFAULT_CATEGORIES = [
  "Makan & minum",
  "Transportasi",
  "Tagihan & cicilan",
  "Langganan",
  "Pendidikan",
  "Kesehatan",
  "Perawatan diri",
  "Hiburan",
  "Belanja kebutuhan",
  "Lainnya",
] as const;

export const INCOME_SOURCE_LABELS: Record<IncomeSource, string> = {
  gaji: "Gaji",
  freelance: "Freelance",
  uang_saku: "Uang saku",
  hadiah: "Hadiah",
  pengembalian_utang: "Pengembalian utang",
  lainnya: "Lainnya",
};

export const PLAN_GROUP_LABELS: Record<PlanGroupKind, string> = {
  wajib: "Wajib",
  subscription: "Subscription",
  needs: "Needs",
  wishes: "Wishes",
};

export const PERIOD_MODE_LABELS: Record<PeriodMode, string> = {
  calendar: "Awal bulan",
  payday: "Tanggal gajian",
  flexible: "Fleksibel",
};

export interface BalancePosition {
  S: number;
  D: number;
  A: number;
  R: number;
  H: number;
  F: number;
  T: number;
}

export interface ActivePeriodSummary {
  id: string;
  started_on: string;
  ended_before: string | null;
  suggested_next_start: string | null;
  mode: PeriodMode;
  anchor_day: number | null;
}

export interface FinancialSnapshot extends BalancePosition {
  data_version: number;
  as_of: string;
  timezone: string;
  active_period: ActivePeriodSummary;
  scope_end_exclusive: string;
  open_income_estimates: number;
  current_period_projected_end: number;
}

export interface DueStatus {
  kind: "overdue" | "today" | "tomorrow" | "upcoming" | "none";
  daysDiff: number | null;
  label: string;
}

export interface PlanRecord {
  id: string;
  direction: Direction;
  name: string;
  source?: IncomeSource | null;
  categoryId?: string | null;
  groupKind?: PlanGroupKind | null;
  amount: number;
  targetOn: string;
  dueOn: string | null;
  status: PlanStatus;
  scheduleId?: string | null;
  sequenceNo?: number | null;
  wishId?: string | null;
  reservedSavings: number;
}

export interface TransactionRecord {
  id: string;
  direction: Direction;
  amount: number;
  occurredOn: string;
  source?: IncomeSource | null;
  categoryId?: string | null;
  description?: string | null;
  planId?: string | null;
  voidedAt?: string | null;
}

export interface SavingsEntryRecord {
  id: string;
  kind: SavingsKind;
  amount: number;
  occurredOn: string;
  reason: SavingsReason;
  transactionId?: string | null;
  closingPeriodId?: string | null;
  note?: string | null;
  voidedAt?: string | null;
}

export interface RolloverDecisionItem {
  planId: string;
  name: string;
  groupKind: PlanGroupKind;
  amount: number;
  reservedSavings: number;
  action: RolloverAction;
  newTargetOn?: string;
}

export interface PeriodClosePreview {
  closingBalanceYesterday: number;
  closingSavingsYesterday: number;
  closingActiveYesterday: number;
  carriedR: number;
  carriedH: number;
  divisible: number;
  availableTodayActive: number;
  maxDeposit: number;
  depositAmount: number;
  spare: number;
  salaryAmount: number;
  newPosition: BalancePosition;
}

export interface ActualReportCategoryRow {
  categoryId: string;
  name: string;
  total: number;
  count: number;
  isArchived?: boolean;
}

export interface ActualReportSourceRow {
  source: IncomeSource;
  total: number;
  count: number;
}

export interface ActualReport {
  rangeStart: string;
  rangeEndExclusive: string;
  rangeEndInclusive: string;
  openingBalance: number;
  openingSavings: number;
  openingActive: number;
  closingBalance: number;
  closingSavings: number;
  closingActive: number;
  totalIncome: number;
  totalExpense: number;
  netCashFlow: number;
  incomeCount: number;
  expenseCount: number;
  savingsDeposits: number;
  savingsWithdrawals: number;
  netSavingsChange: number;
  expenseByCategory: ActualReportCategoryRow[];
  incomeBySource: ActualReportSourceRow[];
}
