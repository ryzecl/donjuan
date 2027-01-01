import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  PlanDetailClient,
  type SettledTransactionInfo,
} from "@/components/plans/PlanDetailClient";
import type { PlanListItem, ScheduleSummaryItem } from "@/components/plans/PlansClient";
import type { CategoryOption } from "@/components/plans/SettlePlanModal";
import { requireOnboardedUser } from "@/lib/auth/session";
import type {
  Direction,
  IncomeSource,
  PlanGroupKind,
  PlanStatus,
  ScheduleKind,
} from "@/lib/finance/types";
import { rpcGetFinancialPosition } from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Detail Rencana",
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapPlanRow(row: Record<string, unknown>): PlanListItem {
  return {
    id: row.id as string,
    direction: row.direction as Direction,
    name: row.name as string,
    source: (row.source as IncomeSource | null) ?? null,
    categoryId: (row.category_id as string | null) ?? null,
    groupKind: (row.group_kind as PlanGroupKind | null) ?? null,
    amount: Number(row.amount),
    targetOn: row.target_on as string,
    dueOn: (row.due_on as string | null) ?? null,
    status: row.status as PlanStatus,
    scheduleId: (row.schedule_id as string | null) ?? null,
    sequenceNo: (row.sequence_no as number | null) ?? null,
    wishId: (row.wish_id as string | null) ?? null,
    reservedSavings: Number(row.reserved_savings),
  };
}

async function PlanDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const { profile } = await requireOnboardedUser();
  const supabase = await createClient();

  const [posResult, planRes, categoriesRes, txRes] = await Promise.all([
    rpcGetFinancialPosition(supabase),
    supabase
      .from("plans")
      .select(
        "id, direction, name, source, category_id, group_kind, amount, target_on, due_on, status, schedule_id, sequence_no, wish_id, reserved_savings"
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("categories")
      .select("id, name, archived_at")
      .order("name", { ascending: true }),
    supabase
      .from("transactions")
      .select("id, amount, occurred_on, description")
      .eq("plan_id", id)
      .is("voided_at", null)
      .maybeSingle(),
  ]);

  if (!posResult.ok) {
    return (
      <div className="rounded-[32px] border border-[#931414] bg-[#FFFFFF] p-6 space-y-3">
        <h1 className="font-display text-2xl font-bold text-[#0B051D]">
          Detail rencana belum bisa dimuat
        </h1>
        <p className="text-sm text-[#931414]">{posResult.error.message}</p>
        <Link
          href="/rencana"
          className="min-h-11 px-5 inline-flex items-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF]"
        >
          Kembali ke rencana
        </Link>
      </div>
    );
  }

  if (!planRes.data) {
    notFound();
  }

  const plan = mapPlanRow(planRes.data as Record<string, unknown>);
  let schedule:
    | (ScheduleSummaryItem & { defaultAmount: number; untilOn: string | null })
    | null = null;
  let scheduleOccurrences: PlanListItem[] = [];

  if (plan.scheduleId) {
    const [schedRes, occRes] = await Promise.all([
      supabase
        .from("schedules")
        .select(
          "id, name, kind, direction, total_amount, installment_count, interval_months, stopped_on, default_amount, until_on"
        )
        .eq("id", plan.scheduleId)
        .maybeSingle(),
      supabase
        .from("plans")
        .select(
          "id, direction, name, source, category_id, group_kind, amount, target_on, due_on, status, schedule_id, sequence_no, wish_id, reserved_savings"
        )
        .eq("schedule_id", plan.scheduleId)
        .order("sequence_no", { ascending: true })
        .order("target_on", { ascending: true }),
    ]);

    if (schedRes.data) {
      const s = schedRes.data;
      schedule = {
        id: s.id as string,
        name: s.name as string,
        kind: s.kind as ScheduleKind,
        direction: s.direction as Direction,
        totalAmount: s.total_amount === null ? null : Number(s.total_amount),
        installmentCount:
          s.installment_count === null ? null : Number(s.installment_count),
        intervalMonths: Number(s.interval_months),
        stoppedOn: (s.stopped_on as string | null) ?? null,
        defaultAmount: Number(s.default_amount),
        untilOn: (s.until_on as string | null) ?? null,
      };
    }

    scheduleOccurrences = (occRes.data ?? []).map((row) =>
      mapPlanRow(row as Record<string, unknown>)
    );
  }

  const categories: CategoryOption[] = (categoriesRes.data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    archivedAt: (row.archived_at as string | null) ?? null,
  }));

  const settledTransaction: SettledTransactionInfo | null = txRes.data
    ? {
        id: txRes.data.id as string,
        amount: Number(txRes.data.amount),
        occurredOn: txRes.data.occurred_on as string,
        description: (txRes.data.description as string | null) ?? null,
      }
    : null;

  return (
    <PlanDetailClient
      plan={plan}
      snapshot={posResult.data}
      categories={categories}
      trackingStart={profile.tracking_start}
      settledTransaction={settledTransaction}
      schedule={schedule}
      scheduleOccurrences={scheduleOccurrences}
    />
  );
}

export default function PlanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="py-6 text-sm text-[#615F6D]">Memuat detail rencana...</div>
      }
    >
      <PlanDetailContent params={params} />
    </Suspense>
  );
}
