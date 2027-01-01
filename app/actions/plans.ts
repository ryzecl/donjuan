"use server";

import { revalidatePath } from "next/cache";
import { parseRupiahInput } from "@/lib/finance/currency";
import { getLocalToday, isValidIsoDate } from "@/lib/finance/dates";
import { validateInstallmentAmounts } from "@/lib/finance/plans";
import type {
  Direction,
  IncomeSource,
  PlanGroupKind,
  ScheduleKind,
} from "@/lib/finance/types";
import {
  rpcCancelPlan,
  rpcMaterializeRecurringPlans,
  rpcSaveForecastInput,
  rpcSavePlan,
  rpcSaveSchedule,
  rpcSettlePlan,
  rpcStopSchedule,
  rpcUpdateSchedule,
} from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";
import type { ActionResponse } from "./transactions";

function revalidatePlanViews(planId?: string) {
  revalidatePath("/beranda");
  revalidatePath("/rencana");
  if (planId) {
    revalidatePath(`/rencana/${planId}`);
  }
  revalidatePath("/transaksi");
  revalidatePath("/tabungan");
  revalidatePath("/laporan");
}

async function getAuthContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false as const,
      error: {
        ok: false,
        code: "DJ_UNAUTHORIZED",
        message: "Sesi kamu sudah berakhir. Silakan masuk kembali.",
      },
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("tracking_start, timezone")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!profile) {
    return {
      ok: false as const,
      error: {
        ok: false,
        code: "DJ_ONBOARDING_REQUIRED",
        message: "Selesaikan setup awal terlebih dahulu.",
      },
    };
  }

  return {
    ok: true as const,
    supabase,
    trackingStart: profile.tracking_start as string,
    today: getLocalToday(profile.timezone as string),
  };
}

