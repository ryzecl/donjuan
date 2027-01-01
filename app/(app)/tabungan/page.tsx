import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  SavingsClient,
  type ReservedWishItem,
  type SavingsHistoryItem,
} from "@/components/savings/SavingsClient";
import { requireOnboardedUser } from "@/lib/auth/session";
import type { SavingsKind, SavingsReason } from "@/lib/finance/types";
import { rpcGetFinancialPosition } from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Tabungan",
};

async function TabunganContent() {
  const { profile } = await requireOnboardedUser();
  const supabase = await createClient();

  const [posResult, historyResult, reservedResult] = await Promise.all([
    rpcGetFinancialPosition(supabase),
    supabase
      .from("savings_entries")
      .select("id, kind, amount, occurred_on, reason, note")
      .is("voided_at", null)
      .order("occurred_on", { ascending: false })
      .order("id", { ascending: false })
      .limit(100),
    supabase
      .from("plans")
      .select("id, name, reserved_savings")
      .eq("status", "open")
      .gt("reserved_savings", 0)
      .order("target_on", { ascending: true }),
  ]);

  if (!posResult.ok) {
    return (
      <div className="rounded-[32px] border border-[#931414] bg-[#FFFFFF] p-6 space-y-3">
        <h1 className="font-display text-2xl font-bold text-[#0B051D]">
          Tabungan belum bisa dimuat
        </h1>
        <p className="text-sm text-[#931414]">{posResult.error.message}</p>
        <Link
          href="/tabungan"
          className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF]"
        >
          Coba muat ulang
        </Link>
      </div>
    );
  }

  const history: SavingsHistoryItem[] = (historyResult.data ?? []).map(
    (row) => ({
      id: row.id as string,
      kind: row.kind as SavingsKind,
      amount: Number(row.amount),
      occurredOn: row.occurred_on as string,
      reason: row.reason as SavingsReason,
      note: (row.note as string | null) ?? null,
    })
  );

  const reservedWishes: ReservedWishItem[] = (reservedResult.data ?? []).map(
    (row) => ({
      planId: row.id as string,
      name: row.name as string,
      reservedSavings: Number(row.reserved_savings),
    })
  );

  return (
    <SavingsClient
      snapshot={posResult.data}
      trackingStart={profile.tracking_start}
      history={history}
      reservedWishes={reservedWishes}
    />
  );
}

export default function TabunganPage() {
  return (
    <Suspense
      fallback={
        <div className="py-6 text-sm text-[#615F6D]">Memuat tabungan...</div>
      }
    >
      <TabunganContent />
    </Suspense>
  );
}
