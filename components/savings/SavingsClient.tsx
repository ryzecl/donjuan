"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { moveSavingsAction } from "@/app/actions/savings";
import {
  formatRupiah,
  formatRupiahInput,
  parseRupiahInput,
} from "@/lib/finance/currency";
import { validateManualSavingsMove } from "@/lib/finance/engine";
import type {
  FinancialSnapshot,
  SavingsKind,
  SavingsReason,
} from "@/lib/finance/types";

export interface SavingsHistoryItem {
  id: string;
  kind: SavingsKind;
  amount: number;
  occurredOn: string;
  reason: SavingsReason;
  note: string | null;
}

export interface ReservedWishItem {
  planId: string;
  name: string;
  reservedSavings: number;
}

const REASON_LABELS: Record<SavingsReason, string> = {
  manual: "Manual",
  rollover: "Tutup periode",
  purchase: "Beli wish",
};

export function SavingsClient({
  snapshot,
  trackingStart,
  history,
  totalCount,
  page,
  pageSize,
  reservedWishes,
}: {
  snapshot: FinancialSnapshot;
  trackingStart: string;
  history: SavingsHistoryItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  reservedWishes: ReservedWishItem[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestIdRef = useRef<string | null>(null);
  const lastFpRef = useRef<string>("");

  const [kind, setKind] = useState<SavingsKind>("deposit");
  const [amountRaw, setAmountRaw] = useState("");
  const [occurredOn, setOccurredOn] = useState(snapshot.as_of);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const parsedAmount = useMemo(() => {
    if (!amountRaw.trim()) return null;
    try {
      return parseRupiahInput(amountRaw);
    } catch {
      return null;
    }
  }, [amountRaw]);

  const check = useMemo(() => {
    if (parsedAmount === null) return null;
    return validateManualSavingsMove({
      kind,
      amount: parsedAmount,
      position: snapshot,
    });
  }, [kind, parsedAmount, snapshot]);

  const previewAfter = useMemo(() => {
    if (parsedAmount === null || (check && !check.ok)) return null;
    const delta = kind === "deposit" ? parsedAmount : -parsedAmount;
    return {
      A: snapshot.A - delta,
      D: snapshot.D + delta,
      S: snapshot.S,
    };
  }, [kind, parsedAmount, check, snapshot]);

  const maxAllowed =
    kind === "deposit" ? Math.max(0, snapshot.F) : Math.max(0, snapshot.T);
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  function pageHref(nextPage: number) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextPage <= 1) params.delete("page");
    else params.set("page", String(nextPage));
    const qs = params.toString();
    return qs ? `/tabungan?${qs}` : "/tabungan";
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (parsedAmount === null) {
      setError("Masukkan nominal rupiah bulat lebih dari Rp0.");
      return;
    }
    if (check && !check.ok) {
      setError(check.reason ?? "Nominal melebihi batas yang tersedia.");
      return;
    }

    const fp = JSON.stringify({ kind, amountRaw, occurredOn, note });
    if (!requestIdRef.current || lastFpRef.current !== fp) {
      requestIdRef.current = crypto.randomUUID();
      lastFpRef.current = fp;
    }

    setSubmitting(true);
    try {
      const res = await moveSavingsAction({
        requestId: requestIdRef.current,
        kind,
        amountRaw,
        occurredOn,
        note,
        expectedVersion: snapshot.data_version,
      });

      if (!res.ok) {
        setError(res.message ?? "Pergerakan tabungan belum berhasil disimpan.");
        setSubmitting(false);
        return;
      }

      setAmountRaw("");
      setNote("");
      requestIdRef.current = null;
      lastFpRef.current = "";
      setNotice(
        kind === "deposit"
          ? "Setoran ke uang dingin berhasil dicatat."
          : "Penarikan dari uang dingin berhasil dicatat."
      );
      setSubmitting(false);
      router.refresh();
    } catch {
      setError("Koneksi terputus saat menyimpan. Coba kirim ulang.");
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B051D]">
          Tabungan
        </h1>
        <p className="mt-1 text-sm text-[#373544]">
          Uang dingin terpisah dari saldo aktif. Setor atau tarik manual tidak
          dihitung sebagai pemasukan maupun pengeluaran laporan.
        </p>
      </div>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-[#F3F3F5] p-4 min-w-0">
          <p className="text-xs text-[#615F6D]">Total uang dingin (D)</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#0B051D] tabular-nums break-words">
            {formatRupiah(snapshot.D)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E2E7] bg-[#FFFFFF] p-4 min-w-0">
          <p className="text-xs text-[#615F6D]">Cadangan Wishes (H)</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#0B051D] tabular-nums break-words">
            {formatRupiah(snapshot.H)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E2E7] bg-[#FFFFFF] p-4 min-w-0">
          <p className="text-xs text-[#615F6D]">Tersedia untuk alokasi (T)</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#0B051D] tabular-nums break-words">
            {formatRupiah(snapshot.T)}
          </p>
        </div>
      </section>

      <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-5 sm:p-6 space-y-5">
        <h2 className="font-display text-xl font-bold text-[#0B051D]">
          Pindahkan dana
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-full bg-[#F3F3F5] p-1">
            {(["deposit", "withdrawal"] as SavingsKind[]).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => {
                  setKind(dir);
                  setError(null);
                  setNotice(null);
                }}
                aria-pressed={kind === dir}
                className={`min-h-11 rounded-full text-sm font-medium transition-colors cursor-pointer ${
                  kind === dir
                    ? "bg-[#0B051D] text-[#FFFFFF]"
                    : "text-[#373544] hover:text-[#0B051D]"
                }`}
              >
                {dir === "deposit" ? "Setor" : "Tarik"}
              </button>
            ))}
          </div>

          <p className="text-xs text-[#373544] tabular-nums">
            {kind === "deposit"
              ? `Maksimum setor saat ini: ${formatRupiah(maxAllowed)} (sesuai sisa uang bebas F).`
              : `Maksimum tarik saat ini: ${formatRupiah(maxAllowed)} (tabungan tersedia T).`}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="sav-amount"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Nominal
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-[#615F6D]">
                  Rp
                </span>
                <input
                  id="sav-amount"
                  type="text"
                  inputMode="numeric"
                  value={amountRaw}
                  onChange={(e) =>
                    setAmountRaw(formatRupiahInput(e.target.value))
                  }
                  placeholder="0"
                  required
                  className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] pl-10 pr-3.5 py-2.5 text-base tabular-nums text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="sav-date"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Tanggal
              </label>
              <input
                id="sav-date"
                type="date"
                value={occurredOn}
                min={trackingStart}
                max={snapshot.as_of}
                onChange={(e) => setOccurredOn(e.target.value)}
                required
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base tabular-nums text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sav-note"
              className="block text-sm font-medium text-[#0B051D]"
            >
              Catatan (opsional)
            </label>
            <input
              id="sav-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                kind === "deposit"
                  ? "Contoh: Sisihkan sisa belanja"
                  : "Contoh: Kebutuhan mendadak"
              }
              maxLength={200}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] placeholder:text-[#615F6D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
            />
          </div>

          <div className="rounded-2xl bg-[#F3F3F5] p-4 grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-[#615F6D]">Saldo aktif (A)</p>
              <p className="mt-0.5 font-semibold text-[#0B051D] tabular-nums">
                {formatRupiah(snapshot.A)}
                {previewAfter ? ` → ${formatRupiah(previewAfter.A)}` : ""}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#615F6D]">Uang dingin (D)</p>
              <p className="mt-0.5 font-semibold text-[#0B051D] tabular-nums">
                {formatRupiah(snapshot.D)}
                {previewAfter ? ` → ${formatRupiah(previewAfter.D)}` : ""}
              </p>
            </div>
          </div>

          {check && !check.ok ? (
            <div
              role="alert"
              className="rounded-2xl border border-[#931414] bg-[#FFFFFF] p-3 text-sm text-[#931414]"
            >
              {check.reason}{" "}
              {kind === "withdrawal" && snapshot.H > 0 ? (
                <>
                  Sebesar {formatRupiah(snapshot.H)} sedang dicadangkan untuk
                  Wishes.{" "}
                  <Link href="/rencana" className="underline underline-offset-2">
                    Tinjau di Rencana
                  </Link>
                </>
              ) : null}
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="rounded-2xl border border-[#931414] bg-[#FFFFFF] p-3 text-sm text-[#931414]"
            >
              {error}
            </div>
          ) : null}

          {notice ? (
            <div
              role="status"
              className="rounded-2xl bg-[#F3F3F5] border border-[#E2E2E7] p-3 text-sm text-[#0B051D]"
            >
              {notice}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting || maxAllowed <= 0 || Boolean(check && !check.ok)}
            className="w-full sm:w-auto min-h-11 px-6 rounded-full bg-[#FFA8CD] text-base font-medium text-[#0B051D] hover:bg-[#FFD0E2] disabled:opacity-60 cursor-pointer"
          >
            {submitting
              ? "Menyimpan..."
              : kind === "deposit"
                ? "Simpan setoran"
                : "Simpan penarikan"}
          </button>
        </form>
      </section>

      {reservedWishes.length > 0 ? (
        <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#0B051D]">
              Dicadangkan untuk Wishes
            </h2>
            <Link
              href="/rencana"
              className="min-h-11 inline-flex items-center text-sm font-medium text-[#0B051D] underline underline-offset-4"
            >
              Buka Rencana
            </Link>
          </div>
          <ul className="divide-y divide-[#E2E2E7]">
            {reservedWishes.map((wish) => (
              <li
                key={wish.planId}
                className="py-3 flex items-center justify-between gap-3 text-sm"
              >
                <span className="font-medium text-[#0B051D] truncate">
                  {wish.name}
                </span>
                <span className="font-semibold tabular-nums text-[#0B051D]">
                  {formatRupiah(wish.reservedSavings)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-5 sm:p-6 space-y-3">
        <h2 className="font-display text-xl font-bold text-[#0B051D]">
          Riwayat pergerakan
        </h2>

        {history.length === 0 ? (
          <div className="rounded-2xl bg-[#F3F3F5] p-5 text-sm text-[#373544]">
            Belum ada pergerakan tabungan. Setoran atau penarikan manual akan
            muncul di sini.
          </div>
        ) : (
          <ul className="divide-y divide-[#E2E2E7]">
            {history.map((item) => (
              <li
                key={item.id}
                className="py-3 flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#0B051D] truncate">
                    {item.note || REASON_LABELS[item.reason]}
                  </p>
                  <p className="text-xs text-[#615F6D] mt-0.5 tabular-nums">
                    {item.occurredOn} · {REASON_LABELS[item.reason]}
                  </p>
                </div>
                <p
                  className={`font-bold tabular-nums shrink-0 ${
                    item.kind === "deposit" ? "text-[#046234]" : "text-[#0B051D]"
                  }`}
                >
                  {item.kind === "deposit" ? "+" : "-"}
                  {formatRupiah(item.amount)}
                </p>
              </li>
            ))}
          </ul>
        )}
        {totalCount > 0 ? (
          <nav aria-label="Halaman riwayat tabungan" className="flex flex-wrap items-center justify-between gap-3 text-sm text-[#373544]">
            <p className="tabular-nums">Menampilkan {Math.min((page - 1) * pageSize + 1, totalCount)}–{Math.min(page * pageSize, totalCount)} dari {totalCount} pergerakan</p>
            <div className="flex gap-2">
              {page > 1 ? <a href={pageHref(page - 1)} className="min-h-11 inline-flex items-center rounded-full border border-[#0B051D] px-4 font-medium text-[#0B051D]">Sebelumnya</a> : null}
              {page < pageCount ? <a href={pageHref(page + 1)} className="min-h-11 inline-flex items-center rounded-full bg-[#0B051D] px-4 font-medium text-[#FFFFFF]">Berikutnya</a> : null}
            </div>
          </nav>
        ) : null}
      </section>
    </div>
  );
}
