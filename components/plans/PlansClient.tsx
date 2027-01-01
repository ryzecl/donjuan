"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  cancelPlanAction,
  materializePlansUntilAction,
  saveForecastInputAction,
} from "@/app/actions/plans";
import { archiveWishAction } from "@/app/actions/wishes";
import { formatRupiah, parseRupiahInput } from "@/lib/finance/currency";
import { addMonthsClamped, classifyDueStatus, getInclusiveEndDate } from "@/lib/finance/dates";
import { computeFutureProjection } from "@/lib/finance/engine";
import { computeInstallmentSummary, sortPlansByPriority } from "@/lib/finance/plans";
import {
  INCOME_SOURCE_LABELS,
  PLAN_GROUP_LABELS,
  type Direction,
  type FinancialSnapshot,
  type IncomeSource,
  type PlanGroupKind,
  type PlanRecord,
  type PlanStatus,
  type ScheduleKind,
  type WishState,
} from "@/lib/finance/types";
import { PlanFormModal, type EditablePlanData, type PlanFormMode, type PlanFormPrefill } from "./PlanFormModal";
import { SettlePlanModal, type CategoryOption, type SettlePlanTarget } from "./SettlePlanModal";
import { WishAllocationModal, type WishAllocationTarget } from "./WishAllocationModal";
import { WishFormModal, type EditableWishData } from "./WishFormModal";

export interface PlanListItem {
  id: string;
  direction: Direction;
  name: string;
  source: IncomeSource | null;
  categoryId: string | null;
  groupKind: PlanGroupKind | null;
  amount: number;
  targetOn: string;
  dueOn: string | null;
  status: PlanStatus;
  scheduleId: string | null;
  sequenceNo: number | null;
  wishId: string | null;
  reservedSavings: number;
}

export interface ScheduleSummaryItem {
  id: string;
  name: string;
  kind: ScheduleKind;
  direction: Direction;
  totalAmount: number | null;
  installmentCount: number | null;
  intervalMonths: number;
  stoppedOn: string | null;
}

export interface WishListItem {
  id: string;
  name: string;
  categoryId: string;
  estimatedAmount: number;
  state: WishState;
  note: string | null;
}

export interface ForecastInputItem {
  rangeStart: string;
  rangeEndExclusive: string;
  openingActive: number;
}

function getMonthBounds(monthKey: string): {
  start: string;
  endExclusive: string;
  endInclusive: string;
  label: string;
} {
  const start = `${monthKey}-01`;
  const endExclusive = addMonthsClamped(start, 1, 1);
  const endInclusive = getInclusiveEndDate(endExclusive);
  const [y, m] = monthKey.split("-").map(Number);
  const label = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
  return { start, endExclusive, endInclusive, label };
}

function buildNextMonths(todayIso: string, count = 12): Array<{ key: string; label: string }> {
  const base = `${todayIso.slice(0, 7)}-01`;
  const items: Array<{ key: string; label: string }> = [];
  for (let i = 1; i <= count; i++) {
    const start = addMonthsClamped(base, i, 1);
    const key = start.slice(0, 7);
    items.push({ key, label: getMonthBounds(key).label });
  }
  return items;
}

const PLAN_STATUS_LABELS: Record<PlanStatus, string> = {
  open: "Terbuka",
  settled: "Selesai",
  prior_paid: "Lunas awal",
  cancelled: "Dibatalkan",
};

