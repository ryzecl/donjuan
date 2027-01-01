"use server";

import { revalidatePath } from "next/cache";
import { parseRupiahInput } from "@/lib/finance/currency";
import { getLocalToday, isValidIsoDate } from "@/lib/finance/dates";
import type { SavingsKind } from "@/lib/finance/types";
import { rpcMoveSavings } from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";

export interface SavingsActionResponse {
  ok: boolean;
  code?: string;
  message?: string;
}

export async function moveSavingsAction(input: {
  requestId: string;
  kind: SavingsKind;
  amountRaw: string;
  occurredOn: string;
  note?: string;
  expectedVersion?: number | null;
}): Promise<SavingsActionResponse> {
  let amount: number;
  try {
    amount = parseRupiahInput(input.amountRaw);
  } catch (err) {
    return {
      ok: false,
      code: "DJ_INVALID_AMOUNT",
      message: err instanceof Error ? err.message : "Nominal tidak valid.",
    };
  }

  if (!isValidIsoDate(input.occurredOn)) {
    return { ok: false, code: "DJ_INVALID_DATE", message: "Tanggal tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, code: "DJ_UNAUTHORIZED", message: "Sesi kamu sudah berakhir. Silakan masuk kembali." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("tracking_start, timezone")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!profile) {
    return { ok: false, code: "DJ_ONBOARDING_REQUIRED", message: "Selesaikan setup awal terlebih dahulu." };
  }

  const today = getLocalToday(profile.timezone as string);
  if (input.occurredOn < (profile.tracking_start as string) || input.occurredOn > today) {
    return {
      ok: false,
      code: "DJ_INVALID_DATE",
      message: `Tanggal harus di antara ${profile.tracking_start} sampai ${today}.`,
    };
  }

  const res = await rpcMoveSavings(supabase, {
    requestId: input.requestId,
    kind: input.kind,
    amount,
    occurredOn: input.occurredOn,
    note: input.note?.trim() || null,
    expectedVersion: input.expectedVersion ?? null,
  });

  if (!res.ok) {
    return { ok: false, code: res.error.code, message: res.error.message };
  }

  revalidatePath("/beranda");
  revalidatePath("/tabungan");
  revalidatePath("/laporan");
  revalidatePath("/rencana");
  return { ok: true };
}
