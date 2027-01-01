import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TransactionsClient } from "@/components/transactions/TransactionsClient";
import type { TransactionListItem } from "@/components/transactions/TransactionDetailModal";
import type {
  TxCategoryOption,
  TxOpenPlanOption,
} from "@/components/transactions/TransactionFormModal";
import { requireOnboardedUser } from "@/lib/auth/session";
import type { Direction, IncomeSource } from "@/lib/finance/types";
import { rpcGetFinancialPosition } from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Transaksi",
};

function readParam(
  params: Record<string, string | string[] | undefined>,
  key: string
): string {
  const val = params[key];
  if (Array.isArray(val)) return val[0] ?? "";
  return val ?? "";
}

async function TransaksiContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { profile } = await requireOnboardedUser();
  const params = await searchParams;
  const q = readParam(params, "q").trim();
  const direction = readParam(params, "direction");
  const category = readParam(params, "category");
  const source = readParam(params, "source");
  const from = readParam(params, "from");
  const to = readParam(params, "to");

  const supabase = await createClient();

  let txQuery = supabase
    .from("transactions")
    .select(
      "id, direction, amount, occurred_on, source, category_id, description, plan_id",
      { count: "exact" }
    )
    .is("voided_at", null)
    .order("occurred_on", { ascending: false })
    .order("id", { ascending: false })
    .limit(100);

  if (direction === "income" || direction === "expense") {
    txQuery = txQuery.eq("direction", direction);
  }
  if (category) {
    txQuery = txQuery.eq("category_id", category);
  }
  if (source) {
    txQuery = txQuery.eq("source", source);
  }
  if (from) {
    txQuery = txQuery.gte("occurred_on", from);
  }
  if (to) {
    txQuery = txQuery.lte("occurred_on", to);
  }
  if (q) {
    txQuery = txQuery.ilike("description", `%${q}%`);
  }

  const [posResult, txResult, catResult, planResult] = await Promise.all([
    rpcGetFinancialPosition(supabase),
    txQuery,
    supabase
      .from("categories")
      .select("id, name, archived_at")
      .order("name", { ascending: true }),
    supabase
      .from("plans")
      .select(
        "id, direction, name, amount, source, category_id, reserved_savings, group_kind"
      )
      .eq("status", "open")
      .order("target_on", { ascending: true })
      .limit(100),
  ]);

  if (!posResult.ok) {
    return (
      <div className="rounded-[32px] border border-[#931414] bg-[#FFFFFF] p-6 space-y-3">
        <h1 className="font-display text-2xl font-bold text-[#0B051D]">
          Transaksi belum bisa dimuat
        </h1>
        <p className="text-sm text-[#931414]">{posResult.error.message}</p>
        <Link
          href="/transaksi"
          className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF]"
        >
          Coba muat ulang
        </Link>
      </div>
    );
  }

  const txRows = txResult.data ?? [];
  const txIds = txRows.map((row) => row.id as string);
  const withdrawalByTx = new Map<string, number>();

  if (txIds.length > 0) {
    const { data: savingsRows } = await supabase
      .from("savings_entries")
      .select("transaction_id, amount")
      .eq("reason", "purchase")
      .is("voided_at", null)
      .in("transaction_id", txIds);

    for (const s of savingsRows ?? []) {
      if (s.transaction_id) {
        withdrawalByTx.set(s.transaction_id as string, Number(s.amount));
      }
    }
  }

  const items: TransactionListItem[] = txRows.map((row) => ({
    id: row.id as string,
    direction: row.direction as Direction,
    amount: Number(row.amount),
    occurredOn: row.occurred_on as string,
    source: (row.source as IncomeSource | null) ?? null,
    categoryId: (row.category_id as string | null) ?? null,
    description: (row.description as string | null) ?? null,
    planId: (row.plan_id as string | null) ?? null,
    withdrawalAmount: withdrawalByTx.get(row.id as string) ?? 0,
  }));

  const categories: TxCategoryOption[] = (catResult.data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    archivedAt: (row.archived_at as string | null) ?? null,
  }));

  const openPlans: TxOpenPlanOption[] = (planResult.data ?? []).map((row) => ({
    id: row.id as string,
    direction: row.direction as Direction,
    name: row.name as string,
    amount: Number(row.amount),
    source: (row.source as IncomeSource | null) ?? null,
    categoryId: (row.category_id as string | null) ?? null,
    reservedSavings: Number(row.reserved_savings),
    groupKind: (row.group_kind as string | null) ?? null,
  }));

  return (
    <TransactionsClient
      snapshot={posResult.data}
      trackingStart={profile.tracking_start}
      items={items}
      totalCount={txResult.count ?? items.length}
      categories={categories}
      openPlans={openPlans}
      initialFilters={{ q, direction, category, source, from, to }}
    />
  );
}

export default function TransaksiPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="py-6 text-sm text-[#615F6D]">Memuat transaksi...</div>
      }
    >
      <TransaksiContent searchParams={searchParams} />
    </Suspense>
  );
}
