"use server";

import { revalidatePath } from "next/cache";
import { parseRupiahInput } from "@/lib/finance/currency";
import { isValidIsoDate } from "@/lib/finance/dates";
import type { RolloverAction } from "@/lib/finance/types";
import { rpcClosePeriod } from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";
import type { ActionResponse } from "./transactions";

const VALID_ACTIONS = new Set<RolloverAction>([
  "carry",
  "cancel",
  "release",
  "reschedule",
]);

function revalidatePeriodViews() {
  revalidatePath("/beranda");
  revalidatePath("/periode/tutup");
  revalidatePath("/laporan");
  revalidatePath("/transaksi");
  revalidatePath("/rencana");
  revalidatePath("/tabungan");
  revalidatePath("/pengaturan");
}

export async function closePeriodAction(input: {
  requestId: string;
  expectedVersion: number;
  decisions: Array<{
    plan_id: string;
    action: RolloverAction;
    new_target_on?: string;
  }>;
  depositAmountRaw: string;
  salary?: {
    amountRaw: string;
    description?: string;
    planId?: string | null;
  } | null;
  nextSuggestedStart?: string | null;
  closeOn?: string | null;
}): Promise<ActionResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      code: "DJ_UNAUTHORIZED",
      message: "Sesi kamu sudah berakhir. Silakan masuk kembali.",
    };
  }

  if (!Number.isInteger(input.expectedVersion) || input.expectedVersion < 1) {
    return {
      ok: false,
      code: "DJ_VERSION_CONFLICT",
      message: "Versi data tidak valid. Muat ulang halaman lalu periksa kembali.",
    };
  }

  let depositAmount: number;
  try {
    depositAmount = parseRupiahInput(input.depositAmountRaw || "0", {
      allowZero: true,
    });
  } catch (err) {
    return {
      ok: false,
      code: "DJ_INVALID_AMOUNT",
      message:
        err instanceof Error
          ? err.message
          : "Nominal setoran tabungan tidak valid.",
    };
  }

  let salaryPayload: {
    amount: number;
    description?: string;
    plan_id?: string | null;
  } | null = null;

  if (input.salary) {
    let salaryAmount: number;
    try {
      salaryAmount = parseRupiahInput(input.salary.amountRaw);
    } catch (err) {
      return {
        ok: false,
        code: "DJ_INVALID_AMOUNT",
        message:
          err instanceof Error ? err.message : "Nominal gaji tidak valid.",
      };
    }
    salaryPayload = {
      amount: salaryAmount,
      description: input.salary.description?.trim() || "Gaji",
      plan_id: input.salary.planId || null,
    };
  }

  const sanitizedDecisions: Array<{
    plan_id: string;
    action: RolloverAction;
    new_target_on?: string;
  }> = [];

  for (const decision of input.decisions) {
    if (salaryPayload?.plan_id && decision.plan_id === salaryPayload.plan_id) {
      continue;
    }
    if (!VALID_ACTIONS.has(decision.action)) {
      return {
        ok: false,
        code: "DJ_INVALID_INPUT",
        message: "Pilihan review rencana tidak valid.",
      };
    }
    if (decision.action === "reschedule") {
      if (!decision.new_target_on || !isValidIsoDate(decision.new_target_on)) {
        return {
          ok: false,
          code: "DJ_INVALID_DATE",
          message: "Isi tanggal baru yang valid untuk jadwal ulang estimasi.",
        };
      }
      sanitizedDecisions.push({
        plan_id: decision.plan_id,
        action: decision.action,
        new_target_on: decision.new_target_on,
      });
    } else {
      sanitizedDecisions.push({
        plan_id: decision.plan_id,
        action: decision.action,
      });
    }
  }

  if (input.nextSuggestedStart && !isValidIsoDate(input.nextSuggestedStart)) {
    return {
      ok: false,
      code: "DJ_INVALID_DATE",
      message: "Tanggal jadwal periode berikutnya tidak valid.",
    };
  }

  if (input.closeOn && !isValidIsoDate(input.closeOn)) {
    return {
      ok: false,
      code: "DJ_INVALID_DATE",
      message: "Tanggal penutupan periode tidak valid.",
    };
  }

  const res = await rpcClosePeriod(supabase, {
    requestId: input.requestId,
    expectedVersion: input.expectedVersion,
    decisions: sanitizedDecisions,
    depositAmount,
    salary: salaryPayload,
    nextSuggestedStart: input.nextSuggestedStart || null,
    closeOn: input.closeOn || null,
  });

  if (!res.ok) {
    return {
      ok: false,
      code: res.error.code,
      message: res.error.message,
      detail: res.error.detail,
    };
  }

  revalidatePeriodViews();
  return {
    ok: true,
    detail: res.data.result_ids as unknown as Record<string, unknown>,
  };
}
