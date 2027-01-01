import type { Metadata } from "next";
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
import { DEFAULT_PAGE_SIZE, pageOffset } from "@/lib/supabase/pagination";
import { QueryFailure } from "@/components/app/QueryFailure";

export const metadata: Metadata = {
  title: "Tabungan",
};

async function TabunganContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { profile } = await requireOnboardedUser();
  const params = await searchParams;
  const rawPage = Array.isArray(params.page) ? params.page[0] : params.page;
  const parsedPage = Number(rawPage);
  const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const supabase = await createClient();

  const [posResult, historyResult, reservedResult] = await Promise.all([
    rpcGetFinancialPosition(supabase),
    supabase
      .from("savings_entries")
      .select("id, kind, amount, occurred_on, reason, note", { count: "exact" })
      .is("voided_at", null)
      .order("occurred_on", { ascending: false })
      .order("id", { ascending: false })
      .range(pageOffset(page), pageOffset(page) + DEFAULT_PAGE_SIZE - 1),
    supabase
      .from("plans")
      .select("id, name, reserved_savings")
      .eq("status", "open")
      .gt("reserved_savings", 0)
      .order("target_on", { ascending: true }),
  ]);

  if (!posResult.ok) {
    return <QueryFailure title="Tabungan belum bisa dimuat" />;
  }

  if (historyResult.error || reservedResult.error) {
    return <QueryFailure title="Data tabungan belum lengkap" />;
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
      totalCount={historyResult.count ?? history.length}
      page={page}
      pageSize={DEFAULT_PAGE_SIZE}
      reservedWishes={reservedWishes}
    />
  );
}

export default function TabunganPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense
      fallback={
        <div className="py-6 text-sm text-[#615F6D]">Memuat tabungan...</div>
      }
    >
      <TabunganContent searchParams={searchParams} />
    </Suspense>
  );
}