export async function savePlanAction(input: {
  requestId: string;
  direction: Direction;
  name: string;
  amountRaw: string;
  targetOn: string;
  dueOn?: string | null;
  groupKind?: Exclude<PlanGroupKind, "wishes"> | null;
  source?: IncomeSource | null;
  categoryId?: string | null;
  planId?: string | null;
  expectedVersion?: number | null;
}): Promise<ActionResponse> {
  const ctx = await getAuthContext();
  if (!ctx.ok) return ctx.error;

  const name = input.name.trim();
  if (!name) {
    return { ok: false, code: "DJ_INVALID_INPUT", message: "Isi nama rencana terlebih dahulu." };
  }

  let amount: number;
  try {
    amount = parseRupiahInput(input.amountRaw);
  } catch (err) {
    return {
      ok: false,
      code: "DJ_INVALID_AMOUNT",
      message: err instanceof Error ? err.message : "Nominal rencana tidak valid.",
    };
  }

  if (!isValidIsoDate(input.targetOn)) {
    return { ok: false, code: "DJ_INVALID_DATE", message: "Tanggal target tidak valid." };
  }

  if (input.dueOn && !isValidIsoDate(input.dueOn)) {
    return { ok: false, code: "DJ_INVALID_DATE", message: "Tanggal jatuh tempo tidak valid." };
  }

  if (input.direction === "expense") {
    if (!input.groupKind) {
      return { ok: false, code: "DJ_INVALID_INPUT", message: "Pilih kelompok rencana." };
    }
    if ((input.groupKind === "wajib" || input.groupKind === "subscription") && !input.dueOn) {
      return {
        ok: false,
        code: "DJ_INVALID_DATE",
        message: "Rencana Wajib dan Subscription perlu tanggal jatuh tempo.",
      };
    }
    if (!input.categoryId) {
      return { ok: false, code: "DJ_INVALID_INPUT", message: "Pilih kategori pengeluaran." };
    }
  } else if (!input.source) {
    return { ok: false, code: "DJ_INVALID_INPUT", message: "Pilih sumber estimasi pemasukan." };
  }

  const res = await rpcSavePlan(ctx.supabase, {
    requestId: input.requestId,
    direction: input.direction,
    name,
    amount,
    targetOn: input.dueOn || input.targetOn,
    dueOn: input.dueOn || null,
    groupKind: input.direction === "expense" ? input.groupKind : null,
    source: input.direction === "income" ? input.source : null,
    categoryId: input.direction === "expense" ? input.categoryId : null,
    planId: input.planId ?? null,
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidatePlanViews(input.planId ?? res.data.result_ids.plan_id);
  return { ok: true, detail: { plan_id: res.data.result_ids.plan_id } };
}

export async function cancelPlanAction(input: {
  requestId: string;
  planId: string;
  expectedVersion?: number | null;
}): Promise<ActionResponse> {
  const ctx = await getAuthContext();
  if (!ctx.ok) return ctx.error;

  const res = await rpcCancelPlan(ctx.supabase, {
    requestId: input.requestId,
    planId: input.planId,
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidatePlanViews(input.planId);
  return { ok: true };
}

export async function saveScheduleAction(input: {
  requestId: string;
  name: string;
  kind: ScheduleKind;
  firstDueOn: string;
  defaultAmountRaw: string;
  direction?: Direction;
  groupKind?: Exclude<PlanGroupKind, "wishes"> | null;
  source?: IncomeSource | null;
  categoryId?: string | null;
  intervalMonths?: number;
  untilOn?: string | null;
  totalAmountRaw?: string;
  installmentCount?: number | null;
  priorPaidCount?: number;
  customAmountsRaw?: string[] | null;
  materializeUntil?: string | null;
}): Promise<ActionResponse> {
  const ctx = await getAuthContext();
  if (!ctx.ok) return ctx.error;

  const name = input.name.trim();
  if (!name) {
    return { ok: false, code: "DJ_INVALID_INPUT", message: "Isi nama jadwal terlebih dahulu." };
  }
  if (!isValidIsoDate(input.firstDueOn)) {
    return { ok: false, code: "DJ_INVALID_DATE", message: "Tanggal jatuh tempo pertama tidak valid." };
  }

  const direction: Direction = input.direction ?? "expense";
  const intervalMonths = input.intervalMonths ?? 1;

  if (input.kind === "installment") {
    let totalAmount: number;
    try {
      totalAmount = parseRupiahInput(input.totalAmountRaw ?? "");
    } catch (err) {
      return {
        ok: false,
        code: "DJ_INVALID_AMOUNT",
        message: err instanceof Error ? err.message : "Total cicilan tidak valid.",
      };
    }

    const installmentCount = Number(input.installmentCount ?? 0);
    const priorPaidCount = Number(input.priorPaidCount ?? 0);
    if (!Number.isInteger(installmentCount) || installmentCount < 2 || installmentCount > 240) {
      return { ok: false, code: "DJ_INVALID_INPUT", message: "Tenor cicilan harus antara 2 sampai 240." };
    }
    if (!Number.isInteger(priorPaidCount) || priorPaidCount < 0 || priorPaidCount >= installmentCount) {
      return {
        ok: false,
        code: "DJ_INVALID_INPUT",
        message: "Jumlah cicilan yang sudah lunas tidak valid.",
      };
    }

    let customAmounts: number[] | null = null;
    if (input.customAmountsRaw && input.customAmountsRaw.length > 0) {
      try {
        customAmounts = input.customAmountsRaw.map((raw) => parseRupiahInput(raw));
        validateInstallmentAmounts(totalAmount, customAmounts);
      } catch (err) {
        return {
          ok: false,
          code: "DJ_INVALID_AMOUNT",
          message: err instanceof Error ? err.message : "Rincian cicilan khusus tidak valid.",
        };
      }
    }

    const defaultAmount = Math.floor(totalAmount / installmentCount);
    const res = await rpcSaveSchedule(ctx.supabase, {
      requestId: input.requestId,
      name,
      kind: "installment",
      firstDueOn: input.firstDueOn,
      defaultAmount,
      direction: "expense",
      groupKind: input.groupKind ?? "wajib",
      categoryId: input.categoryId ?? null,
      intervalMonths,
      totalAmount,
      installmentCount,
      priorPaidCount,
      customAmounts,
    });

    if (!res.ok) {
      return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
    }

    revalidatePlanViews();
    return { ok: true, detail: { schedule_id: res.data.result_ids.schedule_id } };
  }

  let defaultAmount: number;
  try {
    defaultAmount = parseRupiahInput(input.defaultAmountRaw);
  } catch (err) {
    return {
      ok: false,
      code: "DJ_INVALID_AMOUNT",
      message: err instanceof Error ? err.message : "Nominal jadwal tidak valid.",
    };
  }

  if (input.untilOn && !isValidIsoDate(input.untilOn)) {
    return { ok: false, code: "DJ_INVALID_DATE", message: "Tanggal berakhir jadwal tidak valid." };
  }

  const res = await rpcSaveSchedule(ctx.supabase, {
    requestId: input.requestId,
    name,
    kind: "recurring",
    firstDueOn: input.firstDueOn,
    defaultAmount,
    direction,
    groupKind: direction === "expense" ? input.groupKind ?? "subscription" : null,
    source: direction === "income" ? input.source ?? null : null,
    categoryId: direction === "expense" ? input.categoryId ?? null : null,
    intervalMonths,
    untilOn: input.untilOn || null,
    materializeUntil: input.materializeUntil ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidatePlanViews();
  return { ok: true, detail: { schedule_id: res.data.result_ids.schedule_id } };
}

export async function updateScheduleAction(input: {
  requestId: string;
  scheduleId: string;
  name: string;
  defaultAmountRaw: string;
  categoryId?: string | null;
  untilOn?: string | null;
  fromSequenceNo?: number;
  expectedVersion?: number | null;
}): Promise<ActionResponse> {
  const ctx = await getAuthContext();
  if (!ctx.ok) return ctx.error;

  const name = input.name.trim();
  if (!name) {
    return { ok: false, code: "DJ_INVALID_INPUT", message: "Nama jadwal tidak boleh kosong." };
  }

  let defaultAmount: number;
  try {
    defaultAmount = parseRupiahInput(input.defaultAmountRaw);
  } catch (err) {
    return {
      ok: false,
      code: "DJ_INVALID_AMOUNT",
      message: err instanceof Error ? err.message : "Nominal baru tidak valid.",
    };
  }

  if (input.untilOn && !isValidIsoDate(input.untilOn)) {
    return { ok: false, code: "DJ_INVALID_DATE", message: "Tanggal berakhir tidak valid." };
  }

  const res = await rpcUpdateSchedule(ctx.supabase, {
    requestId: input.requestId,
    scheduleId: input.scheduleId,
    name,
    defaultAmount,
    categoryId: input.categoryId ?? null,
    untilOn: input.untilOn || null,
    fromSequenceNo: input.fromSequenceNo ?? 1,
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidatePlanViews();
  return { ok: true };
}

export async function stopScheduleAction(input: {
  requestId: string;
  scheduleId: string;
  stopOn?: string | null;
  expectedVersion?: number | null;
}): Promise<ActionResponse> {
  const ctx = await getAuthContext();
  if (!ctx.ok) return ctx.error;

  if (input.stopOn && !isValidIsoDate(input.stopOn)) {
    return { ok: false, code: "DJ_INVALID_DATE", message: "Tanggal berhenti tidak valid." };
  }

  const res = await rpcStopSchedule(ctx.supabase, {
    requestId: input.requestId,
    scheduleId: input.scheduleId,
    stopOn: input.stopOn || ctx.today,
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidatePlanViews();
  return { ok: true, detail: { cancelled_count: res.data.result_ids.cancelled_count } };
}

export async function settlePlanAction(input: {
  requestId: string;
  planId: string;
  actualAmountRaw: string;
  occurredOn?: string | null;
  categoryId?: string | null;
  description?: string | null;
  withdrawalAmountRaw?: string;
  savingsApproved?: boolean;
  expectedVersion?: number | null;
}): Promise<ActionResponse> {
  const ctx = await getAuthContext();
  if (!ctx.ok) return ctx.error;

  let actualAmount: number;
  try {
    actualAmount = parseRupiahInput(input.actualAmountRaw);
  } catch (err) {
    return {
      ok: false,
      code: "DJ_INVALID_AMOUNT",
      message: err instanceof Error ? err.message : "Nominal aktual tidak valid.",
    };
  }

  const occurredOn = input.occurredOn || ctx.today;
  if (!isValidIsoDate(occurredOn)) {
    return { ok: false, code: "DJ_INVALID_DATE", message: "Tanggal transaksi tidak valid." };
  }
  if (occurredOn > ctx.today || occurredOn < ctx.trackingStart) {
    return {
      ok: false,
      code: "DJ_INVALID_DATE",
      message: `Tanggal harus di antara ${ctx.trackingStart} sampai ${ctx.today}.`,
    };
  }

  let withdrawalAmount = 0;
  if (input.withdrawalAmountRaw && input.withdrawalAmountRaw.trim() !== "") {
    try {
      withdrawalAmount = parseRupiahInput(input.withdrawalAmountRaw, { allowZero: true });
    } catch (err) {
      return {
        ok: false,
        code: "DJ_INVALID_AMOUNT",
        message: err instanceof Error ? err.message : "Nominal penarikan tidak valid.",
      };
    }
  }

  const res = await rpcSettlePlan(ctx.supabase, {
    requestId: input.requestId,
    planId: input.planId,
    actualAmount,
    occurredOn,
    categoryId: input.categoryId ?? null,
    description: input.description?.trim() || null,
    withdrawalAmount,
    savingsApproved: Boolean(input.savingsApproved),
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidatePlanViews(input.planId);
  return { ok: true, detail: { transaction_id: res.data.result_ids.transaction_id } };
}

export async function saveForecastInputAction(input: {
  requestId: string;
  rangeStart: string;
  rangeEndExclusive: string;
  openingActiveRaw: string;
}): Promise<ActionResponse> {
  const ctx = await getAuthContext();
  if (!ctx.ok) return ctx.error;

  if (!isValidIsoDate(input.rangeStart) || !isValidIsoDate(input.rangeEndExclusive)) {
    return { ok: false, code: "DJ_INVALID_DATE", message: "Rentang bulan proyeksi tidak valid." };
  }

  let openingActive: number;
  try {
    openingActive = parseRupiahInput(input.openingActiveRaw, { allowZero: true });
  } catch (err) {
    return {
      ok: false,
      code: "DJ_INVALID_AMOUNT",
      message: err instanceof Error ? err.message : "Saldo awal aktif tidak valid.",
    };
  }

  const res = await rpcSaveForecastInput(ctx.supabase, {
    requestId: input.requestId,
    rangeStart: input.rangeStart,
    rangeEndExclusive: input.rangeEndExclusive,
    openingActive,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidatePath("/rencana");
  return { ok: true };
}

export async function materializePlansUntilAction(untilOn: string): Promise<ActionResponse> {
  const ctx = await getAuthContext();
  if (!ctx.ok) return ctx.error;

  if (!isValidIsoDate(untilOn)) {
    return { ok: false, code: "DJ_INVALID_DATE", message: "Tanggal proyeksi tidak valid." };
  }

  const res = await rpcMaterializeRecurringPlans(ctx.supabase, untilOn);
  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  if (res.data.inserted_count > 0) {
    revalidatePath("/rencana");
    revalidatePath("/beranda");
  }
  return { ok: true, detail: { inserted_count: res.data.inserted_count } };
}