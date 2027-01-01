"use server";

import { revalidatePath } from "next/cache";
import type { PeriodMode } from "@/lib/finance/types";
import {
  rpcArchiveCategory,
  rpcSaveCategory,
  rpcUpdateSettings,
} from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";

export interface SettingsActionResponse {
  ok: boolean;
  code?: string;
  message?: string;
}

export async function updateSettingsAction(input: {
  requestId: string;
  displayName: string;
  timezone: string;
  periodMode: PeriodMode;
  anchorDay: number | null;
  expectedVersion?: number | null;
}): Promise<SettingsActionResponse> {
  const displayName = input.displayName.trim();
  if (displayName.length < 1 || displayName.length > 80) {
    return { ok: false, code: "DJ_INVALID_INPUT", message: "Nama panggilan harus 1 sampai 80 karakter." };
  }
  if (input.periodMode === "payday" && (!input.anchorDay || input.anchorDay < 1 || input.anchorDay > 31)) {
    return { ok: false, code: "DJ_INVALID_INPUT", message: "Tanggal gajian harus antara 1 sampai 31." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, code: "DJ_UNAUTHORIZED", message: "Sesi kamu sudah berakhir. Silakan masuk kembali." };
  }

  const res = await rpcUpdateSettings(supabase, {
    requestId: input.requestId,
    displayName,
    timezone: input.timezone,
    periodMode: input.periodMode,
    anchorDay: input.periodMode === "payday" ? input.anchorDay : null,
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message };
  }

  revalidatePath("/beranda");
  revalidatePath("/pengaturan");
  revalidatePath("/rencana");
  return { ok: true };
}

export async function saveCategoryAction(input: {
  requestId: string;
  name: string;
  categoryId?: string | null;
}): Promise<SettingsActionResponse> {
  const name = input.name.trim();
  if (name.length < 1 || name.length > 60) {
    return { ok: false, code: "DJ_INVALID_INPUT", message: "Nama kategori harus 1 sampai 60 karakter." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, code: "DJ_UNAUTHORIZED", message: "Sesi kamu sudah berakhir. Silakan masuk kembali." };
  }

  const res = await rpcSaveCategory(supabase, {
    requestId: input.requestId,
    name,
    categoryId: input.categoryId ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message };
  }

  revalidatePath("/pengaturan");
  revalidatePath("/transaksi");
  revalidatePath("/rencana");
  revalidatePath("/laporan");
  return { ok: true };
}

export async function archiveCategoryAction(input: {
  requestId: string;
  categoryId: string;
  archived: boolean;
}): Promise<SettingsActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, code: "DJ_UNAUTHORIZED", message: "Sesi kamu sudah berakhir. Silakan masuk kembali." };
  }

  const res = await rpcArchiveCategory(supabase, {
    requestId: input.requestId,
    categoryId: input.categoryId,
    archived: input.archived,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message };
  }

  revalidatePath("/pengaturan");
  revalidatePath("/transaksi");
  revalidatePath("/rencana");
  revalidatePath("/laporan");
  return { ok: true };
}
