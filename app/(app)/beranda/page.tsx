import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireOnboardedUser } from "@/lib/auth/session";
import { formatRupiah } from "@/lib/finance/currency";
import { classifyDueStatus, getInclusiveEndDate } from "@/lib/finance/dates";
import { sortPlansByPriority } from "@/lib/finance/plans";
import {
  INCOME_SOURCE_LABELS,
  PERIOD_MODE_LABELS,
  type Direction,
  type IncomeSource,
  type PlanRecord,
} from "@/lib/finance/types";
import { rpcGetFinancialPosition } from "@/lib/supabase/rpc";
import { createClient } from "@/lib/supabase/server";
import BerandaLoading from "./loading";

export const metadata: Metadata = {
  title: "Beranda",
};

async function BerandaContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { profile } = await requireOnboardedUser();
  const params = await searchParams;
  const notice = Array.isArray(params.notice) ? params.notice[0] : params.notice;

  const supabase = await createClient();
  const [posResult, recentTxResult, catResult, duePlanResult] =
    await Promise.all([
      rpcGetFinancialPosition(supabase),
      supabase
        .from("transactions")
        .select("id, direction, amount, occurred_on, source, category_id, description")
        .is("voided_at", null)
        .order("occurred_on", { ascending: false })
        .order("id", { ascending: false })
        .limit(5),
      supabase.from("categories").select("id, name, archived_at"),
      supabase
        .from("plans")
        .select("id, direction, name, amount, target_on, due_on, status, group_kind, reserved_savings")
        .eq("status", "open")
        .eq("direction", "expense")
        .not("due_on", "is", null)
        .order("due_on", { ascending: true })
        .limit(10),
    ]);

  if (!posResult.ok) {
    return (
      <div className="rounded-[32px] border border-[#931414] bg-[#FFFFFF] p-6 space-y-3">
        <h1 className="font-display text-2xl font-bold text-[#0B051D]">
          Ringkasan saldo belum bisa dimuat
        </h1>
        <p className="text-sm text-[#931414]">{posResult.error.message}</p>
        <Link
          href="/beranda"
          className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF]"
        >
          Coba muat ulang
        </Link>
      </div>
    );
  }

  const snap = posResult.data;
  const isDeficit = snap.F < 0;
  const scopeInclusiveEnd = getInclusiveEndDate(snap.scope_end_exclusive);
  const periodReminderDue =
    snap.active_period.suggested_next_start !== null &&
    snap.as_of >= snap.active_period.suggested_next_start;

  const categoryMap = new Map(
    (catResult.data ?? []).map((c) => [
      c.id as string,
      `${c.name as string}${c.archived_at ? " (diarsipkan)" : ""}`,
    ])
  );

  const recentTxs = recentTxResult.data ?? [];
  const upcomingPlans: PlanRecord[] = sortPlansByPriority(
    (duePlanResult.data ?? []).map((row) => ({
      id: row.id as string,
      direction: row.direction as Direction,
      name: row.name as string,
      amount: Number(row.amount),
      targetOn: row.target_on as string,
      dueOn: (row.due_on as string | null) ?? null,
      status: "open",
      groupKind: (row.group_kind as PlanRecord["groupKind"]) ?? null,
      reservedSavings: Number(row.reserved_savings),
    })),
    snap.as_of
  ).slice(0, 5);

  return (
    <div className="space-y-8">
      {notice === "password_updated" ? (
        <div
          role="status"
          className="rounded-2xl bg-[#F3F3F5] border border-[#E2E2E7] px-4 py-3 text-sm text-[#0B051D]"
        >
          Kata sandi baru sudah tersimpan.
        </div>
      ) : null}

      {notice === "period_closed" ? (
        <div
          role="status"
          className="rounded-2xl bg-[#F3F3F5] border border-[#E2E2E7] px-4 py-3 text-sm text-[#0B051D]"
        >
          Periode baru sudah dimulai. Sisa periode sebelumnya terbawa lewat
          saldo kumulatif.
        </div>
      ) : null}

      {periodReminderDue ? (
        <div
          role="status"
          className="rounded-2xl border border-[#664600] bg-[#FFFFFF] px-4 py-3 text-sm text-[#664600] flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            Jadwal periode berikutnya ({snap.active_period.suggested_next_start})
            sudah tiba. Periode tetap aktif sampai kamu menutupnya.
          </span>
          <Link
            href="/periode/tutup"
            className="font-medium underline underline-offset-4"
          >
            Tutup periode
          </Link>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-[#615F6D]">
            Halo, {profile.display_name}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B051D]">
            Periode aktif
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm text-[#373544] tabular-nums">
          <span>
            <span>{PERIOD_MODE_LABELS[snap.active_period.mode]}</span>
            <span className="mx-2 text-[#615F6D]">/</span>
            <span>
              {snap.active_period.started_on} s.d. {scopeInclusiveEnd}
            </span>
          </span>
          <Link
            href="/periode/tutup"
            className="min-h-11 px-5 inline-flex items-center justify-center rounded-full border border-[#E2E2E7] bg-[#FFFFFF] text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5] transition-colors"
          >
            Tutup periode
          </Link>
        </div>
      </div>

      <section className="rounded-[32px] bg-[#0B051D] text-[#FFFFFF] p-6 sm:p-8 lg:p-10 space-y-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm sm:text-base text-[#E2E2E7]">Sisa uang bebas (F)</p>
          <span
            className={`inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              isDeficit
                ? "bg-[#FFD0E2] text-[#0B051D]"
                : "bg-[#1D192A] text-[#FFFFFF] border border-[#373544]"
            }`}
          >
            {isDeficit ? "Defisit" : "Tersedia untuk rencana"}
          </span>
        </div>

        <p className="font-display text-4xl sm:text-5xl font-bold tracking-tight tabular-nums break-words">
          {formatRupiah(snap.F)}
        </p>

        <p className="text-sm text-[#E2E2E7] leading-relaxed max-w-2xl">
          {isDeficit
            ? `Kurang ${formatRupiah(Math.abs(snap.F))}. Ubah rencana atau tinjau tabungan.`
            : "Angka ini belum memperhitungkan biaya hidup harian yang belum kamu catat."}
        </p>

        {snap.open_income_estimates > 0 ? (
          <p className="text-xs text-[#E2E2E7] tabular-nums">
            Proyeksi akhir periode dengan estimasi masuk:{" "}
            <strong className="text-[#FFFFFF]">
              {formatRupiah(snap.current_period_projected_end)}
            </strong>{" "}
            (+{formatRupiah(snap.open_income_estimates)} belum masuk saldo)
          </p>
        ) : null}

        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href="/transaksi?new=expense"
            className="min-h-11 px-6 inline-flex items-center justify-center rounded-full bg-[#FFFFFF] text-[#0B051D] hover:bg-[#F3F3F5] lg:bg-[#FFA8CD] lg:hover:bg-[#FFD0E2] text-sm font-semibold transition-colors"
          >
            Catat keluar
          </Link>
          <Link
            href="/transaksi?new=income"
            className="min-h-11 px-6 inline-flex items-center justify-center rounded-full border border-[#FFFFFF] text-[#FFFFFF] hover:bg-[#1D192A] lg:border-transparent lg:bg-[#FFFFFF] lg:text-[#0B051D] lg:hover:bg-[#F3F3F5] text-sm font-semibold transition-colors"
          >
            Catat masuk
          </Link>
          <Link
            href="/tabungan"
            className="min-h-11 px-6 inline-flex items-center justify-center rounded-full border border-[#373544] bg-[#1D192A] text-sm font-medium text-[#FFFFFF] hover:border-[#E2E2E7] transition-colors"
          >
            Kelola tabungan
          </Link>
          <Link
            href="/laporan"
            className="min-h-11 px-4 inline-flex items-center justify-center rounded-full text-sm font-medium text-[#E2E2E7] hover:text-[#FFFFFF] hover:bg-[#1D192A] transition-colors"
          >
            Laporan
          </Link>
        </div>

        <div className="pt-6 border-t border-[#373544] flex flex-wrap items-center justify-between gap-2 text-xs text-[#C4C3CA] tabular-nums">
          <p>
            Cek silang: {formatRupiah(snap.S)} = {formatRupiah(snap.F)} +{" "}
            {formatRupiah(snap.R)} + {formatRupiah(snap.T)}
          </p>
          <span className="text-[#96959F]">(S = F + R + T)</span>
        </div>
      </section>

      <section
        aria-label="Rincian posisi saldo"
        className="grid grid-cols-2 lg:grid-cols-3 gap-4"
      >
        <div className="rounded-2xl bg-[#F3F3F5] p-5 sm:p-6 min-w-0">
          <p className="text-sm text-[#373544]">Saldo aktual (S)</p>
          <p className="mt-2 font-display text-xl sm:text-2xl font-bold text-[#0B051D] tabular-nums break-words">
            {formatRupiah(snap.S)}
          </p>
        </div>
        <div className="rounded-2xl bg-[#F3F3F5] p-5 sm:p-6 min-w-0">
          <p className="text-sm text-[#373544]">Uang dingin (D)</p>
          <p className="mt-2 font-display text-xl sm:text-2xl font-bold text-[#0B051D] tabular-nums break-words">
            {formatRupiah(snap.D)}
          </p>
        </div>
        <div className="rounded-2xl bg-[#F3F3F5] p-5 sm:p-6 min-w-0">
          <p className="text-sm text-[#373544]">Saldo aktif (A)</p>
          <p className="mt-2 font-display text-xl sm:text-2xl font-bold text-[#0B051D] tabular-nums break-words">
            {formatRupiah(snap.A)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E2E7] bg-[#FFFFFF] p-5 sm:p-6 min-w-0">
          <p className="text-sm text-[#373544]">Rencana terbuka (R)</p>
          <p className="mt-2 font-display text-xl sm:text-2xl font-bold text-[#0B051D] tabular-nums break-words">
            {formatRupiah(snap.R)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E2E7] bg-[#FFFFFF] p-5 sm:p-6 min-w-0">
          <p className="text-sm text-[#373544]">Cadangan uang dingin (H)</p>
          <p className="mt-2 font-display text-xl sm:text-2xl font-bold text-[#0B051D] tabular-nums break-words">
            {formatRupiah(snap.H)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E2E7] bg-[#FFFFFF] p-5 sm:p-6 min-w-0">
          <p className="text-sm text-[#373544]">Tabungan tersedia (T)</p>
          <p className="mt-2 font-display text-xl sm:text-2xl font-bold text-[#0B051D] tabular-nums break-words">
            {formatRupiah(snap.T)}
          </p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 sm:p-7 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-[#0B051D]">
              Jatuh tempo terdekat
            </h2>
            <Link
              href="/rencana"
              className="min-h-11 px-2 inline-flex items-center text-sm font-medium text-[#0B051D] underline underline-offset-4"
            >
              Semua rencana
            </Link>
          </div>

          {upcomingPlans.length === 0 ? (
            <div className="rounded-2xl bg-[#F3F3F5] p-5 text-sm text-[#373544]">
              Belum ada tagihan atau rencana dengan tanggal jatuh tempo.
            </div>
          ) : (
            <ul className="divide-y divide-[#E2E2E7]">
              {upcomingPlans.map((plan) => {
                const due = classifyDueStatus(plan.dueOn, snap.as_of);
                return (
                  <li key={plan.id} className="py-3">
                    <Link
                      href={`/rencana/${plan.id}`}
                      className="flex items-center justify-between gap-3 text-sm group"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0B051D] truncate group-hover:underline underline-offset-4">
                          {plan.name}
                        </p>
                        <p
                          className={`text-xs mt-0.5 ${
                            due.kind === "overdue"
                              ? "text-[#931414] font-medium"
                              : due.kind === "today"
                                ? "text-[#664600] font-medium"
                                : "text-[#615F6D]"
                          }`}
                        >
                          {due.label}
                          {plan.dueOn ? ` (${plan.dueOn})` : ""}
                        </p>
                      </div>
                      <p className="font-bold tabular-nums text-[#0B051D] shrink-0">
                        {formatRupiah(plan.amount)}
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-6 sm:p-7 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-[#0B051D]">
              Transaksi terkini
            </h2>
            <Link
              href="/transaksi"
              className="min-h-11 px-2 inline-flex items-center text-sm font-medium text-[#0B051D] underline underline-offset-4"
            >
              Lihat semua
            </Link>
          </div>

          {recentTxs.length === 0 ? (
            <div className="rounded-2xl bg-[#F3F3F5] p-5 text-sm text-[#373544] space-y-3">
              <p>Belum ada transaksi. Catat uang masuk atau keluar pertamamu.</p>
              <Link
                href="/transaksi?new=expense"
                className="min-h-11 px-5 inline-flex items-center justify-center rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF]"
              >
                Catat sekarang
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-[#E2E2E7]">
              {recentTxs.map((tx) => {
                const label =
                  tx.direction === "income"
                    ? tx.source
                      ? INCOME_SOURCE_LABELS[tx.source as IncomeSource]
                      : "Pemasukan"
                    : categoryMap.get(tx.category_id as string) ?? "Pengeluaran";
                return (
                  <li
                    key={tx.id as string}
                    className="py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0B051D] truncate">
                        {(tx.description as string | null) || label}
                      </p>
                      <p className="text-xs text-[#615F6D] mt-0.5 tabular-nums">
                        {tx.occurred_on as string} · {label}
                      </p>
                    </div>
                    <p
                      className={`font-bold tabular-nums shrink-0 ${
                        tx.direction === "income"
                          ? "text-[#046234]"
                          : "text-[#0B051D]"
                      }`}
                    >
                      {tx.direction === "income" ? "+" : "-"}
                      {formatRupiah(Number(tx.amount))}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export default function BerandaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<BerandaLoading />}>
      <BerandaContent searchParams={searchParams} />
    </Suspense>
  );
}
