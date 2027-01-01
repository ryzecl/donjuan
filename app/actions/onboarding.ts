"use server";

import { revalidatePath } from "next/cache";
import { parseRupiahInput } from "@/lib/finance/currency";
import type { PeriodMode } from "@/lib/finance/types";
import { rpcCompleteOnboarding } from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";

export interface OnboardingInput {
  requestId: string;
  displayName: string;
  openingBalanceRaw: string;
  openingSavingsRaw: string;
  periodMode: PeriodMode;
  anchorDay: number | null;
  timezone: string;
}

export interface OnboardingActionResult {
  ok: boolean;
  message?: string;
}

export async function completeOnboardingAction(
  input: OnboardingInput
): Promise<OnboardingActionResult> {
  const displayName = input.displayName.trim();
  if (displayName.length < 1 || displayName.length > 80) {
    return { ok: false, message: "Masukkan nama panggilan kamu (1 sampai 80 karakter)." };
  }

  let openingBalance: number;
  let openingSavings: number;
  try {
    openingBalance = parseRupiahInput(input.openingBalanceRaw || "0", {
      allowZero: true,
    });
    openingSavings = parseRupiahInput(input.openingSavingsRaw || "0", {
      allowZero: true,
    });
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Nominal awal tidak valid.",
    };
  }

  if (openingSavings > openingBalance) {
    return {
      ok: false,
      message: "Uang dingin awal tidak boleh melebihi saldo saat ini.",
    };
  }

  if (input.periodMode === "payday") {
    if (!input.anchorDay || input.anchorDay < 1 || input.anchorDay > 31) {
      return { ok: false, message: "Pilih tanggal gajian antara 1 sampai 31." };
    }
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Sesi kamu sudah berakhir. Silakan masuk kembali." };
  }

  const result = await rpcCompleteOnboarding(supabase, {
    requestId: input.requestId,
    displayName,
    openingBalance,
    openingSavings,
    periodMode: input.periodMode,
    anchorDay: input.periodMode === "payday" ? input.anchorDay : null,
    timezone: input.timezone || "Asia/Jakarta",
  });

  if (!result.ok) {
    return { ok: false, message: result.error.message };
  }

  revalidatePath("/beranda");
  revalidatePath("/mulai");
  return { ok: true };
}
