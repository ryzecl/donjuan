import type { Metadata } from "next";
import { Suspense } from "react";
import { QueryFailure } from "@/components/app/QueryFailure";
import {
  ClosePeriodClient,
  type ClosingPlanItem,
  type ActiveScopePlan,
  type OpenSalaryPlanOption,
  type TodayTxSummary,
} from "@/components/periods/ClosePeriodClient";
import { requireOnboardedUser } from "@/lib/auth/session";
import { addDays } from "@/lib/finance/dates";
import type { Direction, PlanGroupKind } from "@/lib/finance/types";
import {
  rpcGetFinancialPosition,
  rpcGetPeriodReport,
} from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";
import { fetchAllPages } from "@/lib/supabase/pagination";

export const metadata: Metadata = {
  title: "Tutup Periode",
};

async function TutupPeriodeContent() {
  await requireOnboardedUser();

  const supabase = await createClient();
  const posResult = await rpcGetFinancialPosition(supabase);

  if (!posResult.ok) {
    return <QueryFailure title="Tutup periode belum bisa dimuat" />;
  }

  const todaySnap = posResult.data;
  const today = todaySnap.as_of;
  const startedOn = todaySnap.active_period.started_on;
  const canCloseToday = today > startedOn;
  const yesterday = addDays(today, -1);

  if (!canCloseToday) {
    return (
      <ClosePeriodClient
        canCloseToday={false}
        todaySnap={todaySnap}
        yesterdaySnap={null}
        closingReport={null}
        closingPlans={[]}
        activeScopePlans={[]}
        openSalaryPlans={[]}
        todaySummary={{
          incomeTotal: 0,
          incomeCount: 0,
          expenseTotal: 0,
          expenseCount: 0,
          hasSalaryToday: false,
          salaryTodayTotal: 0,
        }}
      />
    );
  }

  const [
    yesterdayPosRes,
    closingReportRes,
    closingPlansRes,
    salaryPlansRes,
    todayTxRes,
    activeScopePlansRes,
  ] = await Promise.all([
    rpcGetFinancialPosition(supabase, yesterday),
    rpcGetPeriodReport(supabase, startedOn, today),
    fetchAllPages((from, to) =>
      supabase
        .from("plans")
        .select(
          "id, direction, name, group_kind, amount, target_on, due_on, reserved_savings",
          { count: "exact" }
        )
        .eq("status", "open")
        .lt("target_on", today)
        .order("target_on", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      supabase
        .from("plans")
        .select("id, name, amount, target_on", { count: "exact" })
        .eq("status", "open")
        .eq("direction", "income")
        .eq("source", "gaji")
        .order("target_on", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      supabase
        .from("transactions")
        .select("direction, amount, source", { count: "exact" })
        .eq("occurred_on", today)
        .is("voided_at", null)
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      supabase
        .from("plans")
        .select("id, amount, target_on, reserved_savings", { count: "exact" })
        .eq("status", "open")
        .eq("direction", "expense")
        .gte("target_on", today)
        .order("target_on", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
    ),
  ]);

  if (
    !yesterdayPosRes.ok ||
    !closingReportRes.ok ||
    closingPlansRes.error ||
    salaryPlansRes.error ||
    todayTxRes.error ||
    activeScopePlansRes.error
  ) {
    return <QueryFailure title="Ringkasan penutupan belum bisa dimuat" />;
  }

  const closingPlans: ClosingPlanItem[] = closingPlansRes.data.map(
    (row) => ({
      id: row.id as string,
      direction: row.direction as Direction,
      name: row.name as string,
      groupKind: (row.group_kind as PlanGroupKind | null) ?? null,
      amount: Number(row.amount),
      targetOn: row.target_on as string,
      dueOn: (row.due_on as string | null) ?? null,
      reservedSavings: Number(row.reserved_savings),
    })
  );

  const openSalaryPlans: OpenSalaryPlanOption[] = salaryPlansRes.data.map(
    (row) => ({
      id: row.id as string,
      name: row.name as string,
      amount: Number(row.amount),
      targetOn: row.target_on as string,
    })
  );

  const activeScopePlans: ActiveScopePlan[] = activeScopePlansRes.data.map((row) => ({
    amount: Number(row.amount),
    targetOn: row.target_on as string,
    reservedSavings: Number(row.reserved_savings),
  }));

  const todaySummary: TodayTxSummary = {
    incomeTotal: 0,
    incomeCount: 0,
    expenseTotal: 0,
    expenseCount: 0,
    hasSalaryToday: false,
    salaryTodayTotal: 0,
  };

  for (const row of todayTxRes.data ?? []) {
    const amt = Number(row.amount);
    if (row.direction === "income") {
      todaySummary.incomeTotal += amt;
      todaySummary.incomeCount += 1;
      if (row.source === "gaji") {
        todaySummary.hasSalaryToday = true;
        todaySummary.salaryTodayTotal += amt;
      }
    } else {
      todaySummary.expenseTotal += amt;
      todaySummary.expenseCount += 1;
    }
  }

  return (
    <ClosePeriodClient
      canCloseToday={true}
      todaySnap={todaySnap}
      yesterdaySnap={yesterdayPosRes.data}
      closingReport={closingReportRes.data}
      closingPlans={closingPlans}
      activeScopePlans={activeScopePlans}
      openSalaryPlans={openSalaryPlans}
      todaySummary={todaySummary}
    />
  );
}

export default function TutupPeriodePage() {
  return (
    <Suspense
      fallback={
        <div className="py-6 text-sm text-[#615F6D]">
          Memuat ringkasan tutup periode...
        </div>
      }
    >
      <TutupPeriodeContent />
    </Suspense>
  );
}
