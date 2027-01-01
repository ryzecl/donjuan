"use server";

import { revalidatePath } from "next/cache";
import { parseRupiahInput } from "@/lib/finance/currency";
import { getLocalToday, isValidIsoDate } from "@/lib/finance/dates";
import type { Direction, IncomeSource } from "@/lib/finance/types";
import {
  rpcCorrectTransaction,
  rpcSaveTransaction,
  rpcVoidTransaction,
} from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";

export interface ActionResponse {
  ok: boolean;
  code?: string;
  message?: string;
  detail?: Record<string, unknown>;
}

function revalidateFinanceViews() {
  revalidatePath("/beranda");
  revalidatePath("/transaksi");
  revalidatePath("/tabungan");
  revalidatePath("/rencana");
  revalidatePath("/laporan");
  revalidatePath("/pengaturan");
}

async function getProfileBounds() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false as const, error: { ok: false, code: "DJ_UNAUTHORIZED", message: "Sesi kamu sudah berakhir. Silakan masuk kembali." } };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("tracking_start, timezone")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!profile) {
    return { ok: false as const, error: { ok: false, code: "DJ_ONBOARDING_REQUIRED", message: "Selesaikan setup awal terlebih dahulu." } };
  }

  return {
    ok: true as const,
    supabase,
    trackingStart: profile.tracking_start as string,
    today: getLocalToday(profile.timezone as string),
  };
}

export async function saveTransactionAction(input: {
  requestId: string;
  direction: Direction;
  amountRaw: string;
  occurredOn: string;
  source?: IncomeSource | null;
  categoryId?: string | null;
  description?: string | null;
  planId?: string | null;
  withdrawalAmountRaw?: string;
  savingsApproved?: boolean;
  expectedVersion?: number | null;
}): Promise<ActionResponse> {
  const ctx = await getProfileBounds();
  if (!ctx.ok) return ctx.error;

  let amount: number;
  try {
    amount = parseRupiahInput(input.amountRaw);
  } catch (err) {
    return { ok: false, code: "DJ_INVALID_AMOUNT", message: err instanceof Error ? err.message : "Nominal tidak valid." };
  }

  if (!isValidIsoDate(input.occurredOn)) {
    return { ok: false, code: "DJ_INVALID_DATE", message: "Tanggal transaksi tidak valid." };
  }
  if (input.occurredOn > ctx.today) {
    return {
      ok: false,
      code: "DJ_INVALID_DATE",
      message: "Tanggal mendatang sebaiknya dicatat di halaman Rencana, bukan sebagai transaksi aktual.",
    };
  }
  if (input.occurredOn < ctx.trackingStart) {
    return {
      ok: false,
      code: "DJ_INVALID_DATE",
      message: `Tanggal transaksi tidak boleh sebelum tanggal mulai pencatatan (${ctx.trackingStart}).`,
    };
  }

  let withdrawalAmount = 0;
  if (input.withdrawalAmountRaw && input.withdrawalAmountRaw.trim() !== "") {
    try {
      withdrawalAmount = parseRupiahInput(input.withdrawalAmountRaw, { allowZero: true });
    } catch (err) {
      return { ok: false, code: "DJ_INVALID_AMOUNT", message: err instanceof Error ? err.message : "Nominal penarikan tidak valid." };
    }
  }

  if (input.direction === "income" && !input.source) {
    return { ok: false, code: "DJ_INVALID_INPUT", message: "Pilih sumber pemasukan terlebih dahulu." };
  }
  if (input.direction === "expense") {
    if (!input.categoryId) {
      return { ok: false, code: "DJ_INVALID_INPUT", message: "Pilih kategori pengeluaran terlebih dahulu." };
    }
    if (!input.description?.trim()) {
      return { ok: false, code: "DJ_INVALID_INPUT", message: "Isi tujuan singkat pengeluaran." };
    }
  }

  const res = await rpcSaveTransaction(ctx.supabase, {
    requestId: input.requestId,
    direction: input.direction,
    amount,
    occurredOn: input.occurredOn,
    source: input.direction === "income" ? input.source : null,
    categoryId: input.direction === "expense" ? input.categoryId : null,
    description: input.description?.trim() || null,
    planId: input.planId || null,
    withdrawalAmount,
    savingsApproved: Boolean(input.savingsApproved),
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidateFinanceViews();
  return { ok: true };
}

export async function correctTransactionAction(input: {
  requestId: string;
  transactionId: string;
  direction: Direction;
  amountRaw: string;
  occurredOn: string;
  source?: IncomeSource | null;
  categoryId?: string | null;
  description?: string | null;
  withdrawalAmountRaw?: string | null;
  savingsApproved?: boolean;
  expectedVersion?: number | null;
}): Promise<ActionResponse> {
  const ctx = await getProfileBounds();
  if (!ctx.ok) return ctx.error;

  let amount: number;
  try {
    amount = parseRupiahInput(input.amountRaw);
  } catch (err) {
    return { ok: false, code: "DJ_INVALID_AMOUNT", message: err instanceof Error ? err.message : "Nominal tidak valid." };
  }

  if (!isValidIsoDate(input.occurredOn)) {
    return { ok: false, code: "DJ_INVALID_DATE", message: "Tanggal transaksi tidak valid." };
  }
  if (input.occurredOn > ctx.today || input.occurredOn < ctx.trackingStart) {
    return {
      ok: false,
      code: "DJ_INVALID_DATE",
      message: `Tanggal harus di antara ${ctx.trackingStart} sampai ${ctx.today}.`,
    };
  }

  let withdrawalAmount: number | null = null;
  if (input.withdrawalAmountRaw !== undefined && input.withdrawalAmountRaw !== null && input.withdrawalAmountRaw.trim() !== "") {
    try {
      withdrawalAmount = parseRupiahInput(input.withdrawalAmountRaw, { allowZero: true });
    } catch (err) {
      return { ok: false, code: "DJ_INVALID_AMOUNT", message: err instanceof Error ? err.message : "Nominal penarikan tidak valid." };
    }
  }

  const res = await rpcCorrectTransaction(ctx.supabase, {
    requestId: input.requestId,
    transactionId: input.transactionId,
    amount,
    occurredOn: input.occurredOn,
    source: input.direction === "income" ? input.source : null,
    categoryId: input.direction === "expense" ? input.categoryId : null,
    description: input.description?.trim() || null,
    withdrawalAmount: input.direction === "expense" ? withdrawalAmount : 0,
    savingsApproved: Boolean(input.savingsApproved),
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidateFinanceViews();
  return { ok: true };
}

export async function voidTransactionAction(input: {
  requestId: string;
  transactionId: string;
  expectedVersion?: number | null;
}): Promise<ActionResponse> {
  const ctx = await getProfileBounds();
  if (!ctx.ok) return ctx.error;

  const res = await rpcVoidTransaction(ctx.supabase, {
    requestId: input.requestId,
    transactionId: input.transactionId,
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidateFinanceViews();
  return { ok: true };
}
