"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { closePeriodAction } from "@/app/actions/periods";
import { useSalaryDraft } from "@/components/app/SalaryDraft";
import {
  computeClosePeriodPreview,
  omitRealizedSalaryPlanDecision,
} from "@/lib/finance/close-preview";
import {
  formatRupiah,
  formatRupiahInput,
  parseRupiahInput,
} from "@/lib/finance/currency";
import {
  addDays,
  computeNextPeriodStart,
  getActiveScopeEndExclusive,
} from "@/lib/finance/dates";
import {
  PERIOD_MODE_LABELS,
  PLAN_GROUP_LABELS,
  type ActualReport,
  type Direction,
  type FinancialSnapshot,
  type PlanGroupKind,
  type RolloverAction,
} from "@/lib/finance/types";

export interface ClosingPlanItem {
  id: string;
  direction: Direction;
  name: string;
  groupKind: PlanGroupKind | null;
  amount: number;
  targetOn: string;
  dueOn: string | null;
  reservedSavings: number;
}

export interface ActiveScopePlan {
  amount: number;
  targetOn: string;
  reservedSavings: number;
}

export interface OpenSalaryPlanOption {
  id: string;
  name: string;
  amount: number;
  targetOn: string;
}

export interface TodayTxSummary {
  incomeTotal: number;
  incomeCount: number;
  expenseTotal: number;
  expenseCount: number;
  hasSalaryToday: boolean;
  salaryTodayTotal: number;
}

interface DecisionState {
  action: RolloverAction;
  newTargetOn: string;
}

function defaultActionForPlan(plan: ClosingPlanItem): RolloverAction {
  if (plan.direction === "income") return "cancel";
  if (plan.groupKind === "wishes") return "release";
  return "carry";
}

function buildDefaultDecisions(
  plans: ClosingPlanItem[],
  today: string
): Record<string, DecisionState> {
  const map: Record<string, DecisionState> = {};
  for (const plan of plans) {
    map[plan.id] = {
      action: defaultActionForPlan(plan),
      newTargetOn: today,
    };
  }
  return map;
}

interface ClosePeriodClientProps {
  canCloseToday: boolean;
  todaySnap: FinancialSnapshot;
  yesterdaySnap: FinancialSnapshot | null;
  closingReport: ActualReport | null;
  closingPlans: ClosingPlanItem[];
  activeScopePlans: ActiveScopePlan[];
  openSalaryPlans: OpenSalaryPlanOption[];
  todaySummary: TodayTxSummary;
}

export function ClosePeriodClient(props: ClosePeriodClientProps) {
  const salaryDraft = useSalaryDraft();
  return <CloseForm key={salaryDraft.key} {...props} salaryDraft={salaryDraft} />;
}

