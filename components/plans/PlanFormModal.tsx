"use client";

import { dialogFocus } from "@/components/app/dialogFocus";

import { useEffect, useMemo, useState, useTransition } from "react";
import { savePlanAction, saveScheduleAction } from "@/app/actions/plans";
import { formatRupiah, parseRupiahInput } from "@/lib/finance/currency";
import { splitInstallmentAmounts } from "@/lib/finance/plans";
import {
  INCOME_SOURCE_LABELS,
  PLAN_GROUP_LABELS,
  type IncomeSource,
  type PlanGroupKind,
} from "@/lib/finance/types";
import type { CategoryOption } from "./SettlePlanModal";

export type PlanFormMode = "single" | "recurring" | "installment" | "income";

export interface EditablePlanData {
  id: string;
  direction: "income" | "expense";
  name: string;
  amount: number;
  targetOn: string;
  dueOn: string | null;
  groupKind: Exclude<PlanGroupKind, "wishes"> | null;
  source: IncomeSource | null;
  categoryId: string | null;
}

const EXPENSE_GROUPS: Array<Exclude<PlanGroupKind, "wishes">> = [
  "wajib",
  "subscription",
  "needs",
];

const INCOME_SOURCES: IncomeSource[] = [
  "gaji",
  "freelance",
  "uang_saku",
  "hadiah",
  "pengembalian_utang",
  "lainnya",
];

export interface PlanFormPrefill {
  mode?: PlanFormMode;
  name?: string;
  amountRaw?: string;
  intervalMonths?: string;
  categoryId?: string;
  dueOn?: string;
  groupKind?: Exclude<PlanGroupKind, "wishes">;
}

