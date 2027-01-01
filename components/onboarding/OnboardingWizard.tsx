"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { completeOnboardingAction } from "@/app/actions/onboarding";
import { formatRupiah, formatRupiahInput, parseRupiahInput } from "@/lib/finance/currency";
import { computeNextPeriodStart, getLocalToday } from "@/lib/finance/dates";
import { PERIOD_MODE_LABELS, type PeriodMode } from "@/lib/finance/types";

const TIMEZONE_OPTIONS = [
  { value: "Asia/Jakarta", label: "WIB (Asia/Jakarta)" },
  { value: "Asia/Makassar", label: "WITA (Asia/Makassar)" },
  { value: "Asia/Jayapura", label: "WIT (Asia/Jayapura)" },
];

export function OnboardingWizard({ defaultName }: { defaultName: string }) {
  const router = useRouter();
  const requestIdRef = useRef<string | null>(null);

  const [step, setStep] = useState<1 | 2>(1);
  const [displayName, setDisplayName] = useState(defaultName);
  const [openingBalanceRaw, setOpeningBalanceRaw] = useState("0");
  const [openingSavingsRaw, setOpeningSavingsRaw] = useState("0");
  const [periodMode, setPeriodMode] = useState<PeriodMode>("calendar");
  const [anchorDay, setAnchorDay] = useState(25);
  const [timezone, setTimezone] = useState("Asia/Jakarta");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const parsedAmounts = useMemo(() => {
    try {
      const balance = parseRupiahInput(openingBalanceRaw || "0", {
        allowZero: true,
      });
      const savings = parseRupiahInput(openingSavingsRaw || "0", {
        allowZero: true,
      });
      return {
        ok: true as const,
        balance,
        savings,
        active: balance - savings,
        exceeds: savings > balance,
      };
    } catch (err) {
      return {
        ok: false as const,
        message: err instanceof Error ? err.message : "Nominal tidak valid.",
      };
    }
  }, [openingBalanceRaw, openingSavingsRaw]);

  const previewDates = useMemo(() => {
    const today = getLocalToday(timezone);
    const nextStart = computeNextPeriodStart(
      periodMode,
      periodMode === "payday" ? anchorDay : null,
      today,
      null
    );
    return { today, nextStart };
  }, [anchorDay, periodMode, timezone]);

  function handleNextStep() {
    setError(null);
    if (displayName.trim().length < 1) {
      setError("Masukkan nama panggilan kamu terlebih dahulu.");
      return;
    }
    if (!parsedAmounts.ok) {
      setError(parsedAmounts.message);
      return;
    }
    if (parsedAmounts.exceeds) {
      setError("Uang dingin awal tidak boleh melebihi saldo saat ini.");
      return;
    }
    setStep(2);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (!requestIdRef.current) {
      requestIdRef.current = crypto.randomUUID();
    }

    setSubmitting(true);
    try {
      const result = await completeOnboardingAction({
        requestId: requestIdRef.current,
        displayName,
        openingBalanceRaw,
        openingSavingsRaw,
        periodMode,
        anchorDay: periodMode === "payday" ? anchorDay : null,
        timezone,
      });

      if (!result.ok) {
        setError(result.message ?? "Pengaturan awal belum berhasil disimpan.");
        setSubmitting(false);
        return;
      }

      router.replace("/beranda");
      router.refresh();
    } catch {
      setError(
        "Koneksi terputus saat menyimpan. Isianmu tetap aman, silakan coba lagi."
      );
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-[#373544]">
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 font-medium ${
            step === 1
              ? "bg-[#0B051D] text-[#FFFFFF]"
              : "bg-[#F3F3F5] text-[#373544]"
          }`}
        >
          1. Saldo awal
        </span>
        <span className="text-[#615F6D]">/</span>
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 font-medium ${
            step === 2
              ? "bg-[#0B051D] text-[#FFFFFF]"
              : "bg-[#F3F3F5] text-[#373544]"
          }`}
        >
          2. Periode
        </span>
      </div>

      {step === 1 ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="displayName"
              className="block text-sm font-medium text-[#0B051D]"
            >
              Nama panggilan
            </label>
            <input
              id="displayName"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Contoh: Adi"
              maxLength={80}
              required
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] placeholder:text-[#615F6D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="openingBalance"
              className="block text-sm font-medium text-[#0B051D]"
            >
              Saldo saat ini (termasuk uang dingin)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#615F6D]">
                Rp
              </span>
              <input
                id="openingBalance"
                type="text"
                inputMode="numeric"
                value={openingBalanceRaw}
                onChange={(e) =>
                  setOpeningBalanceRaw(formatRupiahInput(e.target.value))
                }
                placeholder="0"
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] pl-10 pr-3.5 py-2.5 text-base tabular-nums text-[#0B051D] placeholder:text-[#615F6D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              />
            </div>
            <p className="text-xs text-[#615F6D]">
              Boleh mulai dari Rp0. Saldo ini cukup dicatat sekali.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="openingSavings"
              className="block text-sm font-medium text-[#0B051D]"
            >
              Bagian uang dingin / tabungan awal (opsional)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#615F6D]">
                Rp
              </span>
              <input
                id="openingSavings"
                type="text"
                inputMode="numeric"
                value={openingSavingsRaw}
                onChange={(e) =>
                  setOpeningSavingsRaw(formatRupiahInput(e.target.value))
                }
                placeholder="0"
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] pl-10 pr-3.5 py-2.5 text-base tabular-nums text-[#0B051D] placeholder:text-[#615F6D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-2xl bg-[#F3F3F5] p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[#615F6D]">Saldo aktif awal (A = S - D)</p>
              <p className="mt-0.5 font-display text-xl font-bold text-[#0B051D] tabular-nums">
                {parsedAmounts.ok && !parsedAmounts.exceeds
                  ? formatRupiah(parsedAmounts.active)
                  : "Periksa nominal"}
              </p>
            </div>
            {parsedAmounts.ok && parsedAmounts.exceeds ? (
              <span className="text-xs font-medium text-[#931414]">
                Tabungan melebihi saldo
              </span>
            ) : null}
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-2xl border border-[#931414] bg-[#FFFFFF] p-3 text-sm text-[#931414]"
            >
              {error}
            </div>
          ) : null}

          <button
            type="button"
            onClick={handleNextStep}
            className="w-full min-h-11 rounded-full bg-[#FFA8CD] px-5 py-2.5 text-base font-medium text-[#0B051D] hover:bg-[#FFD0E2] transition-colors cursor-pointer"
          >
            Lanjut pilih periode
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-[#0B051D]">
              Cara kamu memulai periode baru
            </legend>
            <div className="space-y-2 pt-1">
              {(["calendar", "payday", "flexible"] as PeriodMode[]).map(
                (mode) => {
                  const selected = periodMode === mode;
                  const description =
                    mode === "calendar"
                      ? "Mengikuti tanggal 1 setiap bulan."
                      : mode === "payday"
                        ? "Mengikuti tanggal gajian pilihanmu (1 sampai 31)."
                        : "Tidak ada batas terjadwal. Tutup manual kapan saja.";

                  return (
                    <label
                      key={mode}
                      className={`flex items-start gap-3 min-h-11 rounded-2xl border p-3.5 cursor-pointer transition-colors ${
                        selected
                          ? "border-[#0B051D] bg-[#F3F3F5]"
                          : "border-[#767484] bg-[#FFFFFF] hover:bg-[#F3F3F5]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="periodMode"
                        value={mode}
                        checked={selected}
                        onChange={() => setPeriodMode(mode)}
                        className="mt-1 h-4 w-4 accent-[#0B051D]"
                      />
                      <span>
                        <span className="block text-sm font-semibold text-[#0B051D]">
                          {PERIOD_MODE_LABELS[mode]}
                        </span>
                        <span className="block text-xs text-[#373544]">
                          {description}
                        </span>
                      </span>
                    </label>
                  );
                }
              )}
            </div>
          </fieldset>

          {periodMode === "payday" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="anchorDay"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Tanggal gajian
              </label>
              <select
                id="anchorDay"
                value={anchorDay}
                onChange={(e) => setAnchorDay(Number(e.target.value))}
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              >
                {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                  <option key={day} value={day}>
                    Tanggal {day}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="timezone"
              className="block text-sm font-medium text-[#0B051D]"
            >
              Zona waktu
            </label>
            <select
              id="timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-2xl bg-[#F3F3F5] p-4 text-sm text-[#373544] space-y-1">
            <p>
              Mulai pencatatan:{" "}
              <strong className="text-[#0B051D] tabular-nums">
                {previewDates.today}
              </strong>
            </p>
            <p>
              Pengingat periode berikutnya:{" "}
              <strong className="text-[#0B051D] tabular-nums">
                {previewDates.nextStart ?? "Manual (fleksibel)"}
              </strong>
            </p>
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-2xl border border-[#931414] bg-[#FFFFFF] p-3 text-sm text-[#931414]"
            >
              {error}
            </div>
          ) : null}

          <div className="flex flex-col-reverse sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep(1);
              }}
              disabled={submitting}
              className="sm:w-1/3 min-h-11 rounded-full border border-[#0B051D] bg-[#FFFFFF] px-5 py-2.5 text-base font-medium text-[#0B051D] hover:bg-[#F3F3F5] disabled:opacity-60 transition-colors cursor-pointer"
            >
              Kembali
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-11 rounded-full bg-[#FFA8CD] px-5 py-2.5 text-base font-medium text-[#0B051D] hover:bg-[#FFD0E2] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? "Menyimpan..." : "Simpan dan buka beranda"}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
