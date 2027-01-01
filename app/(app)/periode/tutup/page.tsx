import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ClosePeriodClient,
  type ClosingPlanItem,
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

export const metadata: Metadata = {
  title: "Tutup Periode",
};

async function TutupPeriodeContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireOnboardedUser();
  const params = await searchParams;

  const salaryAmountDraft = Array.isArray(params.salary_amount)
    ? params.salary_amount[0] ?? ""
    : params.salary_amount ?? "";
  const salaryDescDraft = Array.isArray(params.salary_desc)
    ? params.salary_desc[0] ?? ""
    : params.salary_desc ?? "";
  const salaryPlanDraft = Array.isArray(params.salary_plan)
    ? params.salary_plan[0] ?? ""
    : params.salary_plan ?? "";

  const supabase = await createClient();
  const posResult = await rpcGetFinancialPosition(supabase);

  if (!posResult.ok) {
    return (
      <div className="rounded-[32px] border border-[#931414] bg-[#FFFFFF] p-6 space-y-3">
        <h1 className="font-display text-2xl font-bold text-[#0B051D]">
          Halaman tutup periode belum bisa dimuat
        </h1>
        <p className="text-sm text-[#931414]">{posResult.error.message}</p>
        <Link
          href="/beranda"
          className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF]"
        >
          Kembali ke beranda
        </Link>
      </div>
    );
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
        openSalaryPlans={[]}
        todaySummary={{
          incomeTotal: 0,
          incomeCount: 0,
          expenseTotal: 0,
          expenseCount: 0,
          hasSalaryToday: false,
          salaryTodayTotal: 0,
        }}
        salaryDraft={{ amountRaw: "", description: "", planId: "" }}
      />
    );
  }

  const [
    yesterdayPosRes,
    closingReportRes,
    closingPlansRes,
    salaryPlansRes,
    todayTxRes,
  ] = await Promise.all([
    rpcGetFinancialPosition(supabase, yesterday),
    rpcGetPeriodReport(supabase, startedOn, today),
    supabase
      .from("plans")
      .select(
        "id, direction, name, group_kind, amount, target_on, due_on, reserved_savings"
      )
      .eq("status", "open")
      .lt("target_on", today)
      .order("target_on", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("plans")
      .select("id, name, amount, target_on")
      .eq("status", "open")
      .eq("direction", "income")
      .eq("source", "gaji")
      .order("target_on", { ascending: true }),
    supabase
      .from("transactions")
      .select("direction, amount, source")
      .eq("occurred_on", today)
      .is("voided_at", null),
  ]);

  if (!yesterdayPosRes.ok || !closingReportRes.ok) {
    return (
      <div className="rounded-[32px] border border-[#931414] bg-[#FFFFFF] p-6 space-y-3">
        <h1 className="font-display text-2xl font-bold text-[#0B051D]">
          Ringkasan penutupan belum bisa dimuat
        </h1>
        <p className="text-sm text-[#931414]">
          {!yesterdayPosRes.ok
            ? yesterdayPosRes.error.message
            : !closingReportRes.ok
              ? closingReportRes.error.message
              : "Terjadi kendala saat membaca data periode."}
        </p>
        <Link
          href="/periode/tutup"
          className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF]"
        >
          Coba muat ulang
        </Link>
      </div>
    );
  }

  const closingPlans: ClosingPlanItem[] = (closingPlansRes.data ?? []).map(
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

  const openSalaryPlans: OpenSalaryPlanOption[] = (salaryPlansRes.data ?? []).map(
    (row) => ({
      id: row.id as string,
      name: row.name as string,
      amount: Number(row.amount),
      targetOn: row.target_on as string,
    })
  );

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
      openSalaryPlans={openSalaryPlans}
      todaySummary={todaySummary}
      salaryDraft={{
        amountRaw: salaryAmountDraft,
        description: salaryDescDraft,
        planId: salaryPlanDraft,
      }}
    />
  );
}

export default function TutupPeriodePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="py-6 text-sm text-[#615F6D]">
          Memuat ringkasan tutup periode...
        </div>
      }
    >
      <TutupPeriodeContent searchParams={searchParams} />
    </Suspense>
  );
}