export function PlanFormModal({
  initialMode = "single",
  editPlan,
  prefill,
  categories,
  defaultDate,
  expectedVersion,
  onClose,
  onSuccess,
}: {
  initialMode?: PlanFormMode;
  editPlan?: EditablePlanData | null;
  prefill?: PlanFormPrefill | null;
  categories: CategoryOption[];
  defaultDate: string;
  expectedVersion?: number;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const isEdit = Boolean(editPlan);
  const activeCategories = categories.filter((c) => !c.archivedAt);
  const prefillCategoryValid =
    prefill?.categoryId && categories.some((c) => c.id === prefill.categoryId)
      ? prefill.categoryId
      : null;
  const initialCategory =
    editPlan?.categoryId ??
    prefillCategoryValid ??
    activeCategories[0]?.id ??
    categories[0]?.id ??
    "";

  const [requestId] = useState(() => crypto.randomUUID());
  const [mode, setMode] = useState<PlanFormMode>(
    editPlan
      ? editPlan.direction === "income"
        ? "income"
        : "single"
      : prefill?.mode ?? initialMode
  );
  const [name, setName] = useState(editPlan?.name ?? prefill?.name ?? "");
  const [amountRaw, setAmountRaw] = useState(
    editPlan ? String(editPlan.amount) : prefill?.amountRaw ?? ""
  );
  const [groupKind, setGroupKind] = useState<Exclude<PlanGroupKind, "wishes">>(
    editPlan?.groupKind ?? prefill?.groupKind ?? "wajib"
  );
  const [source, setSource] = useState<IncomeSource>(editPlan?.source ?? "gaji");
  const [categoryId, setCategoryId] = useState(initialCategory);
  const [targetOn, setTargetOn] = useState(
    editPlan?.targetOn ?? prefill?.dueOn ?? defaultDate
  );
  const [dueOn, setDueOn] = useState(
    editPlan?.dueOn ?? prefill?.dueOn ?? defaultDate
  );
  const [intervalMonths, setIntervalMonths] = useState(
    prefill?.intervalMonths ?? "1"
  );
  const [untilOn, setUntilOn] = useState("");
  const [installmentCountRaw, setInstallmentCountRaw] = useState("6");
  const [priorPaidRaw, setPriorPaidRaw] = useState("0");
  const [useCustomAmounts, setUseCustomAmounts] = useState(false);
  const [customAmountsText, setCustomAmountsText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const installmentPreview = useMemo(() => {
    if (mode !== "installment" || useCustomAmounts) return null;
    try {
      const total = parseRupiahInput(amountRaw);
      const count = Number(installmentCountRaw);
      const parts = splitInstallmentAmounts(total, count);
      return {
        regular: parts[0],
        last: parts[parts.length - 1],
        count,
        differs: parts[0] !== parts[parts.length - 1],
      };
    } catch {
      return null;
    }
  }, [mode, useCustomAmounts, amountRaw, installmentCountRaw]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      if (isEdit && editPlan) {
        const res = await savePlanAction({
          requestId,
          planId: editPlan.id,
          direction: editPlan.direction,
          name,
          amountRaw,
          targetOn: editPlan.direction === "expense" && (groupKind === "wajib" || groupKind === "subscription") ? dueOn : targetOn,
          dueOn: editPlan.direction === "expense" && (groupKind === "wajib" || groupKind === "subscription") ? dueOn : null,
          groupKind: editPlan.direction === "expense" ? groupKind : null,
          source: editPlan.direction === "income" ? source : null,
          categoryId: editPlan.direction === "expense" ? categoryId : null,
          expectedVersion: expectedVersion ?? null,
        });
        if (!res.ok) {
          setError(res.message ?? "Perubahan rencana belum berhasil disimpan.");
          return;
        }
        onSuccess?.();
        onClose();
        return;
      }

      if (mode === "single" || mode === "income") {
        const needsDue =
          mode === "single" && (groupKind === "wajib" || groupKind === "subscription");
        const res = await savePlanAction({
          requestId,
          direction: mode === "income" ? "income" : "expense",
          name,
          amountRaw,
          targetOn: needsDue ? dueOn : targetOn,
          dueOn: needsDue ? dueOn : mode === "income" ? targetOn : null,
          groupKind: mode === "income" ? null : groupKind,
          source: mode === "income" ? source : null,
          categoryId: mode === "income" ? null : categoryId,
          expectedVersion: expectedVersion ?? null,
        });
        if (!res.ok) {
          setError(res.message ?? "Rencana belum berhasil disimpan.");
          return;
        }
        onSuccess?.();
        onClose();
        return;
      }

      if (mode === "recurring") {
        const res = await saveScheduleAction({
          requestId,
          name,
          kind: "recurring",
          firstDueOn: dueOn,
          defaultAmountRaw: amountRaw,
          direction: "expense",
          groupKind,
          categoryId,
          intervalMonths: Math.max(1, Number(intervalMonths) || 1),
          untilOn: untilOn || null,
        });
        if (!res.ok) {
          setError(res.message ?? "Jadwal berulang belum berhasil disimpan.");
          return;
        }
        onSuccess?.();
        onClose();
        return;
      }

      const customAmountsRaw = useCustomAmounts
        ? customAmountsText
            .split(/[,;\n]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : null;

      const res = await saveScheduleAction({
        requestId,
        name,
        kind: "installment",
        firstDueOn: dueOn,
        defaultAmountRaw: amountRaw,
        direction: "expense",
        groupKind,
        categoryId,
        intervalMonths: Math.max(1, Number(intervalMonths) || 1),
        totalAmountRaw: amountRaw,
        installmentCount: Number(installmentCountRaw),
        priorPaidCount: Number(priorPaidRaw) || 0,
        customAmountsRaw,
      });

      if (!res.ok) {
        setError(res.message ?? "Cicilan belum berhasil disimpan.");
        return;
      }
      onSuccess?.();
      onClose();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B051D]/50 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogFocus}
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-form-title"
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-[32px] sm:rounded-[32px] bg-[#FFFFFF] border border-[#E2E2E7] p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="plan-form-title"
              className="font-display text-xl font-bold text-[#0B051D]"
            >
              {isEdit ? "Ubah rencana" : "Tambah rencana"}
            </h2>
            <p className="text-sm text-[#615F6D]">
              {isEdit
                ? "Perbarui nominal, nama, atau tanggal rencana."
                : "Pilih jenis rencana sesuai kebutuhanmu."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-full text-sm font-medium text-[#373544] hover:bg-[#F3F3F5]"
            aria-label="Tutup dialog"
          >
            Tutup
          </button>
        </div>

        {!isEdit ? (
          <div className="flex flex-wrap gap-1.5 rounded-2xl bg-[#F3F3F5] p-1.5">
            {(
              [
                ["single", "Sekali"],
                ["recurring", "Berulang"],
                ["installment", "Cicilan"],
                ["income", "Estimasi masuk"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                className={`min-h-11 flex-1 min-w-[96px] rounded-xl px-3 text-xs sm:text-sm font-medium transition-colors ${
                  mode === key
                    ? "bg-[#FFFFFF] text-[#0B051D] border border-[#E2E2E7]"
                    : "text-[#615F6D] hover:text-[#0B051D]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="plan-name"
              className="block text-sm font-medium text-[#0B051D]"
            >
              Nama rencana
            </label>
            <input
              id="plan-name"
              type="text"
              maxLength={100}
              placeholder={
                mode === "income"
                  ? "Contoh: Gaji bulanan"
                  : mode === "installment"
                    ? "Contoh: Cicilan laptop"
                    : "Contoh: Listrik atau Netflix"
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="plan-amount"
              className="block text-sm font-medium text-[#0B051D]"
            >
              {mode === "installment" ? "Total harga cicilan (Rp)" : "Nominal (Rp)"}
            </label>
            <input
              id="plan-amount"
              type="text"
              inputMode="numeric"
              placeholder="Contoh: 250000"
              value={amountRaw}
              onChange={(e) => setAmountRaw(e.target.value)}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
              required
            />
          </div>

          {mode === "income" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="plan-source"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Sumber pemasukan
                </label>
                <select
                  id="plan-source"
                  value={source}
                  onChange={(e) => setSource(e.target.value as IncomeSource)}
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                >
                  {INCOME_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {INCOME_SOURCE_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="plan-target"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Perkiraan tanggal masuk
                </label>
                <input
                  id="plan-target"
                  type="date"
                  value={targetOn}
                  onChange={(e) => setTargetOn(e.target.value)}
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                  required
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="plan-group"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Kelompok
                </label>
                <select
                  id="plan-group"
                  value={groupKind}
                  onChange={(e) =>
                    setGroupKind(e.target.value as Exclude<PlanGroupKind, "wishes">)
                  }
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                >
                  {EXPENSE_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {PLAN_GROUP_LABELS[g]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="plan-category"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Kategori
                </label>
                <select
                  id="plan-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                  required
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.archivedAt ? " (diarsipkan)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {mode !== "income" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="plan-date"
                className="block text-sm font-medium text-[#0B051D]"
              >
                {mode === "single"
                  ? groupKind === "needs"
                    ? "Tanggal target"
                    : "Tanggal jatuh tempo"
                  : "Jatuh tempo pertama"}
              </label>
              <input
                id="plan-date"
                type="date"
                value={mode === "single" && groupKind === "needs" ? targetOn : dueOn}
                onChange={(e) => {
                  if (mode === "single" && groupKind === "needs") {
                    setTargetOn(e.target.value);
                  } else {
                    setDueOn(e.target.value);
                  }
                }}
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                required
              />
            </div>
          ) : null}

          {mode === "recurring" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="plan-interval"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Ulang tiap (bulan)
                </label>
                <input
                  id="plan-interval"
                  type="number"
                  min={1}
                  max={120}
                  value={intervalMonths}
                  onChange={(e) => setIntervalMonths(e.target.value)}
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="plan-until"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Berakhir (opsional)
                </label>
                <input
                  id="plan-until"
                  type="date"
                  value={untilOn}
                  onChange={(e) => setUntilOn(e.target.value)}
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                />
              </div>
            </div>
          ) : null}

          {mode === "installment" ? (
            <div className="space-y-3 rounded-2xl border border-[#E2E2E7] p-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="inst-count"
                    className="block text-sm font-medium text-[#0B051D]"
                  >
                    Tenor (kali)
                  </label>
                  <input
                    id="inst-count"
                    type="number"
                    min={2}
                    max={240}
                    value={installmentCountRaw}
                    onChange={(e) => setInstallmentCountRaw(e.target.value)}
                    className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="inst-prior"
                    className="block text-sm font-medium text-[#0B051D]"
                  >
                    Sudah lunas sebelumnya
                  </label>
                  <input
                    id="inst-prior"
                    type="number"
                    min={0}
                    max={239}
                    value={priorPaidRaw}
                    onChange={(e) => setPriorPaidRaw(e.target.value)}
                    className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                  />
                </div>
              </div>

              {installmentPreview ? (
                <p className="text-xs text-[#373544] tabular-nums">
                  {installmentPreview.differs
                    ? `Pratinjau: ${installmentPreview.count - 1}x ${formatRupiah(
                        installmentPreview.regular
                      )}, cicilan terakhir ${formatRupiah(installmentPreview.last)}.`
                    : `Pratinjau: ${installmentPreview.count}x ${formatRupiah(
                        installmentPreview.regular
                      )}.`}
                </p>
              ) : null}

              <label className="flex items-center gap-2 text-sm text-[#0B051D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCustomAmounts}
                  onChange={(e) => setUseCustomAmounts(e.target.checked)}
                  className="h-4 w-4 accent-[#0B051D]"
                />
                <span>Atur nominal khusus per cicilan</span>
              </label>

              {useCustomAmounts ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="inst-custom"
                    className="block text-xs text-[#615F6D]"
                  >
                    Pisahkan dengan koma atau baris baru (jumlah harus sama persis
                    dengan total).
                  </label>
                  <textarea
                    id="inst-custom"
                    rows={3}
                    value={customAmountsText}
                    onChange={(e) => setCustomAmountsText(e.target.value)}
                    placeholder="Contoh: 500000, 500000, 500000"
                    className="w-full rounded-2xl border border-[#767484] bg-[#FFFFFF] p-3 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="text-sm text-[#931414]">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-5 inline-flex items-center justify-center rounded-full border border-[#E2E2E7] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="min-h-11 px-6 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A] disabled:opacity-60"
            >
              {isPending
                ? "Menyimpan..."
                : isEdit
                  ? "Simpan perubahan"
                  : "Simpan rencana"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