export function PlansClient({
  snapshot,
  plans,
  schedules,
  wishes,
  categories,
  forecastInputs,
  trackingStart,
}: {
  snapshot: FinancialSnapshot;
  plans: PlanListItem[];
  schedules: ScheduleSummaryItem[];
  wishes: WishListItem[];
  categories: CategoryOption[];
  forecastInputs: ForecastInputItem[];
  trackingStart: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const viewParam = searchParams.get("view");
  const activeView: "aktif" | "wishes" | "proyeksi" =
    viewParam === "wishes" || viewParam === "proyeksi" ? viewParam : "aktif";

  const groupFilter = searchParams.get("group") ?? "all";
  const statusFilter = searchParams.get("status") ?? "open";
  const monthOptions = useMemo(() => buildNextMonths(snapshot.as_of, 12), [snapshot.as_of]);
  const monthParam = searchParams.get("month");
  const selectedMonthKey =
    monthParam && /^\d{4}-\d{2}$/.test(monthParam)
      ? monthParam
      : monthOptions[0]?.key ?? snapshot.as_of.slice(0, 7);

  const newParam = searchParams.get("new");
  const prefillModeParam = searchParams.get("mode");
  const urlPlanPrefill: PlanFormPrefill | null =
    newParam === "plan"
      ? {
          mode:
            prefillModeParam === "recurring" ||
            prefillModeParam === "installment" ||
            prefillModeParam === "income" ||
            prefillModeParam === "single"
              ? prefillModeParam
              : undefined,
          name: searchParams.get("name") ?? undefined,
          amountRaw: searchParams.get("amount") ?? undefined,
          intervalMonths: searchParams.get("interval") ?? undefined,
          categoryId: searchParams.get("category") ?? undefined,
          dueOn: searchParams.get("due") ?? undefined,
          groupKind:
            prefillModeParam === "recurring" ? "needs" : undefined,
        }
      : null;

  const [settleTarget, setSettleTarget] = useState<SettlePlanTarget | null>(null);
  const [editPlan, setEditPlan] = useState<EditablePlanData | null>(null);
  const [planModalMode, setPlanModalMode] = useState<PlanFormMode | null>(null);
  const [wishModalOpen, setWishModalOpen] = useState(false);
  const [editWish, setEditWish] = useState<EditableWishData | null>(null);
  const [allocWish, setAllocWish] = useState<WishAllocationTarget | null>(null);
  const [wishStateFilter, setWishStateFilter] = useState<WishState | "all">("available");
  const [forecastOpeningEdits, setForecastOpeningEdits] = useState<Record<string, string>>({});
  const [includedSimWishIds, setIncludedSimWishIds] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const showPlanModal = planModalMode !== null || editPlan !== null || newParam === "plan";
  const showWishModal = wishModalOpen || editWish !== null || newParam === "wish";

  const categoryMap = useMemo(
    () =>
      new Map(
        categories.map((c) => [
          c.id,
          `${c.name}${c.archivedAt ? " (diarsipkan)" : ""}`,
        ])
      ),
    [categories]
  );

  const scheduleMap = useMemo(
    () => new Map(schedules.map((s) => [s.id, s])),
    [schedules]
  );

  const activeWishPlanByWishId = useMemo(() => {
    const map = new Map<string, PlanListItem>();
    for (const p of plans) {
      if (p.wishId && p.status === "open") {
        map.set(p.wishId, p);
      }
    }
    return map;
  }, [plans]);

  function updateQuery(patch: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `/rencana?${qs}` : "/rencana", { scroll: false });
  }

  function closePlanModal() {
    setPlanModalMode(null);
    setEditPlan(null);
    if (newParam === "plan") {
      updateQuery({
        new: null,
        mode: null,
        name: null,
        amount: null,
        interval: null,
        category: null,
        due: null,
      });
    }
  }

  function closeWishModal() {
    setWishModalOpen(false);
    setEditWish(null);
    if (newParam === "wish") {
      updateQuery({ new: null });
    }
  }

  const activeScopePlans = useMemo(() => {
    const filtered = plans.filter((p) => {
      if (statusFilter === "open" && p.status !== "open") return false;
      if (statusFilter === "settled" && p.status !== "settled" && p.status !== "prior_paid")
        return false;
      if (statusFilter === "cancelled" && p.status !== "cancelled") return false;

      if (p.status === "open" && p.targetOn >= snapshot.scope_end_exclusive) {
        return false;
      }

      if (groupFilter === "income") return p.direction === "income";
      if (groupFilter !== "all") {
        return p.direction === "expense" && p.groupKind === groupFilter;
      }
      return true;
    });

    if (statusFilter === "open") {
      const asRecords: PlanRecord[] = filtered.map((p) => ({
        id: p.id,
        direction: p.direction,
        name: p.name,
        amount: p.amount,
        targetOn: p.targetOn,
        dueOn: p.dueOn,
        status: p.status,
        groupKind: p.groupKind,
        reservedSavings: p.reservedSavings,
      }));
      const order = new Map(
        sortPlansByPriority(asRecords, snapshot.as_of).map((p, idx) => [p.id, idx])
      );
      return [...filtered].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    }

    return [...filtered].sort((a, b) => b.targetOn.localeCompare(a.targetOn));
  }, [plans, statusFilter, groupFilter, snapshot.scope_end_exclusive, snapshot.as_of]);

  const scheduleSummaries = useMemo(() => {
    const bySchedule = new Map<string, PlanRecord[]>();
    for (const p of plans) {
      if (!p.scheduleId) continue;
      const list = bySchedule.get(p.scheduleId) ?? [];
      list.push({
        id: p.id,
        direction: p.direction,
        name: p.name,
        amount: p.amount,
        targetOn: p.targetOn,
        dueOn: p.dueOn,
        status: p.status,
        groupKind: p.groupKind,
        reservedSavings: p.reservedSavings,
      });
      bySchedule.set(p.scheduleId, list);
    }

    return schedules
      .filter((s) => !s.stoppedOn)
      .map((s) => ({
        schedule: s,
        summary: computeInstallmentSummary(bySchedule.get(s.id) ?? []),
      }))
      .filter((x) => x.summary.openCount > 0);
  }, [plans, schedules]);

  const filteredWishes = useMemo(
    () =>
      wishes.filter((w) =>
        wishStateFilter === "all" ? true : w.state === wishStateFilter
      ),
    [wishes, wishStateFilter]
  );

  const monthBounds = useMemo(() => getMonthBounds(selectedMonthKey), [selectedMonthKey]);

  const savedForecast = useMemo(
    () =>
      forecastInputs.find(
        (f) =>
          f.rangeStart === monthBounds.start &&
          f.rangeEndExclusive === monthBounds.endExclusive
      ),
    [forecastInputs, monthBounds]
  );

  const openingInputRaw =
    forecastOpeningEdits[selectedMonthKey] ??
    (savedForecast ? String(savedForecast.openingActive) : "");

  const parsedOpening = useMemo(() => {
    if (!openingInputRaw.trim()) return null;
    try {
      return parseRupiahInput(openingInputRaw, { allowZero: true });
    } catch {
      return null;
    }
  }, [openingInputRaw]);

  const monthPlans = useMemo(
    () =>
      plans.filter(
        (p) =>
          p.status === "open" &&
          p.targetOn >= monthBounds.start &&
          p.targetOn < monthBounds.endExclusive
      ),
    [plans, monthBounds]
  );

  const monthIncomePlans = monthPlans.filter((p) => p.direction === "income");
  const monthExpensePlans = monthPlans.filter((p) => p.direction === "expense");
  const availableUnallocatedWishes = wishes.filter(
    (w) =>
      w.state === "available" &&
      !monthExpensePlans.some((p) => p.wishId === w.id)
  );
  const simWishesTotal = availableUnallocatedWishes
    .filter((w) => includedSimWishIds.includes(w.id))
    .reduce((sum, w) => sum + w.estimatedAmount, 0);

  const projectedBalance =
    parsedOpening !== null
      ? computeFutureProjection({
          openingActive: parsedOpening,
          incomePlans: monthIncomePlans.map((p) => p.amount),
          expensePlansActive: [
            ...monthExpensePlans.map((p) => p.amount),
            ...(simWishesTotal > 0 ? [simWishesTotal] : []),
          ],
        })
      : null;

  function handleSaveForecast(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveForecastInputAction({
        requestId: crypto.randomUUID(),
        rangeStart: monthBounds.start,
        rangeEndExclusive: monthBounds.endExclusive,
        openingActiveRaw: openingInputRaw || "0",
      });
      if (!res.ok) {
        setFeedback({ kind: "error", text: res.message ?? "Gagal menyimpan saldo awal proyeksi." });
        return;
      }
      setFeedback({ kind: "ok", text: `Saldo awal proyeksi ${monthBounds.label} tersimpan.` });
      router.refresh();
    });
  }

  function handleMonthChange(nextKey: string) {
    updateQuery({ view: "proyeksi", month: nextKey });
    const bounds = getMonthBounds(nextKey);
    startTransition(async () => {
      await materializePlansUntilAction(bounds.endInclusive);
      router.refresh();
    });
  }

  function handleQuickCancel(plan: PlanListItem) {
    setFeedback(null);
    startTransition(async () => {
      const res = await cancelPlanAction({
        requestId: crypto.randomUUID(),
        planId: plan.id,
        expectedVersion: snapshot.data_version,
      });
      if (!res.ok) {
        setFeedback({ kind: "error", text: res.message ?? "Gagal membatalkan rencana." });
        return;
      }
      setFeedback({ kind: "ok", text: `"${plan.name}" dibatalkan.` });
      router.refresh();
    });
  }

  function handleArchiveWish(wish: WishListItem, archive: boolean) {
    setFeedback(null);
    startTransition(async () => {
      const res = await archiveWishAction({
        requestId: crypto.randomUUID(),
        wishId: wish.id,
        archived: archive,
        expectedVersion: snapshot.data_version,
      });
      if (!res.ok) {
        setFeedback({ kind: "error", text: res.message ?? "Gagal memperbarui status wish." });
        return;
      }
      setFeedback({
        kind: "ok",
        text: archive ? `"${wish.name}" diarsipkan.` : `"${wish.name}" dipulihkan.`,
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B051D]">
            Rencana
          </h1>
          <p className="mt-1 text-sm text-[#373544]">
            Kelola tagihan, langganan, cicilan, wishes, dan proyeksi bulan mendatang.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setWishModalOpen(true)}
            className="min-h-11 px-4 inline-flex items-center justify-center rounded-full border border-[#0B051D] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5]"
          >
            Tambah wish
          </button>
          <button
            type="button"
            onClick={() => setPlanModalMode("single")}
            className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#FFA8CD] text-sm font-semibold text-[#0B051D] hover:bg-[#FF95C2]"
          >
            Tambah rencana
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          className={`rounded-2xl border px-4 py-3 text-sm ${
            feedback.kind === "error"
              ? "border-[#931414] bg-[#FFFFFF] text-[#931414]"
              : "border-[#E2E2E7] bg-[#F3F3F5] text-[#0B051D]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label="Tampilan rencana"
        className="flex flex-wrap gap-1.5 rounded-2xl bg-[#F3F3F5] p-1.5"
      >
        {(
          [
            ["aktif", "Periode aktif"],
            ["wishes", "Wishes"],
            ["proyeksi", "Proyeksi"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={activeView === key}
            onClick={() => updateQuery({ view: key })}
            className={`min-h-11 flex-1 min-w-[104px] rounded-xl px-4 text-sm font-medium transition-colors ${
              activeView === key
                ? "bg-[#FFFFFF] text-[#0B051D] border border-[#E2E2E7]"
                : "text-[#615F6D] hover:text-[#0B051D]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeView === "aktif" ? (
        <div className="space-y-6">
          <section className="rounded-[32px] bg-[#0B051D] text-[#FFFFFF] p-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <p className="text-xs text-[#C4C3CA]">Sisa uang bebas (F)</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums break-words">
                {formatRupiah(snapshot.F)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#C4C3CA]">Rencana terbuka (R)</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums break-words">
                {formatRupiah(snapshot.R)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#C4C3CA]">Cadangan tabungan (H)</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums break-words">
                {formatRupiah(snapshot.H)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#C4C3CA]">
                Proyeksi akhir periode
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums break-words">
                {formatRupiah(snapshot.current_period_projected_end)}
              </p>
              {snapshot.open_income_estimates > 0 ? (
                <p className="mt-0.5 text-xs text-[#C4C3CA] tabular-nums">
                  +{formatRupiah(snapshot.open_income_estimates)} estimasi masuk
                </p>
              ) : null}
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["all", "Semua"],
                  ["wajib", "Wajib"],
                  ["subscription", "Subscription"],
                  ["needs", "Needs"],
                  ["wishes", "Wishes"],
                  ["income", "Estimasi masuk"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => updateQuery({ group: key === "all" ? null : key })}
                  className={`min-h-11 px-4 rounded-full text-xs sm:text-sm font-medium border transition-colors ${
                    groupFilter === key
                      ? "bg-[#0B051D] text-[#FFFFFF] border-[#0B051D]"
                      : "bg-[#FFFFFF] text-[#373544] border-[#E2E2E7] hover:bg-[#F3F3F5]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter status rencana"
              value={statusFilter}
              onChange={(e) => updateQuery({ status: e.target.value })}
              className="min-h-11 rounded-full border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
            >
              <option value="open">Terbuka</option>
              <option value="settled">Selesai</option>
              <option value="cancelled">Dibatalkan</option>
              <option value="all">Semua status</option>
            </select>
          </div>

          {activeScopePlans.length === 0 ? (
            <div className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-3">
              <p className="text-sm text-[#373544]">
                Belum ada rencana pada filter ini. Tambahkan tagihan, cicilan, atau
                estimasi pemasukan untuk memetakan sisa uang bebasmu.
              </p>
              <button
                type="button"
                onClick={() => setPlanModalMode("single")}
                className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF]"
              >
                Buat rencana pertama
              </button>
            </div>
          ) : (
            <div className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] overflow-hidden">
              <ul className="divide-y divide-[#E2E2E7]">
                {activeScopePlans.map((plan) => {
                  const due =
                    plan.status === "open"
                      ? classifyDueStatus(plan.dueOn, snapshot.as_of)
                      : null;
                  const metaLabel =
                    plan.direction === "income"
                      ? plan.source
                        ? `Estimasi masuk · ${INCOME_SOURCE_LABELS[plan.source]}`
                        : "Estimasi masuk"
                      : `${plan.groupKind ? PLAN_GROUP_LABELS[plan.groupKind] : "Rencana"} · ${
                          plan.categoryId ? categoryMap.get(plan.categoryId) ?? "Kategori" : "Kategori"
                        }`;
                  const schedule = plan.scheduleId ? scheduleMap.get(plan.scheduleId) : null;

                  return (
                    <li
                      key={plan.id}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/rencana/${plan.id}`}
                            className="font-semibold text-[#0B051D] hover:underline underline-offset-4 truncate"
                          >
                            {plan.name}
                          </Link>
                          <span className="rounded-full bg-[#F3F3F5] px-2.5 py-0.5 text-xs font-medium text-[#373544]">
                            {PLAN_STATUS_LABELS[plan.status]}
                          </span>
                          {schedule?.kind === "installment" ? (
                            <span className="rounded-full border border-[#E2E2E7] px-2.5 py-0.5 text-xs text-[#615F6D]">
                              Cicilan
                            </span>
                          ) : schedule?.kind === "recurring" ? (
                            <span className="rounded-full border border-[#E2E2E7] px-2.5 py-0.5 text-xs text-[#615F6D]">
                              Berulang
                            </span>
                          ) : null}
                        </div>

                        <p className="text-xs text-[#615F6D]">{metaLabel}</p>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          {due ? (
                            <span
                              className={
                                due.kind === "overdue"
                                  ? "text-[#931414] font-medium"
                                  : due.kind === "today"
                                    ? "text-[#664600] font-medium"
                                    : "text-[#615F6D]"
                              }
                            >
                              {due.label}
                              {plan.dueOn ? ` (${plan.dueOn})` : ` (target ${plan.targetOn})`}
                            </span>
                          ) : (
                            <span className="text-[#615F6D] tabular-nums">
                              Target {plan.targetOn}
                            </span>
                          )}
                          {plan.reservedSavings > 0 ? (
                            <span className="text-[#373544] tabular-nums">
                              Cadangan tabungan: {formatRupiah(plan.reservedSavings)}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
                        <p
                          className={`font-display text-lg font-bold tabular-nums mr-1 ${
                            plan.direction === "income" ? "text-[#046234]" : "text-[#0B051D]"
                          }`}
                        >
                          {plan.direction === "income" ? "+" : ""}
                          {formatRupiah(plan.amount)}
                        </p>

                        {plan.status === "open" ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setSettleTarget({
                                  id: plan.id,
                                  direction: plan.direction,
                                  name: plan.name,
                                  amount: plan.amount,
                                  categoryId: plan.categoryId,
                                  groupKind: plan.groupKind,
                                  reservedSavings: plan.reservedSavings,
                                  targetOn: plan.targetOn,
                                })
                              }
                              className="min-h-11 px-4 rounded-full bg-[#0B051D] text-xs sm:text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A]"
                            >
                              {plan.direction === "income" ? "Realisasikan" : "Bayar"}
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleQuickCancel(plan)}
                              className="min-h-11 px-3 rounded-full border border-[#E2E2E7] text-xs sm:text-sm font-medium text-[#373544] hover:bg-[#F3F3F5] disabled:opacity-60"
                            >
                              Batalkan
                            </button>
                          </>
                        ) : (
                          <Link
                            href={`/rencana/${plan.id}`}
                            className="min-h-11 px-4 inline-flex items-center rounded-full border border-[#E2E2E7] text-xs sm:text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5]"
                          >
                            Detail
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {scheduleSummaries.length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-display text-lg font-bold text-[#0B051D]">
                Ringkasan jadwal aktif
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {scheduleSummaries.map(({ schedule, summary }) => (
                  <div
                    key={schedule.id}
                    className="rounded-2xl border border-[#E2E2E7] bg-[#FFFFFF] p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-[#0B051D] truncate">
                        {schedule.name}
                      </p>
                      <span className="text-xs font-medium text-[#615F6D]">
                        {schedule.kind === "installment" ? "Cicilan" : "Berulang"}
                      </span>
                    </div>
                    <p className="text-xs text-[#373544] tabular-nums">
                      {schedule.kind === "installment"
                        ? `${summary.paidCount}/${summary.totalCount} lunas · sisa ${formatRupiah(
                            summary.remainingAmount
                          )}`
                        : `Tiap ${schedule.intervalMonths} bulan · ${summary.openCount} jadwal terbuka`}
                    </p>
                    {summary.nextDueOn ? (
                      <p className="text-xs text-[#615F6D] tabular-nums">
                        Jatuh tempo berikutnya: {summary.nextDueOn}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {activeView === "wishes" ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["available", "Tersedia"],
                  ["purchased", "Terbeli"],
                  ["archived", "Diarsipkan"],
                  ["all", "Semua"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setWishStateFilter(key)}
                  className={`min-h-11 px-4 rounded-full text-sm font-medium border ${
                    wishStateFilter === key
                      ? "bg-[#0B051D] text-[#FFFFFF] border-[#0B051D]"
                      : "bg-[#FFFFFF] text-[#373544] border-[#E2E2E7] hover:bg-[#F3F3F5]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs text-[#615F6D] tabular-nums">
              Tabungan tersedia (T): {formatRupiah(snapshot.T)}
            </p>
          </div>

          {filteredWishes.length === 0 ? (
            <div className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-3">
              <p className="text-sm text-[#373544]">
                Belum ada wish pada kategori ini. Simpan keinginan di sini sebelum
                memutuskan masuk periode aktif.
              </p>
              <button
                type="button"
                onClick={() => setWishModalOpen(true)}
                className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF]"
              >
                Tambah wish pertama
              </button>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredWishes.map((wish) => {
                const allocatedPlan = activeWishPlanByWishId.get(wish.id);
                return (
                  <div
                    key={wish.id}
                    className="rounded-[24px] border border-[#E2E2E7] bg-[#FFFFFF] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-lg font-bold text-[#0B051D]">
                          {wish.name}
                        </h3>
                        <p className="font-display text-lg font-bold text-[#0B051D] tabular-nums shrink-0">
                          {formatRupiah(wish.estimatedAmount)}
                        </p>
                      </div>
                      <p className="text-xs text-[#615F6D]">
                        {categoryMap.get(wish.categoryId) ?? "Kategori"}
                        {wish.note ? ` · ${wish.note}` : ""}
                      </p>
                      {allocatedPlan ? (
                        <p className="text-xs font-medium text-[#046234] tabular-nums">
                          Dialokasikan ke {allocatedPlan.targetOn}
                          {allocatedPlan.reservedSavings > 0
                            ? ` (cadangan ${formatRupiah(allocatedPlan.reservedSavings)})`
                            : ""}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {wish.state === "available" ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setAllocWish({
                                wishId: wish.id,
                                name: wish.name,
                                estimatedAmount: wish.estimatedAmount,
                                existingPlanId: allocatedPlan?.id ?? null,
                                existingTargetOn: allocatedPlan?.targetOn ?? null,
                                existingReservedSavings: allocatedPlan?.reservedSavings ?? 0,
                              })
                            }
                            className="min-h-11 px-4 rounded-full bg-[#0B051D] text-xs sm:text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A]"
                          >
                            {allocatedPlan ? "Atur alokasi" : "Masukkan ke periode"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditWish({
                                id: wish.id,
                                name: wish.name,
                                categoryId: wish.categoryId,
                                estimatedAmount: wish.estimatedAmount,
                                note: wish.note,
                              })
                            }
                            className="min-h-11 px-4 rounded-full border border-[#E2E2E7] text-xs sm:text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5]"
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleArchiveWish(wish, true)}
                            className="min-h-11 px-4 rounded-full border border-[#E2E2E7] text-xs sm:text-sm font-medium text-[#615F6D] hover:bg-[#F3F3F5]"
                          >
                            Arsipkan
                          </button>
                        </>
                      ) : wish.state === "archived" ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleArchiveWish(wish, false)}
                          className="min-h-11 px-4 rounded-full border border-[#0B051D] text-xs sm:text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5]"
                        >
                          Pulihkan
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-[#046234]">
                          Sudah terbeli
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {activeView === "proyeksi" ? (
        <div className="space-y-6">
          <div className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#0B051D]">
                  Proyeksi bulan mendatang
                </h2>
                <p className="text-sm text-[#615F6D]">
                  Saldo awal di sini tidak mengasumsikan sisa bulan sebelumnya.
                  Isi secara eksplisit.
                </p>
              </div>
              <select
                aria-label="Pilih bulan proyeksi"
                value={selectedMonthKey}
                onChange={(e) => handleMonthChange(e.target.value)}
                className="min-h-11 rounded-full border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
              >
                {monthOptions.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <form
              onSubmit={handleSaveForecast}
              className="flex flex-wrap items-end gap-3"
            >
              <div className="space-y-1.5 flex-1 min-w-[200px]">
                <label
                  htmlFor="forecast-opening"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Saldo awal aktif untuk {monthBounds.label} (Rp)
                </label>
                <input
                  id="forecast-opening"
                  type="text"
                  inputMode="numeric"
                  placeholder="Contoh: 5000000"
                  value={openingInputRaw}
                  onChange={(e) =>
                    setForecastOpeningEdits((prev) => ({
                      ...prev,
                      [selectedMonthKey]: e.target.value,
                    }))
                  }
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                />
              </div>
              <button
                type="submit"
                disabled={isPending}
                className="min-h-11 px-5 rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A] disabled:opacity-60"
              >
                Simpan saldo awal
              </button>
            </form>

            {projectedBalance !== null ? (
              <div className="rounded-2xl bg-[#F3F3F5] p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <p className="text-xs text-[#615F6D]">Estimasi masuk</p>
                  <p className="mt-1 font-display text-lg font-bold text-[#046234] tabular-nums">
                    +{formatRupiah(monthIncomePlans.reduce((s, p) => s + p.amount, 0))}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#615F6D]">
                    Rencana keluar{simWishesTotal > 0 ? " + simulasi wish" : ""}
                  </p>
                  <p className="mt-1 font-display text-lg font-bold text-[#0B051D] tabular-nums">
                    -
                    {formatRupiah(
                      monthExpensePlans.reduce((s, p) => s + p.amount, 0) +
                        simWishesTotal
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#615F6D]">Proyeksi sisa bebas</p>
                  <p
                    className={`mt-1 font-display text-2xl font-bold tabular-nums ${
                      projectedBalance < 0 ? "text-[#931414]" : "text-[#0B051D]"
                    }`}
                  >
                    {formatRupiah(projectedBalance)}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#615F6D]">
                Masukkan saldo awal aktif untuk melihat proyeksi sisa bebas{" "}
                {monthBounds.label}.
              </p>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#0B051D]">
                Rencana pada {monthBounds.label}
              </h3>
              {monthPlans.length === 0 ? (
                <p className="text-sm text-[#615F6D]">
                  Belum ada rencana yang jatuh tempo pada bulan ini.
                </p>
              ) : (
                <ul className="divide-y divide-[#E2E2E7]">
                  {monthPlans.map((p) => (
                    <li
                      key={p.id}
                      className="py-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/rencana/${p.id}`}
                          className="font-semibold text-[#0B051D] hover:underline truncate block"
                        >
                          {p.name}
                        </Link>
                        <p className="text-xs text-[#615F6D] tabular-nums">
                          {p.targetOn}
                        </p>
                      </div>
                      <span
                        className={`font-bold tabular-nums shrink-0 ${
                          p.direction === "income" ? "text-[#046234]" : "text-[#0B051D]"
                        }`}
                      >
                        {p.direction === "income" ? "+" : "-"}
                        {formatRupiah(p.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#0B051D]">
                  Simulasi wish lokal
                </h3>
                <p className="text-xs text-[#615F6D]">
                  Centang wish untuk menguji dampaknya pada proyeksi. Tidak
                  mengunci tabungan.
                </p>
              </div>
              {availableUnallocatedWishes.length === 0 ? (
                <p className="text-sm text-[#615F6D]">
                  Belum ada wish tersedia untuk disimulasikan.
                </p>
              ) : (
                <ul className="divide-y divide-[#E2E2E7]">
                  {availableUnallocatedWishes.map((w) => {
                    const checked = includedSimWishIds.includes(w.id);
                    return (
                      <li key={w.id} className="py-2.5">
                        <label className="flex items-center justify-between gap-3 text-sm cursor-pointer">
                          <span className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setIncludedSimWishIds((prev) =>
                                  e.target.checked
                                    ? [...prev, w.id]
                                    : prev.filter((id) => id !== w.id)
                                )
                              }
                              className="h-4 w-4 accent-[#0B051D]"
                            />
                            <span className="truncate text-[#0B051D]">{w.name}</span>
                          </span>
                          <span className="font-semibold tabular-nums text-[#0B051D] shrink-0">
                            {formatRupiah(w.estimatedAmount)}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      ) : null}

      {showPlanModal ? (
        <PlanFormModal
          key={`${editPlan?.id ?? planModalMode ?? "new-plan"}-${urlPlanPrefill?.name ?? ""}-${urlPlanPrefill?.intervalMonths ?? ""}`}
          initialMode={planModalMode ?? "single"}
          editPlan={editPlan}
          prefill={editPlan ? null : urlPlanPrefill}
          categories={categories}
          defaultDate={snapshot.as_of}
          expectedVersion={snapshot.data_version}
          onClose={closePlanModal}
          onSuccess={() => router.refresh()}
        />
      ) : null}

      {settleTarget ? (
        <SettlePlanModal
          key={settleTarget.id}
          plan={settleTarget}
          snapshot={snapshot}
          categories={categories}
          trackingStart={trackingStart}
          onClose={() => setSettleTarget(null)}
          onSuccess={() => router.refresh()}
        />
      ) : null}

      {showWishModal ? (
        <WishFormModal
          key={editWish?.id ?? "new-wish"}
          editWish={editWish}
          categories={categories}
          expectedVersion={snapshot.data_version}
          onClose={closeWishModal}
          onSuccess={() => router.refresh()}
        />
      ) : null}

      {allocWish ? (
        <WishAllocationModal
          key={allocWish.wishId}
          wish={allocWish}
          snapshot={snapshot}
          onClose={() => setAllocWish(null)}
          onSuccess={() => router.refresh()}
        />
      ) : null}
    </div>
  );
}
