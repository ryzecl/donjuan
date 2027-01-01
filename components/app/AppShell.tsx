"use client";

import {
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  Home,
  LogOut,
  PiggyBank,
  Plus,
  Settings,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { signOutAction } from "@/app/actions/auth";

const DESKTOP_NAV = [
  { href: "/beranda", label: "Beranda", icon: Home },
  { href: "/transaksi", label: "Transaksi", icon: ArrowLeftRight },
  { href: "/rencana", label: "Rencana", icon: CalendarClock },
  { href: "/tabungan", label: "Tabungan", icon: PiggyBank },
  { href: "/laporan", label: "Laporan", icon: BarChart3 },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings },
] as const;

const QUICK_ACTIONS = [
  {
    href: "/transaksi?new=income",
    label: "Uang masuk",
    hint: "Catat gaji, freelance, atau pemasukan lain",
  },
  {
    href: "/transaksi?new=expense",
    label: "Uang keluar",
    hint: "Catat belanja harian atau bayar rencana",
  },
  {
    href: "/rencana?new=plan",
    label: "Rencana",
    hint: "Tambahkan tagihan, subscription, atau needs",
  },
  {
    href: "/rencana?new=wish",
    label: "Wish",
    hint: "Simpan keinginan dan simulasi sebelum beli",
  },
] as const;

export function AppShell({
  displayName,
  children,
}: {
  displayName: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [quickOpen, setQuickOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  const initials = displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "D";

  useEffect(() => {
    if (!quickOpen) return;
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setQuickOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [quickOpen]);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-dvh bg-[#FFFFFF] text-[#0B051D] flex">
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E2E2E7] bg-[#FFFFFF] px-6 py-6">
        <Link
          href="/beranda"
          className="font-display text-2xl font-bold tracking-tight px-2 min-h-11 inline-flex items-center"
        >
          donjuan<span className="text-[#FFA8CD]">.</span>
        </Link>

        <nav aria-label="Navigasi aplikasi" className="mt-8 flex-1 space-y-1.5">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 min-h-11 rounded-full px-4 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#0B051D] text-[#FFFFFF]"
                    : "text-[#373544] hover:bg-[#F3F3F5] hover:text-[#0B051D]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="pt-6 border-t border-[#E2E2E7] space-y-3">
          <div className="flex items-center gap-3 px-2 py-1">
            <span className="h-9 w-9 rounded-full bg-[#F3F3F5] border border-[#E2E2E7] inline-flex items-center justify-center text-xs font-bold text-[#0B051D] shrink-0">
              {initials}
            </span>
            <p className="text-sm font-medium text-[#0B051D] truncate">
              {displayName}
            </p>
          </div>
          <form action={signOutAction}>
            <button
              type="submit"
              className="w-full flex items-center gap-3 min-h-11 rounded-full border border-[#E2E2E7] bg-[#FFFFFF] px-4 text-sm font-medium text-[#373544] hover:bg-[#F3F3F5] hover:text-[#0B051D] transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </form>
        </div>
      </aside>

      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-20 h-14 bg-[#FFFFFF] border-b border-[#E2E2E7] px-4 flex items-center justify-between">
          <Link
            href="/beranda"
            className="font-display text-xl font-bold tracking-tight min-h-11 inline-flex items-center"
          >
            donjuan<span className="text-[#FFA8CD]">.</span>
          </Link>
          <Link
            href="/pengaturan"
            aria-label="Buka pengaturan akun"
            className="h-11 w-11 inline-flex items-center justify-center rounded-full"
          >
            <span className="h-8 w-8 rounded-full bg-[#F3F3F5] border border-[#E2E2E7] inline-flex items-center justify-center text-xs font-bold text-[#0B051D]">
              {initials}
            </span>
          </Link>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-10 py-6 lg:py-10 pb-28 lg:pb-12 max-w-[1600px] w-full mx-auto min-w-0">
          {children}
        </main>
      </div>

      <nav
        aria-label="Navigasi bawah"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FFFFFF] border-t border-[#E2E2E7] px-2 pt-1.5 pb-safe"
      >
        <div className="grid grid-cols-5 items-center max-w-lg mx-auto">
          <Link
            href="/beranda"
            aria-current={isActive("/beranda") ? "page" : undefined}
            className={`min-h-11 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              isActive("/beranda") ? "text-[#0B051D]" : "text-[#615F6D]"
            }`}
          >
            <Home className="h-5 w-5" aria-hidden="true" />
            <span>Beranda</span>
          </Link>
          <Link
            href="/transaksi"
            aria-current={isActive("/transaksi") ? "page" : undefined}
            className={`min-h-11 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              isActive("/transaksi") ? "text-[#0B051D]" : "text-[#615F6D]"
            }`}
          >
            <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
            <span>Transaksi</span>
          </Link>
          <div className="flex justify-center">
            <button
              ref={triggerRef}
              type="button"
              onClick={() => setQuickOpen(true)}
              aria-label="Buka aksi cepat tambah"
              aria-expanded={quickOpen}
              className="h-12 w-12 rounded-full bg-[#FFA8CD] text-[#0B051D] inline-flex items-center justify-center hover:bg-[#FFD0E2] transition-colors cursor-pointer"
            >
              <Plus className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>
          <Link
            href="/rencana"
            aria-current={isActive("/rencana") ? "page" : undefined}
            className={`min-h-11 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              isActive("/rencana") ? "text-[#0B051D]" : "text-[#615F6D]"
            }`}
          >
            <CalendarClock className="h-5 w-5" aria-hidden="true" />
            <span>Rencana</span>
          </Link>
          <Link
            href="/tabungan"
            aria-current={isActive("/tabungan") ? "page" : undefined}
            className={`min-h-11 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              isActive("/tabungan") ? "text-[#0B051D]" : "text-[#615F6D]"
            }`}
          >
            <PiggyBank className="h-5 w-5" aria-hidden="true" />
            <span>Tabungan</span>
          </Link>
        </div>
      </nav>

      {quickOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B051D]/50 p-4"
          onClick={() => {
            setQuickOpen(false);
            triggerRef.current?.focus();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-add-title"
            className="w-full max-w-sm rounded-[32px] bg-[#FFFFFF] border border-[#E2E2E7] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E2E2E7]">
              <h2
                id="quick-add-title"
                className="font-display text-xl font-bold text-[#0B051D]"
              >
                Catat baru
              </h2>
              <button
                ref={closeRef}
                type="button"
                onClick={() => {
                  setQuickOpen(false);
                  triggerRef.current?.focus();
                }}
                aria-label="Tutup dialog"
                className="h-11 w-11 inline-flex items-center justify-center rounded-full hover:bg-[#F3F3F5] text-[#0B051D] cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="pt-4 space-y-2">
              {QUICK_ACTIONS.map((action) => (
                <Link
                  key={action.href}
                  href={action.href}
                  onClick={() => setQuickOpen(false)}
                  className="block rounded-2xl border border-[#E2E2E7] bg-[#FFFFFF] hover:bg-[#F3F3F5] p-3.5 min-h-11 transition-colors"
                >
                  <p className="text-sm font-semibold text-[#0B051D]">
                    {action.label}
                  </p>
                  <p className="text-xs text-[#615F6D] mt-0.5">{action.hint}</p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