function CloseForm({
  canCloseToday,
  todaySnap,
  yesterdaySnap,
  closingReport,
  closingPlans,
  activeScopePlans,
  openSalaryPlans,
  todaySummary,
  salaryDraft,
}: ClosePeriodClientProps & {
  salaryDraft: { amountRaw: string; description: string; planId: string };
}) {
  const router = useRouter();
  const confirmSectionRef = useRef<HTMLElement | null>(null);
  const requestIdRef = useRef<string | null>(null);
  const lastFingerprintRef = useRef<string>("");

  const today = todaySnap.as_of;
  const startedOn = todaySnap.active_period.started_on;
  const yesterday = addDays(today, -1);

  const defaultNextSuggested = useMemo(() => {
    if (todaySnap.active_period.mode === "flexible") return "";
    return (
      computeNextPeriodStart(
        todaySnap.active_period.mode,
        todaySnap.active_period.anchor_day,
        today,
        todaySnap.active_period.suggested_next_start
      ) ?? ""
    );
  }, [todaySnap.active_period, today]);

  const [decisions, setDecisions] = useState<Record<string, DecisionState>>(() =>
    buildDefaultDecisions(closingPlans, today)
  );
  const [includeSalary, setIncludeSalary] = useState(
    Boolean(salaryDraft.amountRaw && salaryDraft.amountRaw.trim() !== "")
  );
  const [salaryAmountRaw, setSalaryAmountRaw] = useState(() =>
    salaryDraft.amountRaw ? formatRupiahInput(salaryDraft.amountRaw) : ""
  );
  const [salaryDesc, setSalaryDesc] = useState(
    salaryDraft.description || "Gaji"
  );
  const [salaryPlanId, setSalaryPlanId] = useState(salaryDraft.planId || "");
  const [depositRaw, setDepositRaw] = useState("0");
  const [nextSuggestedStart, setNextSuggestedStart] =
    useState(defaultNextSuggested);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [versionConflict, setVersionConflict] = useState(false);
  const [quickCloseNotice, setQuickCloseNotice] = useState(false);

  const parsedSalaryAmount = useMemo(() => {
    if (!includeSalary || !salaryAmountRaw.trim()) return 0;
    try {
      return parseRupiahInput(salaryAmountRaw);
    } catch {
      return null;
    }
  }, [includeSalary, salaryAmountRaw]);

  const effectiveSalary = parsedSalaryAmount ?? 0;

  const carriedStats = useMemo(() => {
    let carriedR = 0;
    let carriedH = 0;
    let releasedCount = 0;
    let releasedH = 0;
    for (const plan of closingPlans) {
      if (plan.direction !== "expense") continue;
      const action = decisions[plan.id]?.action ?? defaultActionForPlan(plan);
      if (action === "carry") {
        carriedR += plan.amount;
        carriedH += plan.reservedSavings;
      } else {
        releasedCount += 1;
        releasedH += plan.reservedSavings;
      }
    }
    return { carriedR, carriedH, releasedCount, releasedH };
  }, [closingPlans, decisions]);

  const yesterdayA = yesterdaySnap?.A ?? 0;
  const yesterdayS = yesterdaySnap?.S ?? 0;
  const yesterdayD = yesterdaySnap?.D ?? 0;

  const divisible =
    yesterdayA - (carriedStats.carriedR - carriedStats.carriedH);
  const availableTodayActive =
    todaySnap.A +
    effectiveSalary -
    (carriedStats.carriedR - carriedStats.carriedH);
  const maxDeposit = Math.max(
    0,
    Math.min(Math.max(divisible, 0), Math.max(availableTodayActive, 0))
  );

  const parsedDeposit = useMemo(() => {
    if (!depositRaw.trim()) return 0;
    try {
      return parseRupiahInput(depositRaw, { allowZero: true });
    } catch {
      return null;
    }
  }, [depositRaw]);

  const effectiveDeposit =
    parsedDeposit === null ? 0 : Math.min(Math.max(parsedDeposit, 0), maxDeposit);
  const depositExceedsMax =
    parsedDeposit !== null && parsedDeposit > maxDeposit;

  const spare = divisible - effectiveDeposit;
  const newS = todaySnap.S + effectiveSalary;
  const newD = todaySnap.D + effectiveDeposit;
  const newA = newS - newD;
  const closePreview = computeClosePeriodPreview({
    balanceToday: todaySnap.S,
    savingsToday: todaySnap.D,
    salaryAmount: effectiveSalary,
    depositAmount: effectiveDeposit,
    scopeEndExclusive: getActiveScopeEndExclusive(
      todaySnap.active_period.mode,
      todaySnap.active_period.mode === "flexible"
        ? null
        : nextSuggestedStart || defaultNextSuggested || null,
      today
    ),
    closingPlans,
    activeScopePlans,
    decisions,
  });

  if (!canCloseToday) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B051D]">
            Tutup periode
          </h1>
          <p className="mt-1 text-sm text-[#373544]">
            Satu periode baru dimulai pada {startedOn}.
          </p>
        </div>

        <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-4">
          <p className="text-sm text-[#373544] leading-relaxed">
            Periode tidak bisa ditutup dua kali pada hari yang sama. Kamu dapat
            menutup periode ini mulai besok ({addDays(startedOn, 1)}).
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/beranda"
              className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF]"
            >
              Kembali ke beranda
            </Link>
            <Link
              href="/laporan"
              className="min-h-11 px-5 inline-flex items-center justify-center rounded-full border border-[#0B051D] text-sm font-medium text-[#0B051D]"
            >
              Lihat laporan
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const expensePlans = closingPlans.filter((p) => p.direction === "expense");
  const incomePlans = closingPlans.filter((p) => p.direction === "income");
  const hasTodayActivity =
    todaySummary.incomeCount > 0 || todaySummary.expenseCount > 0;
  const depositDisabled = maxDeposit === 0;

  function applyQuickClose() {
    setDecisions(buildDefaultDecisions(closingPlans, today));
    setDepositRaw("0");
    setIncludeSalary(false);
    setQuickCloseNotice(true);
    setError(null);
    confirmSectionRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  function setPlanDecision(planId: string, patch: Partial<DecisionState>) {
    setQuickCloseNotice(false);
    setDecisions((prev) => {
      const current = prev[planId] ?? { action: "carry", newTargetOn: today };
      return { ...prev, [planId]: { ...current, ...patch } };
    });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setVersionConflict(false);

    if (includeSalary && parsedSalaryAmount === null) {
      setError("Masukkan nominal gaji bulat lebih dari Rp0.");
      return;
    }
    if (parsedDeposit === null) {
      setError("Masukkan nominal setoran tabungan yang valid.");
      return;
    }
    if (depositExceedsMax) {
      setError(
        `Setoran melebihi batas maksimal ${formatRupiah(maxDeposit)}.`
      );
      return;
    }

    const allDecisions = closingPlans.map((plan) => {
      const state = decisions[plan.id] ?? {
        action: defaultActionForPlan(plan),
        newTargetOn: today,
      };
      if (state.action === "reschedule") {
        return {
          plan_id: plan.id,
          action: state.action,
          new_target_on: state.newTargetOn || today,
        };
      }
      return {
        plan_id: plan.id,
        action: state.action,
      };
    });

    const salaryPayload = includeSalary
      ? {
          amountRaw: salaryAmountRaw,
          description: salaryDesc.trim() || "Gaji",
          planId: salaryPlanId || null,
        }
      : null;
    const decisionPayload = omitRealizedSalaryPlanDecision(
      allDecisions,
      salaryPayload?.planId
    );

    const fingerprint = JSON.stringify({
      expectedVersion: todaySnap.data_version,
      decisions: decisionPayload,
      depositAmountRaw: String(effectiveDeposit),
      salary: salaryPayload,
      nextSuggestedStart: nextSuggestedStart || null,
      closeOn: today,
    });

    if (!requestIdRef.current || lastFingerprintRef.current !== fingerprint) {
      requestIdRef.current = crypto.randomUUID();
      lastFingerprintRef.current = fingerprint;
    }

    setSubmitting(true);
    try {
      const res = await closePeriodAction({
        requestId: requestIdRef.current,
        expectedVersion: todaySnap.data_version,
        decisions: decisionPayload,
        depositAmountRaw: String(effectiveDeposit),
        salary: salaryPayload,
        nextSuggestedStart:
          todaySnap.active_period.mode === "flexible"
            ? null
            : nextSuggestedStart || null,
        closeOn: today,
      });

      if (!res.ok) {
        if (res.code === "DJ_VERSION_CONFLICT") {
          setVersionConflict(true);
        }
        setError(res.message ?? "Penutupan periode belum berhasil disimpan.");
        setSubmitting(false);
        return;
      }

      router.push("/beranda?notice=period_closed");
      router.refresh();
    } catch {
      setError(
        "Koneksi terputus saat menutup periode. Kirim ulang untuk memeriksa status transaksi."
      );
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-[#615F6D]">
            {PERIOD_MODE_LABELS[todaySnap.active_period.mode]} · mulai{" "}
            {startedOn}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B051D]">
            Tutup periode
          </h1>
        </div>
        <button
          type="button"
          onClick={applyQuickClose}
          className="min-h-11 px-5 inline-flex items-center justify-center rounded-full border border-[#0B051D] bg-[#FFFFFF] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5] cursor-pointer"
        >
          Tutup cepat (tanpa setor)
        </button>
      </div>

      {quickCloseNotice ? (
        <div
          role="status"
          className="rounded-2xl border border-[#E2E2E7] bg-[#F3F3F5] px-4 py-3 text-sm text-[#0B051D]"
        >
          Tutup cepat dipilih: Wajib, Subscription, dan Needs dibawa, Wishes
          dilepas kembali ke daftar, setoran tabungan Rp0. Periksa ringkasan di
          bawah lalu konfirmasi.
        </div>
      ) : null}

      <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[#0B051D]">
            Ringkasan periode sampai kemarin
          </h2>
          <span className="text-xs text-[#615F6D] tabular-nums">
            {startedOn} s.d. {yesterday}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-[#F3F3F5] p-4 min-w-0">
            <p className="text-xs text-[#615F6D]">Saldo akhir (S)</p>
            <p className="mt-1 font-display text-lg font-bold text-[#0B051D] tabular-nums break-words">
              {formatRupiah(yesterdayS)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F3F3F5] p-4 min-w-0">
            <p className="text-xs text-[#615F6D]">Uang dingin (D)</p>
            <p className="mt-1 font-display text-lg font-bold text-[#0B051D] tabular-nums break-words">
              {formatRupiah(yesterdayD)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F3F3F5] p-4 min-w-0 col-span-2 sm:col-span-1">
            <p className="text-xs text-[#615F6D]">Saldo aktif (A)</p>
            <p className="mt-1 font-display text-lg font-bold text-[#0B051D] tabular-nums break-words">
              {formatRupiah(yesterdayA)}
            </p>
          </div>
        </div>

        {closingReport ? (
          <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 border-t border-[#E2E2E7] text-sm tabular-nums">
            <span className="text-[#046234]">
              Masuk: +{formatRupiah(closingReport.totalIncome)} (
              {closingReport.incomeCount})
            </span>
            <span className="text-[#0B051D]">
              Keluar: -{formatRupiah(closingReport.totalExpense)} (
              {closingReport.expenseCount})
            </span>
          </div>
        ) : null}

        {hasTodayActivity ? (
          <div
            role="status"
            className="rounded-2xl border border-[#664600] bg-[#FFFFFF] px-4 py-3 text-sm text-[#664600] space-y-1"
          >
            <p className="font-semibold">
              Transaksi hari ini ({today}) otomatis masuk periode baru
            </p>
            <p className="text-xs tabular-nums">
              {todaySummary.incomeCount} pemasukan (
              {formatRupiah(todaySummary.incomeTotal)}) dan{" "}
              {todaySummary.expenseCount} pengeluaran (
              {formatRupiah(todaySummary.expenseTotal)}). Transaksi ini tidak
              memengaruhi laporan periode lama.
            </p>
          </div>
        ) : null}
      </section>

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B051D]">
              Review rencana terbuka
            </h2>
            <p className="text-sm text-[#615F6D]">
              Hanya item dengan tanggal target sebelum {today} yang perlu
              ditinjau. Jadwal mendatang tetap berjalan sesuai tanggalnya.
            </p>
          </div>

          {closingPlans.length === 0 ? (
            <div className="rounded-2xl bg-[#F3F3F5] p-4 text-sm text-[#373544]">
              Tidak ada rencana atau estimasi terbuka dari periode lama.
            </div>
          ) : (
            <div className="space-y-4">
              {expensePlans.length > 0 ? (
                <ul className="divide-y divide-[#E2E2E7] rounded-2xl border border-[#E2E2E7] overflow-hidden">
                  {expensePlans.map((plan) => {
                    const isFixedCarry =
                      plan.groupKind === "wajib" ||
                      plan.groupKind === "subscription";
                    const state = decisions[plan.id] ?? {
                      action: defaultActionForPlan(plan),
                      newTargetOn: today,
                    };
                    return (
                      <li
                        key={plan.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FFFFFF]"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-sm text-[#0B051D]">
                              {plan.name}
                            </p>
                            <span className="rounded-full bg-[#F3F3F5] px-2.5 py-0.5 text-xs text-[#373544]">
                              {plan.groupKind
                                ? PLAN_GROUP_LABELS[plan.groupKind]
                                : "Rencana"}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#615F6D] tabular-nums">
                            {formatRupiah(plan.amount)} · target{" "}
                            {plan.dueOn ?? plan.targetOn}
                            {plan.reservedSavings > 0
                              ? ` · cadangan uang dingin ${formatRupiah(
                                  plan.reservedSavings
                                )}`
                              : ""}
                          </p>
                        </div>

                        {isFixedCarry ? (
                          <span className="text-xs font-medium text-[#0B051D] bg-[#F3F3F5] rounded-full px-3 py-1.5 shrink-0">
                            Dibawa ke periode baru
                          </span>
                        ) : (
                          <select
                            aria-label={`Keputusan untuk ${plan.name}`}
                            value={state.action}
                            onChange={(e) =>
                              setPlanDecision(plan.id, {
                                action: e.target.value as RolloverAction,
                              })
                            }
                            className="min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 text-sm text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none shrink-0"
                          >
                            {plan.groupKind === "wishes" ? (
                              <>
                                <option value="release">
                                  Lepas ke wishlist (buka cadangan)
                                </option>
                                <option value="carry">
                                  Bawa ke periode baru
                                </option>
                              </>
                            ) : (
                              <>
                                <option value="carry">
                                  Bawa ke periode baru
                                </option>
                                <option value="cancel">Batalkan</option>
                              </>
                            )}
                          </select>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {incomePlans.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#615F6D] uppercase tracking-wide">
                    Estimasi pemasukan belum diterima
                  </p>
                  <ul className="divide-y divide-[#E2E2E7] rounded-2xl border border-[#E2E2E7] overflow-hidden">
                    {incomePlans.map((plan) => {
                      const state = decisions[plan.id] ?? {
                        action: "cancel",
                        newTargetOn: today,
                      };
                      return (
                        <li
                          key={plan.id}
                          className="p-4 flex flex-col gap-3 bg-[#FFFFFF]"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <p className="font-semibold text-sm text-[#0B051D]">
                                {plan.name}
                              </p>
                              <p className="text-xs text-[#615F6D] tabular-nums">
                                +{formatRupiah(plan.amount)} · target{" "}
                                {plan.targetOn}
                              </p>
                            </div>
                            {includeSalary && salaryPlanId === plan.id ? (
                              <span className="rounded-full bg-[#F3F3F5] px-3 py-1.5 text-xs font-medium text-[#0B051D]">
                                Dipakai untuk mencatat gaji
                              </span>
                            ) : (
                              <select
                                aria-label={`Keputusan estimasi ${plan.name}`}
                                value={state.action}
                                onChange={(e) =>
                                  setPlanDecision(plan.id, {
                                    action: e.target.value as RolloverAction,
                                  })
                                }
                                className="min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 text-sm text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
                              >
                                <option value="cancel">Batalkan estimasi</option>
                                <option value="reschedule">
                                  Jadwalkan ulang
                                </option>
                              </select>
                            )}
                          </div>
                          {state.action === "reschedule" && !(includeSalary && salaryPlanId === plan.id) ? (
                            <div className="sm:w-60 space-y-1">
                              <label
                                htmlFor={`reschedule-${plan.id}`}
                                className="block text-xs font-medium text-[#0B051D]"
                              >
                                Tanggal target baru
                              </label>
                              <input
                                id={`reschedule-${plan.id}`}
                                type="date"
                                min={today}
                                value={state.newTargetOn}
                                onChange={(e) =>
                                  setPlanDecision(plan.id, {
                                    newTargetOn: e.target.value,
                                  })
                                }
                                required
                                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 text-sm tabular-nums text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
                              />
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </section>

        <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-[#0B051D]">
              Gaji periode baru (opsional)
            </h2>
            <p className="text-sm text-[#615F6D]">
              Catat gaji yang diterima hari ini ({today}) sekaligus saat membuka
              periode baru.
            </p>
          </div>

          {todaySummary.hasSalaryToday ? (
            <div
              role="status"
              className="rounded-2xl bg-[#F3F3F5] border border-[#E2E2E7] px-4 py-3 text-sm text-[#0B051D] tabular-nums"
            >
              Gaji hari ini sudah tercatat sebesar{" "}
              <strong>{formatRupiah(todaySummary.salaryTodayTotal)}</strong>.
              Jangan catat ulang agar tidak ganda.
            </div>
          ) : null}

          <label className="flex items-center gap-3 min-h-11 cursor-pointer text-sm font-medium text-[#0B051D]">
            <input
              type="checkbox"
              checked={includeSalary}
              onChange={(e) => {
                setQuickCloseNotice(false);
                setIncludeSalary(e.target.checked);
              }}
              className="h-4 w-4 accent-[#0B051D]"
            />
            <span>Catat gaji masuk hari ini</span>
          </label>

          {includeSalary ? (
            <div className="grid gap-4 sm:grid-cols-2 pt-1">
              {openSalaryPlans.length > 0 ? (
                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="close-salary-plan"
                    className="block text-sm font-medium text-[#0B051D]"
                  >
                    Cocokkan estimasi gaji (opsional)
                  </label>
                  <select
                    id="close-salary-plan"
                    value={salaryPlanId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSalaryPlanId(nextId);
                      const chosen = openSalaryPlans.find(
                        (p) => p.id === nextId
                      );
                      if (chosen) {
                        setSalaryAmountRaw(
                          formatRupiahInput(String(chosen.amount))
                        );
                        setSalaryDesc(chosen.name);
                      }
                    }}
                    className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 text-sm text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
                  >
                    <option value="">Tidak dihubungkan</option>
                    {openSalaryPlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatRupiah(p.amount)})
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="close-salary-amount"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Nominal gaji
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#615F6D]">
                    Rp
                  </span>
                  <input
                    id="close-salary-amount"
                    type="text"
                    inputMode="numeric"
                    value={salaryAmountRaw}
                    onChange={(e) =>
                      setSalaryAmountRaw(formatRupiahInput(e.target.value))
                    }
                    placeholder="0"
                    required
                    className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] pl-10 pr-3.5 text-base tabular-nums text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="close-salary-desc"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Catatan
                </label>
                <input
                  id="close-salary-desc"
                  type="text"
                  maxLength={200}
                  value={salaryDesc}
                  onChange={(e) => setSalaryDesc(e.target.value)}
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 text-base text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
                />
              </div>
            </div>
          ) : null}
        </section>

        <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B051D]">
              Bagi sisa periode lama
            </h2>
            <p className="text-sm text-[#615F6D]">
              Sisa yang bisa dibagi dihitung dari posisi kemarin dikurangi
              tanggungan lama yang dibawa ({formatRupiah(carriedStats.carriedR)}
              {carriedStats.carriedH > 0
                ? `, cadangan ${formatRupiah(carriedStats.carriedH)}`
                : ""}
              ).
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-[#F3F3F5] p-4 min-w-0">
              <p className="text-xs text-[#615F6D]">Bisa dibagi</p>
              <p
                className={`mt-1 font-display text-lg font-bold tabular-nums break-words ${
                  divisible < 0 ? "text-[#931414]" : "text-[#0B051D]"
                }`}
              >
                {formatRupiah(divisible)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F3F3F5] p-4 min-w-0">
              <p className="text-xs text-[#615F6D]">Maksimal setor</p>
              <p className="mt-1 font-display text-lg font-bold text-[#0B051D] tabular-nums break-words">
                {formatRupiah(maxDeposit)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F3F3F5] p-4 min-w-0 col-span-2 sm:col-span-1">
              <p className="text-xs text-[#615F6D]">Sisa dibawa (spare)</p>
              <p className="mt-1 font-display text-lg font-bold text-[#0B051D] tabular-nums break-words">
                {formatRupiah(spare)}
              </p>
            </div>
          </div>

          {depositDisabled ? (
            <div
              role="status"
              className="rounded-2xl border border-[#664600] bg-[#FFFFFF] px-4 py-3 text-sm text-[#664600]"
            >
              {divisible <= 0
                ? `Belum ada sisa positif untuk ditabung (${formatRupiah(
                    divisible
                  )}). Kamu tetap bisa menutup periode dengan setoran Rp0.`
                : "Saldo aktif hari ini sudah terpakai sebagian sehingga setoran saat tutup dinonaktifkan. Kamu tetap bisa melanjutkan dengan Rp0."}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQuickCloseNotice(false);
                    setDepositRaw("0");
                  }}
                  className="min-h-11 px-4 rounded-full border border-[#E2E2E7] bg-[#FFFFFF] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5] cursor-pointer"
                >
                  Bawa semua
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuickCloseNotice(false);
                    setDepositRaw(formatRupiahInput(String(maxDeposit)));
                  }}
                  className="min-h-11 px-4 rounded-full border border-[#E2E2E7] bg-[#FFFFFF] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5] cursor-pointer"
                >
                  Tabung semua
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuickCloseNotice(false);
                    const half = Math.floor(maxDeposit / 2);
                    setDepositRaw(formatRupiahInput(String(half)));
                  }}
                  className="min-h-11 px-4 rounded-full border border-[#E2E2E7] bg-[#FFFFFF] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5] cursor-pointer"
                >
                  Bagi 50/50
                </button>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="close-deposit-slider"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Nominal disetor ke uang dingin
                </label>
                <input
                  id="close-deposit-slider"
                  type="range"
                  min={0}
                  max={maxDeposit}
                  step={Math.max(1, Math.min(1000, maxDeposit))}
                  value={effectiveDeposit}
                  onChange={(e) => {
                    setQuickCloseNotice(false);
                    setDepositRaw(formatRupiahInput(e.target.value));
                  }}
                  className="w-full accent-[#0B051D] cursor-pointer"
                />
                <div className="relative sm:w-72">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#615F6D]">
                    Rp
                  </span>
                  <input
                    id="close-deposit-input"
                    aria-label="Nominal setoran tabungan"
                    type="text"
                    inputMode="numeric"
                    value={depositRaw}
                    onChange={(e) => {
                      setQuickCloseNotice(false);
                      setDepositRaw(formatRupiahInput(e.target.value));
                    }}
                    className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] pl-10 pr-3.5 text-base tabular-nums text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
                  />
                </div>
                {depositExceedsMax ? (
                  <p className="text-xs text-[#931414]">
                    Maksimal setoran saat ini {formatRupiah(maxDeposit)}.
                  </p>
                ) : null}
              </div>
            </div>
          )}

          {todaySnap.active_period.mode !== "flexible" ? (
            <div className="pt-4 border-t border-[#E2E2E7] space-y-1.5 sm:w-72">
              <label
                htmlFor="close-next-suggested"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Jadwal periode berikutnya
              </label>
              <input
                id="close-next-suggested"
                type="date"
                min={addDays(today, 1)}
                value={nextSuggestedStart}
                onChange={(e) => setNextSuggestedStart(e.target.value)}
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 text-sm tabular-nums text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              />
              <p className="text-xs text-[#615F6D]">
                Estimasi mencakup rencana hingga sehari sebelum tanggal ini.
                Periode tetap aktif sampai kamu menutupnya.
              </p>
            </div>
          ) : null}
        </section>

        <section
          ref={confirmSectionRef}
          className="rounded-[32px] bg-[#0B051D] text-[#FFFFFF] p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold">
              Pratinjau periode baru ({today})
            </h2>
            <span className="text-xs text-[#C4C3CA] tabular-nums">
              {carriedStats.releasedCount > 0
                ? `${carriedStats.releasedCount} rencana dilepas`
                : "Tanpa item dilepas"}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
            <div className="rounded-2xl bg-[#1D192A] p-3.5 min-w-0">
              <p className="text-xs text-[#C4C3CA]">Saldo baru</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums break-words">
                {formatRupiah(newS)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#1D192A] p-3.5 min-w-0">
              <p className="text-xs text-[#C4C3CA]">Uang dingin</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums break-words">
                {formatRupiah(newD)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#1D192A] p-3.5 min-w-0">
              <p className="text-xs text-[#C4C3CA]">Saldo aktif</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums break-words">
                {formatRupiah(newA)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#1D192A] p-3.5 min-w-0">
              <p className="text-xs text-[#C4C3CA]">Total rencana periode baru</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums break-words">
                {formatRupiah(closePreview.carriedR)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#1D192A] p-3.5 min-w-0">
              <p className="text-xs text-[#C4C3CA]">Uang bebas awal</p>
              <p
                className={`mt-1 font-display text-lg font-bold tabular-nums break-words ${
                  closePreview.newF < 0 ? "text-[#FFA8CD]" : "text-[#FFFFFF]"
                }`}
              >
                {formatRupiah(closePreview.newF)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#1D192A] p-3.5 min-w-0">
              <p className="text-xs text-[#C4C3CA]">Tabungan tersedia</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums break-words">
                {formatRupiah(closePreview.newT)}
              </p>
            </div>
          </div>

          <p className="text-xs text-[#C4C3CA] leading-relaxed">
            Periode lama berakhir pada {yesterday}. Sisa uang otomatis terbawa
            tanpa dicatat lagi sebagai pemasukan. Total rencana sudah mencakup
            tanggungan lama yang kamu bawa.
          </p>

          {error ? (
            <div
              role="alert"
              className="rounded-2xl border border-[#FFA8CD] bg-[#1D192A] p-4 text-sm text-[#FFFFFF] space-y-3"
            >
              <p>{error}</p>
              {versionConflict ? (
                <button
                  type="button"
                  onClick={() => {
                    setVersionConflict(false);
                    setError(null);
                    router.refresh();
                  }}
                  className="min-h-11 px-4 rounded-full bg-[#FFFFFF] text-sm font-medium text-[#0B051D] cursor-pointer"
                >
                  Muat ulang data terbaru
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-1">
            <Link
              href="/beranda"
              className="sm:w-1/3 min-h-11 px-5 inline-flex items-center justify-center rounded-full border border-[#FFFFFF] text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A]"
            >
              Kembali
            </Link>
            <button
              type="submit"
              disabled={submitting || depositExceedsMax}
              className="flex-1 min-h-11 px-6 inline-flex items-center justify-center rounded-full bg-[#FFA8CD] text-base font-medium text-[#0B051D] hover:bg-[#FFD0E2] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? "Menutup periode..." : "Konfirmasi tutup periode"}
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
