"use client";

import { Plus, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { formatRupiah } from "@/lib/finance/currency";
import {
  INCOME_SOURCE_LABELS,
  type Direction,
  type FinancialSnapshot,
  type IncomeSource,
} from "@/lib/finance/types";
import {
  TransactionDetailModal,
  type TransactionListItem,
} from "./TransactionDetailModal";
import {
  TransactionFormModal,
  type TxCategoryOption,
  type TxOpenPlanOption,
} from "./TransactionFormModal";

const INCOME_SOURCES = Object.keys(INCOME_SOURCE_LABELS) as IncomeSource[];

export function TransactionsClient({
  snapshot,
  trackingStart,
  items,
  totalCount,
  page,
  pageSize,
  categories,
  openPlans,
  initialFilters,
}: {
  snapshot: FinancialSnapshot;
  trackingStart: string;
  items: TransactionListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  categories: TxCategoryOption[];
  openPlans: TxOpenPlanOption[];
  initialFilters: {
    q: string;
    direction: string;
    category: string;
    source: string;
    from: string;
    to: string;
  };
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [manualFormOpen, setManualFormOpen] = useState(false);
  const [manualFormDirection, setManualFormDirection] =
    useState<Direction>("expense");
  const [selectedItem, setSelectedItem] = useState<TransactionListItem | null>(
    null
  );
  const [notice, setNotice] = useState<string | null>(null);

  const [q, setQ] = useState(initialFilters.q);
  const [direction, setDirection] = useState(initialFilters.direction);
  const [category, setCategory] = useState(initialFilters.category);
  const [source, setSource] = useState(initialFilters.source);
  const [from, setFrom] = useState(initialFilters.from);
  const [to, setTo] = useState(initialFilters.to);

  const newParam = searchParams.get("new");
  const urlFormDirection =
    newParam === "income" || newParam === "expense" ? newParam : null;
  const formOpen = manualFormOpen || urlFormDirection !== null;
  const formDirection: Direction = urlFormDirection ?? manualFormDirection;

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const hasFilters = Boolean(q || direction || category || source || from || to);
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));

  function pageHref(nextPage: number) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextPage <= 1) params.delete("page");
    else params.set("page", String(nextPage));
    const qs = params.toString();
    return qs ? `/transaksi?${qs}` : "/transaksi";
  }

  function applyFilters(event?: React.FormEvent) {
    event?.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (direction) params.set("direction", direction);
    if (category) params.set("category", category);
    if (source) params.set("source", source);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.delete("page");
    const qs = params.toString();
    router.replace(qs ? `/transaksi?${qs}` : "/transaksi");
  }

  function resetFilters() {
    setQ("");
    setDirection("");
    setCategory("");
    setSource("");
    setFrom("");
    setTo("");
    router.replace("/transaksi");
  }

  function closeForm() {
    setManualFormOpen(false);
    const params = new URLSearchParams(searchParams.toString());
    if (params.has("new")) {
      params.delete("new");
      const qs = params.toString();
      router.replace(qs ? `/transaksi?${qs}` : "/transaksi");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B051D]">
            Transaksi
          </h1>
          <p className="mt-1 text-sm text-[#373544]">
            Catat uang masuk, uang keluar, cari, koreksi, atau hapus.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setManualFormDirection("expense");
            setManualFormOpen(true);
            setNotice(null);
          }}
          className="min-h-11 px-5 inline-flex items-center justify-center gap-2 rounded-full bg-[#FFA8CD] text-sm font-medium text-[#0B051D] hover:bg-[#FFD0E2] transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Catat transaksi</span>
        </button>
      </div>

      {notice ? (
        <div
          role="status"
          className="rounded-2xl bg-[#F3F3F5] border border-[#E2E2E7] px-4 py-3 text-sm text-[#0B051D]"
        >
          {notice}
        </div>
      ) : null}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-[#F3F3F5] p-4 min-w-0">
          <p className="text-xs text-[#615F6D]">Saldo aktif (A)</p>
          <p className="mt-1 font-display text-lg sm:text-xl font-bold text-[#0B051D] tabular-nums break-words">
            {formatRupiah(snapshot.A)}
          </p>
        </div>
        <div className="rounded-2xl bg-[#F3F3F5] p-4 min-w-0">
          <p className="text-xs text-[#615F6D]">Sisa uang bebas (F)</p>
          <p className="mt-1 font-display text-lg sm:text-xl font-bold text-[#0B051D] tabular-nums break-words">
            {formatRupiah(snapshot.F)}
          </p>
        </div>
        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-[#E2E2E7] bg-[#FFFFFF] p-4 min-w-0">
          <p className="text-xs text-[#615F6D]">Total transaksi aktif</p>
          <p className="mt-1 font-display text-lg sm:text-xl font-bold text-[#0B051D] tabular-nums">
            {totalCount}
          </p>
        </div>
      </div>

      <form
        onSubmit={applyFilters}
        className="rounded-[24px] border border-[#E2E2E7] bg-[#FFFFFF] p-4 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2 relative">
            <label htmlFor="filter-q" className="sr-only">
              Cari tujuan atau catatan
            </label>
            <Search
              className="pointer-events-none h-4 w-4 text-[#615F6D] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="filter-q"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari tujuan atau catatan..."
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] pl-10 pr-3.5 text-sm text-[#0B051D] placeholder:text-[#615F6D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="filter-dir" className="sr-only">
              Jenis transaksi
            </label>
            <select
              id="filter-dir"
              value={direction}
              onChange={(e) => setDirection(e.target.value)}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3 text-sm text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
            >
              <option value="">Semua jenis</option>
              <option value="expense">Uang keluar</option>
              <option value="income">Uang masuk</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-cat" className="sr-only">
              Kategori
            </label>
            <select
              id="filter-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3 text-sm text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
            >
              <option value="">Semua kategori</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                  {cat.archivedAt ? " (diarsipkan)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-src" className="sr-only">
              Sumber pemasukan
            </label>
            <select
              id="filter-src"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3 text-sm text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
            >
              <option value="">Semua sumber</option>
              {INCOME_SOURCES.map((key) => (
                <option key={key} value={key}>
                  {INCOME_SOURCE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-from" className="sr-only">
              Dari tanggal
            </label>
            <input
              id="filter-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3 text-sm tabular-nums text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="filter-to" className="sr-only">
              Sampai tanggal
            </label>
            <input
              id="filter-to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3 text-sm tabular-nums text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 min-h-11 rounded-full bg-[#0B051D] px-4 text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A] cursor-pointer"
            >
              Terapkan
            </button>
            {hasFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-11 rounded-full border border-[#0B051D] bg-[#FFFFFF] px-4 text-sm font-medium text-[#0B051D] hover:bg-[#F3F3F5] cursor-pointer"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </form>

      <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-4 sm:p-6">
        {items.length === 0 ? (
          <div className="rounded-2xl bg-[#F3F3F5] p-6 text-sm text-[#373544] space-y-3">
            <p>
              {hasFilters
                ? "Tidak ada transaksi yang cocok dengan filter ini."
                : "Belum ada transaksi. Catat uang masuk atau keluar pertamamu."}
            </p>
            {hasFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-11 px-5 rounded-full border border-[#0B051D] bg-[#FFFFFF] text-sm font-medium text-[#0B051D] cursor-pointer"
              >
                Hapus filter
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setManualFormDirection("expense");
                  setManualFormOpen(true);
                }}
                className="min-h-11 px-5 rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF] cursor-pointer"
              >
                Catat transaksi pertama
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#E2E2E7]">
            {items.map((item) => {
              const cat = item.categoryId ? categoryMap.get(item.categoryId) : null;
              const label =
                item.direction === "income"
                  ? item.source
                    ? INCOME_SOURCE_LABELS[item.source]
                    : "Pemasukan"
                  : cat
                    ? `${cat.name}${cat.archivedAt ? " (diarsipkan)" : ""}`
                    : "Pengeluaran";

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedItem(item);
                      setNotice(null);
                    }}
                    className="w-full py-3.5 px-2 -mx-2 rounded-2xl hover:bg-[#F3F3F5] transition-colors flex items-center justify-between gap-3 text-left min-h-11 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B051D] truncate">
                        {item.description || label}
                      </p>
                      <p className="text-xs text-[#615F6D] mt-0.5 tabular-nums">
                        {item.occurredOn} · {label}
                        {item.withdrawalAmount > 0
                          ? ` · Tarik tabungan ${formatRupiah(item.withdrawalAmount)}`
                          : ""}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm sm:text-base font-bold tabular-nums ${
                          item.direction === "income"
                            ? "text-[#046234]"
                            : "text-[#0B051D]"
                        }`}
                      >
                        {item.direction === "income" ? "+" : "-"}
                        {formatRupiah(item.amount)}
                      </p>
                      <p className="text-[11px] text-[#615F6D]">
                        {item.direction === "income" ? "Masuk" : "Keluar"}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {totalCount > 0 ? (
        <nav aria-label="Halaman transaksi" className="flex flex-wrap items-center justify-between gap-3 text-sm text-[#373544]">
          <p className="tabular-nums">
            Menampilkan {Math.min((page - 1) * pageSize + 1, totalCount)}–{Math.min(page * pageSize, totalCount)} dari {totalCount} transaksi
          </p>
          <div className="flex gap-2">
            {page > 1 ? <a href={pageHref(page - 1)} className="min-h-11 inline-flex items-center rounded-full border border-[#0B051D] px-4 font-medium text-[#0B051D]">Sebelumnya</a> : null}
            {page < pageCount ? <a href={pageHref(page + 1)} className="min-h-11 inline-flex items-center rounded-full bg-[#0B051D] px-4 font-medium text-[#FFFFFF]">Berikutnya</a> : null}
          </div>
        </nav>
      ) : null}

      <TransactionFormModal
        key={`${formOpen ? "open" : "closed"}-${formDirection}`}
        open={formOpen}
        initialDirection={formDirection}
        onClose={closeForm}
        onSaved={() => {
          closeForm();
          setNotice("Transaksi berhasil disimpan.");
          router.refresh();
        }}
        snapshot={snapshot}
        trackingStart={trackingStart}
        categories={categories}
        openPlans={openPlans}
      />

      <TransactionDetailModal
        key={selectedItem?.id ?? "none"}
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
        onUpdated={() => {
          setSelectedItem(null);
          setNotice("Perubahan transaksi sudah disimpan.");
          router.refresh();
        }}
        categories={categories}
        trackingStart={trackingStart}
        today={snapshot.as_of}
        activePeriodStart={snapshot.active_period.started_on}
        dataVersion={snapshot.data_version}
      />
    </div>
  );
}
