import type { Metadata } from "next";
import { Suspense } from "react";
import {
  PlansClient,
  type ForecastInputItem,
  type PlanListItem,
  type ScheduleSummaryItem,
  type WishListItem,
} from "@/components/plans/PlansClient";
import type { CategoryOption } from "@/components/plans/SettlePlanModal";
import { requireOnboardedUser } from "@/lib/auth/session";
import type {
  Direction,
  IncomeSource,
  PlanGroupKind,
  PlanStatus,
  ScheduleKind,
  WishState,
} from "@/lib/finance/types";
import { rpcGetFinancialPosition } from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Rencana",
};

async function RencanaContent() {
  const { profile } = await requireOnboardedUser();
  const supabase = await createClient();

  const [posResult, plansRes, schedulesRes, wishesRes, categoriesRes, forecastRes] =
    await Promise.all([
      rpcGetFinancialPosition(supabase),
      supabase
        .from("plans")
        .select(
          "id, direction, name, source, category_id, group_kind, amount, target_on, due_on, status, schedule_id, sequence_no, wish_id, reserved_savings"
        )
        .order("target_on", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("schedules")
        .select(
          "id, name, kind, direction, total_amount, installment_count, interval_months, stopped_on"
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("wishes")
        .select("id, name, category_id, estimated_amount, state, note")
        .order("created_at", { ascending: false }),
      supabase
        .from("categories")
        .select("id, name, archived_at")
        .order("name", { ascending: true }),
      supabase
        .from("forecast_inputs")
        .select("range_start, range_end_exclusive, opening_active"),
    ]);

  if (!posResult.ok) {
    return (
      <div className="rounded-[32px] border border-[#931414] bg-[#FFFFFF] p-6 space-y-2">
        <h1 className="font-display text-2xl font-bold text-[#0B051D]">
          Halaman rencana belum bisa dimuat
        </h1>
        <p className="text-sm text-[#931414]">{posResult.error.message}</p>
      </div>
    );
  }

  const plans: PlanListItem[] = (plansRes.data ?? []).map((row) => ({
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
  }));

  const schedules: ScheduleSummaryItem[] = (schedulesRes.data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    kind: row.kind as ScheduleKind,
    direction: row.direction as Direction,
    totalAmount: row.total_amount === null ? null : Number(row.total_amount),
    installmentCount:
      row.installment_count === null ? null : Number(row.installment_count),
    intervalMonths: Number(row.interval_months),
    stoppedOn: (row.stopped_on as string | null) ?? null,
  }));

  const wishes: WishListItem[] = (wishesRes.data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    categoryId: row.category_id as string,
    estimatedAmount: Number(row.estimated_amount),
    state: row.state as WishState,
    note: (row.note as string | null) ?? null,
  }));

  const categories: CategoryOption[] = (categoriesRes.data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    archivedAt: (row.archived_at as string | null) ?? null,
  }));

  const forecastInputs: ForecastInputItem[] = (forecastRes.data ?? []).map(
    (row) => ({
      rangeStart: row.range_start as string,
      rangeEndExclusive: row.range_end_exclusive as string,
      openingActive: Number(row.opening_active),
    })
  );

  return (
    <PlansClient
      snapshot={posResult.data}
      plans={plans}
      schedules={schedules}
      wishes={wishes}
      categories={categories}
      forecastInputs={forecastInputs}
      trackingStart={profile.tracking_start}
    />
  );
}

export default function RencanaPage() {
  return (
    <Suspense
      fallback={
        <div className="py-6 text-sm text-[#615F6D]">Memuat rencana...</div>
      }
    >
      <RencanaContent />
    </Suspense>
  );
}
