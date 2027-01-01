"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  cancelPlanAction,
  stopScheduleAction,
  updateScheduleAction,
} from "@/app/actions/plans";
import { formatRupiah } from "@/lib/finance/currency";
import { classifyDueStatus } from "@/lib/finance/dates";
import { computeInstallmentSummary } from "@/lib/finance/plans";
import {
  INCOME_SOURCE_LABELS,
  PLAN_GROUP_LABELS,
  type FinancialSnapshot,
  type PlanStatus,
} from "@/lib/finance/types";
import { PlanFormModal } from "./PlanFormModal";
import type { PlanListItem, ScheduleSummaryItem } from "./PlansClient";
import { SettlePlanModal, type CategoryOption } from "./SettlePlanModal";
import { WishAllocationModal } from "./WishAllocationModal";

const PLAN_STATUS_LABELS: Record<PlanStatus, string> = {
  open: "Terbuka",
  settled: "Selesai",
  prior_paid: "Lunas awal",
  cancelled: "Dibatalkan",
};

export interface SettledTransactionInfo {
  id: string;
  amount: number;
  occurredOn: string;
  description: string | null;
}

export function PlanDetailClient({
  plan,
  snapshot,
  categories,
  trackingStart,
  settledTransaction,
  schedule,
  scheduleOccurrences,
}: {
  plan: PlanListItem;
  snapshot: FinancialSnapshot;
  categories: CategoryOption[];
  trackingStart: string;
  settledTransaction: SettledTransactionInfo | null;
  schedule: (ScheduleSummaryItem & { defaultAmount: number; untilOn: string | null }) | null;
  scheduleOccurrences: PlanListItem[];
}) {
  const router = useRouter();
  const [settleOpen, setSettleOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [wishAllocOpen, setWishAllocOpen] = useState(false);
  const [scheduleName, setScheduleName] = useState(schedule?.name ?? "");
  const [scheduleAmountRaw, setScheduleAmountRaw] = useState(
    schedule ? String(schedule.defaultAmount) : ""
  );
  const [scheduleUntilOn, setScheduleUntilOn] = useState(schedule?.untilOn ?? "");
  const [confirmStop, setConfirmStop] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const categoryMap = new Map(
    categories.map((c) => [
      c.id,
      `${c.name}${c.archivedAt ? " (diarsipkan)" : ""}`,
    ])
  );

  const due = plan.status === "open" ? classifyDueStatus(plan.dueOn, snapshot.as_of) : null;
  const variance = settledTransaction ? settledTransaction.amount - plan.amount : null;

  const scheduleSummary = schedule
    ? computeInstallmentSummary(
        scheduleOccurrences.map((o) => ({
          id: o.id,
          direction: o.direction,
          name: o.name,
          amount: o.amount,
          targetOn: o.targetOn,
          dueOn: o.dueOn,
          status: o.status,
          groupKind: o.groupKind,
          reservedSavings: o.reservedSavings,
        }))
      )
    : null;

  function handleCancel() {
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
      setFeedback({ kind: "ok", text: "Rencana sudah dibatalkan." });
      router.refresh();
    });
  }

  function handleUpdateSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!schedule) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await updateScheduleAction({
        requestId: crypto.randomUUID(),
        scheduleId: schedule.id,
        name: scheduleName,
        defaultAmountRaw: scheduleAmountRaw,
        categoryId: plan.categoryId,
        untilOn: scheduleUntilOn || null,
        fromSequenceNo: plan.sequenceNo ?? 1,
        expectedVersion: snapshot.data_version,
      });
      if (!res.ok) {
        setFeedback({ kind: "error", text: res.message ?? "Gagal memperbarui jadwal." });
        return;
      }
      setFeedback({
        kind: "ok",
        text: "Jadwal ke depan sudah diperbarui. Riwayat selesai tetap aman.",
      });
      router.refresh();
    });
  }

  function handleStopSchedule() {
    if (!schedule) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await stopScheduleAction({
        requestId: crypto.randomUUID(),
        scheduleId: schedule.id,
        stopOn: snapshot.as_of,
        expectedVersion: snapshot.data_version,
      });
      if (!res.ok) {
        setFeedback({ kind: "error", text: res.message ?? "Gagal menghentikan jadwal." });
        return;
      }
      setConfirmStop(false);
      setFeedback({
        kind: "ok",
        text: "Jadwal dihentikan. Kejadian mendatang yang terbuka sudah dibatalkan.",
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/rencana"
          className="min-h-11 px-3 inline-flex items-center rounded-full text-sm font-medium text-[#373544] hover:bg-[#F3F3F5]"
        >
          Kembali ke rencana
        </Link>
        <span className="rounded-full bg-[#F3F3F5] px-3 py-1 text-xs font-semibold text-[#0B051D]">
          {PLAN_STATUS_LABELS[plan.status]}
        </span>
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

      <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#615F6D]">
              {plan.direction === "income"
                ? plan.source
                  ? `Estimasi masuk · ${INCOME_SOURCE_LABELS[plan.source]}`
                  : "Estimasi masuk"
                : `${plan.groupKind ? PLAN_GROUP_LABELS[plan.groupKind] : "Rencana"} · ${
                    plan.categoryId ? categoryMap.get(plan.categoryId) ?? "Kategori" : "Kategori"
                  }`}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B051D]">
              {plan.name}
            </h1>
            {due ? (
              <p
                className={`text-sm ${
                  due.kind === "overdue"
                    ? "text-[#931414] font-medium"
                    : due.kind === "today"
                      ? "text-[#664600] font-medium"
                      : "text-[#615F6D]"
                }`}
              >
                {due.label}
                {plan.dueOn ? ` (${plan.dueOn})` : ` (target ${plan.targetOn})`}
              </p>
            ) : (
              <p className="text-sm text-[#615F6D] tabular-nums">
                Target {plan.targetOn}
              </p>
            )}
          </div>

          <p
            className={`font-display text-3xl font-bold tabular-nums ${
              plan.direction === "income" ? "text-[#046234]" : "text-[#0B051D]"
            }`}
          >
            {plan.direction === "income" ? "+" : ""}
            {formatRupiah(plan.amount)}
          </p>
        </div>

        {plan.reservedSavings > 0 ? (
          <div className="rounded-2xl bg-[#F3F3F5] p-4 text-sm flex items-center justify-between gap-2">
            <span className="text-[#373544]">Cadangan uang dingin terkunci</span>
            <span className="font-bold text-[#0B051D] tabular-nums">
              {formatRupiah(plan.reservedSavings)}
            </span>
          </div>
        ) : null}

        {plan.status === "open" ? (
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSettleOpen(true)}
              className="min-h-11 px-5 rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A]"
            >
              {plan.direction === "income" ? "Realisasikan sekarang" : "Bayar sekarang"}
            </button>
            {plan.wishId ? (
              <button
                type="button"
                onClick={() => setWishAllocOpen(true)}
                className="min-h-11 px-5 rounded-full border border-[#0B051D] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5]"
              >
                Atur cadangan wish
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="min-h-11 px-5 rounded-full border border-[#E2E2E7] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5]"
              >
                Ubah rencana
              </button>
            )}
            <button
              type="button"
              disabled={isPending}
              onClick={handleCancel}
              className="min-h-11 px-5 rounded-full border border-[#931414] text-sm font-medium text-[#931414] hover:bg-[#F3F3F5] disabled:opacity-60"
            >
              Batalkan rencana
            </button>
          </div>
        ) : null}

        {settledTransaction ? (
          <div className="rounded-2xl bg-[#F3F3F5] p-5 space-y-2 text-sm">
            <p className="font-semibold text-[#0B051D]">Ringkasan realisasi</p>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#615F6D]">Tanggal transaksi</span>
              <span className="font-medium text-[#0B051D] tabular-nums">
                {settledTransaction.occurredOn}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#615F6D]">Nominal aktual</span>
              <span className="font-bold text-[#0B051D] tabular-nums">
                {formatRupiah(settledTransaction.amount)}
              </span>
            </div>
            {variance !== null && variance !== 0 ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#615F6D]">Selisih dari rencana</span>
                <span
                  className={`font-semibold tabular-nums ${
                    variance > 0
                      ? plan.direction === "expense"
                        ? "text-[#931414]"
                        : "text-[#046234]"
                      : plan.direction === "expense"
                        ? "text-[#046234]"
                        : "text-[#664600]"
                  }`}
                >
                  {variance > 0 ? "+" : ""}
                  {formatRupiah(variance)}
                </span>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {schedule && scheduleSummary ? (
        <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#0B051D]">
                Jadwal {schedule.kind === "installment" ? "cicilan" : "berulang"}:{" "}
                {schedule.name}
              </h2>
              <p className="text-sm text-[#615F6D] tabular-nums">
                {scheduleSummary.paidCount}/{scheduleSummary.totalCount} selesai · sisa{" "}
                {formatRupiah(scheduleSummary.remainingAmount)}
                {schedule.stoppedOn ? ` · dihentikan ${schedule.stoppedOn}` : ""}
              </p>
            </div>
          </div>

          {!schedule.stoppedOn ? (
            <form
              onSubmit={handleUpdateSchedule}
              className="rounded-2xl bg-[#F3F3F5] p-4 space-y-3"
            >
              <p className="text-sm font-semibold text-[#0B051D]">
                Perbarui jadwal mulai kejadian ini ke depan
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  aria-label="Nama jadwal"
                  type="text"
                  value={scheduleName}
                  onChange={(e) => setScheduleName(e.target.value)}
                  className="min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                  required
                />
                <input
                  aria-label="Nominal jadwal ke depan"
                  type="text"
                  inputMode="numeric"
                  value={scheduleAmountRaw}
                  onChange={(e) => setScheduleAmountRaw(e.target.value)}
                  className="min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                  required
                />
                {schedule.kind === "recurring" ? (
                  <input
                    aria-label="Berakhir pada"
                    type="date"
                    value={scheduleUntilOn}
                    onChange={(e) => setScheduleUntilOn(e.target.value)}
                    className="min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                  />
                ) : (
                  <div />
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {!confirmStop ? (
                  <button
                    type="button"
                    onClick={() => setConfirmStop(true)}
                    className="min-h-11 px-4 rounded-full border border-[#931414] text-xs sm:text-sm font-medium text-[#931414] hover:bg-[#FFFFFF]"
                  >
                    Hentikan jadwal
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={handleStopSchedule}
                      className="min-h-11 px-4 rounded-full bg-[#931414] text-xs sm:text-sm font-medium text-[#FFFFFF] disabled:opacity-60"
                    >
                      Konfirmasi berhenti
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmStop(false)}
                      className="min-h-11 px-3 rounded-full border border-[#E2E2E7] bg-[#FFFFFF] text-xs sm:text-sm text-[#0B051D]"
                    >
                      Batal
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isPending}
                  className="min-h-11 px-5 rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A] disabled:opacity-60"
                >
                  Simpan ke depan
                </button>
              </div>
            </form>
          ) : null}

          <ul className="divide-y divide-[#E2E2E7]">
            {scheduleOccurrences.map((occ) => (
              <li
                key={occ.id}
                className="py-3 flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <Link
                    href={`/rencana/${occ.id}`}
                    className={`hover:underline truncate block ${
                      occ.id === plan.id
                        ? "font-bold text-[#0B051D]"
                        : "font-medium text-[#0B051D]"
                    }`}
                  >
                    {occ.name}
                  </Link>
                  <p className="text-xs text-[#615F6D] tabular-nums">
                    {occ.dueOn ?? occ.targetOn} · {PLAN_STATUS_LABELS[occ.status]}
                  </p>
                </div>
                <span className="font-bold tabular-nums text-[#0B051D] shrink-0">
                  {formatRupiah(occ.amount)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {settleOpen ? (
        <SettlePlanModal
          plan={{
            id: plan.id,
            direction: plan.direction,
            name: plan.name,
            amount: plan.amount,
            categoryId: plan.categoryId,
            groupKind: plan.groupKind,
            reservedSavings: plan.reservedSavings,
            targetOn: plan.targetOn,
          }}
          snapshot={snapshot}
          categories={categories}
          trackingStart={trackingStart}
          onClose={() => setSettleOpen(false)}
          onSuccess={() => router.refresh()}
        />
      ) : null}

      {editOpen ? (
        <PlanFormModal
          editPlan={{
            id: plan.id,
            direction: plan.direction,
            name: plan.name,
            amount: plan.amount,
            targetOn: plan.targetOn,
            dueOn: plan.dueOn,
            groupKind:
              plan.groupKind && plan.groupKind !== "wishes" ? plan.groupKind : null,
            source: plan.source,
            categoryId: plan.categoryId,
          }}
          categories={categories}
          defaultDate={snapshot.as_of}
          expectedVersion={snapshot.data_version}
          onClose={() => setEditOpen(false)}
          onSuccess={() => router.refresh()}
        />
      ) : null}

      {wishAllocOpen && plan.wishId ? (
        <WishAllocationModal
          wish={{
            wishId: plan.wishId,
            name: plan.name,
            estimatedAmount: plan.amount,
            existingPlanId: plan.id,
            existingTargetOn: plan.targetOn,
            existingReservedSavings: plan.reservedSavings,
          }}
          snapshot={snapshot}
          onClose={() => setWishAllocOpen(false)}
          onSuccess={() => router.refresh()}
        />
      ) : null}
    </div>
  );
}
