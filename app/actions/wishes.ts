"use server";

import { revalidatePath } from "next/cache";
import { parseRupiahInput } from "@/lib/finance/currency";
import { isValidIsoDate } from "@/lib/finance/dates";
import {
  rpcAllocateWish,
  rpcArchiveWish,
  rpcReleaseWish,
  rpcSaveWish,
} from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";
import type { ActionResponse } from "./transactions";

function revalidateWishViews() {
  revalidatePath("/beranda");
  revalidatePath("/rencana");
  revalidatePath("/tabungan");
  revalidatePath("/transaksi");
}

async function getAuthenticatedClient() {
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
  return { ok: true as const, supabase };
}

export async function saveWishAction(input: {
  requestId: string;
  name: string;
  categoryId: string;
  estimatedAmountRaw: string;
  note?: string | null;
  wishId?: string | null;
  expectedVersion?: number | null;
}): Promise<ActionResponse> {
  const ctx = await getAuthenticatedClient();
  if (!ctx.ok) return ctx.error;

  const name = input.name.trim();
  if (!name) {
    return { ok: false, code: "DJ_INVALID_INPUT", message: "Isi nama keinginan terlebih dahulu." };
  }
  if (!input.categoryId) {
    return { ok: false, code: "DJ_INVALID_INPUT", message: "Pilih kategori untuk wish ini." };
  }

  let estimatedAmount: number;
  try {
    estimatedAmount = parseRupiahInput(input.estimatedAmountRaw);
  } catch (err) {
    return {
      ok: false,
      code: "DJ_INVALID_AMOUNT",
      message: err instanceof Error ? err.message : "Estimasi harga tidak valid.",
    };
  }

  const res = await rpcSaveWish(ctx.supabase, {
    requestId: input.requestId,
    name,
    categoryId: input.categoryId,
    estimatedAmount,
    note: input.note?.trim() || null,
    wishId: input.wishId ?? null,
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidateWishViews();
  return { ok: true, detail: { wish_id: res.data.result_ids.wish_id } };
}

export async function archiveWishAction(input: {
  requestId: string;
  wishId: string;
  archived?: boolean;
  expectedVersion?: number | null;
}): Promise<ActionResponse> {
  const ctx = await getAuthenticatedClient();
  if (!ctx.ok) return ctx.error;

  const res = await rpcArchiveWish(ctx.supabase, {
    requestId: input.requestId,
    wishId: input.wishId,
    archived: input.archived ?? true,
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidateWishViews();
  return { ok: true };
}

export async function allocateWishAction(input: {
  requestId: string;
  wishId: string;
  targetOn: string;
  reservedSavingsRaw?: string;
  savingsApproved?: boolean;
  expectedVersion?: number | null;
}): Promise<ActionResponse> {
  const ctx = await getAuthenticatedClient();
  if (!ctx.ok) return ctx.error;

  if (!isValidIsoDate(input.targetOn)) {
    return { ok: false, code: "DJ_INVALID_DATE", message: "Tanggal target wish tidak valid." };
  }

  let reservedSavings = 0;
  if (input.reservedSavingsRaw && input.reservedSavingsRaw.trim() !== "") {
    try {
      reservedSavings = parseRupiahInput(input.reservedSavingsRaw, { allowZero: true });
    } catch (err) {
      return {
        ok: false,
        code: "DJ_INVALID_AMOUNT",
        message: err instanceof Error ? err.message : "Nominal cadangan tabungan tidak valid.",
      };
    }
  }

  const res = await rpcAllocateWish(ctx.supabase, {
    requestId: input.requestId,
    wishId: input.wishId,
    targetOn: input.targetOn,
    reservedSavings,
    savingsApproved: Boolean(input.savingsApproved),
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidateWishViews();
  return { ok: true, detail: { plan_id: res.data.result_ids.plan_id } };
}

export async function releaseWishAction(input: {
  requestId: string;
  wishId: string;
  expectedVersion?: number | null;
}): Promise<ActionResponse> {
  const ctx = await getAuthenticatedClient();
  if (!ctx.ok) return ctx.error;

  const res = await rpcReleaseWish(ctx.supabase, {
    requestId: input.requestId,
    wishId: input.wishId,
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message, detail: res.error.detail };
  }

  revalidateWishViews();
  return { ok: true };
}