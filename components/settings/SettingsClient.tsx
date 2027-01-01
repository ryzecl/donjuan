"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { BugReportLink } from "@/components/DevelopmentNotice";
import { AccountData } from "./AccountData";
import { useRef, useState } from "react";
import { signOutAction } from "@/app/actions/auth";
import {
  archiveCategoryAction,
  saveCategoryAction,
  updateSettingsAction,
} from "@/app/actions/settings";
import { PERIOD_MODE_LABELS, type PeriodMode } from "@/lib/finance/types";

const TIMEZONE_OPTIONS = [
  { value: "Asia/Jakarta", label: "WIB (Asia/Jakarta)" },
  { value: "Asia/Makassar", label: "WITA (Asia/Makassar)" },
  { value: "Asia/Jayapura", label: "WIT (Asia/Jayapura)" },
];

export interface CategoryItem {
  id: string;
  name: string;
  isDefault: boolean;
  archivedAt: string | null;
}

export function SettingsClient({
  email,
  canDelete,
  initialProfile,
  categories,
}: {
  email: string;
  canDelete: boolean;
  initialProfile: {
    displayName: string;
    timezone: string;
    periodMode: PeriodMode;
    anchorDay: number | null;
    trackingStart: string;
    dataVersion: number;
  };
  categories: CategoryItem[];
}) {
  const router = useRouter();
  const profileReqRef = useRef<string | null>(null);

  const [displayName, setDisplayName] = useState(initialProfile.displayName);
  const [timezone, setTimezone] = useState(initialProfile.timezone);
  const [periodMode, setPeriodMode] = useState<PeriodMode>(
    initialProfile.periodMode
  );
  const [anchorDay, setAnchorDay] = useState(initialProfile.anchorDay ?? 25);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  const [newCategoryName, setNewCategoryName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [catBusyId, setCatBusyId] = useState<string | null>(null);
  const [catMsg, setCatMsg] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  const activeCategories = categories.filter((c) => !c.archivedAt);
  const archivedCategories = categories.filter((c) => c.archivedAt);

  async function handleSaveProfile(event: React.FormEvent) {
    event.preventDefault();
    setProfileMsg(null);
    if (!profileReqRef.current) {
      profileReqRef.current = crypto.randomUUID();
    }
    setProfileSaving(true);
    try {
      const res = await updateSettingsAction({
        requestId: profileReqRef.current,
        displayName,
        timezone,
        periodMode,
        anchorDay: periodMode === "payday" ? anchorDay : null,
        expectedVersion: initialProfile.dataVersion,
      });
      if (!res.ok) {
        setProfileMsg({
          kind: "error",
          text: res.message ?? "Pengaturan belum berhasil disimpan.",
        });
        setProfileSaving(false);
        return;
      }
      profileReqRef.current = null;
      setProfileMsg({ kind: "ok", text: "Pengaturan profil dan jadwal tersimpan." });
      setProfileSaving(false);
      router.refresh();
    } catch {
      setProfileMsg({
        kind: "error",
        text: "Koneksi terputus saat menyimpan pengaturan.",
      });
      setProfileSaving(false);
    }
  }

  async function handleAddCategory(event: React.FormEvent) {
    event.preventDefault();
    setCatMsg(null);
    setCatBusyId("new");
    try {
      const res = await saveCategoryAction({
        requestId: crypto.randomUUID(),
        name: newCategoryName,
      });
      if (!res.ok) {
        setCatMsg({
          kind: "error",
          text: res.message ?? "Kategori belum berhasil ditambahkan.",
        });
        setCatBusyId(null);
        return;
      }
      setNewCategoryName("");
      setCatMsg({ kind: "ok", text: "Kategori baru ditambahkan." });
      setCatBusyId(null);
      router.refresh();
    } catch {
      setCatMsg({
        kind: "error",
        text: "Koneksi terputus saat menambahkan kategori.",
      });
      setCatBusyId(null);
    }
  }

  async function handleRenameCategory(id: string) {
    setCatMsg(null);
    setCatBusyId(id);
    try {
      const res = await saveCategoryAction({
        requestId: crypto.randomUUID(),
        categoryId: id,
        name: editingName,
      });
      if (!res.ok) {
        setCatMsg({
          kind: "error",
          text: res.message ?? "Nama kategori belum berhasil diubah.",
        });
        setCatBusyId(null);
        return;
      }
      setEditingId(null);
      setEditingName("");
      setCatMsg({ kind: "ok", text: "Nama kategori diperbarui." });
      setCatBusyId(null);
      router.refresh();
    } catch {
      setCatMsg({
        kind: "error",
        text: "Koneksi terputus saat mengubah kategori.",
      });
      setCatBusyId(null);
    }
  }

  async function handleToggleArchive(id: string, archived: boolean) {
    setCatMsg(null);
    setCatBusyId(id);
    try {
      const res = await archiveCategoryAction({
        requestId: crypto.randomUUID(),
        categoryId: id,
        archived,
      });
      if (!res.ok) {
        setCatMsg({
          kind: "error",
          text: res.message ?? "Status kategori belum berhasil diperbarui.",
        });
        setCatBusyId(null);
        return;
      }
      setCatMsg({
        kind: "ok",
        text: archived
          ? "Kategori diarsipkan. Histori transaksi lama tetap terbaca."
          : "Kategori diaktifkan kembali.",
      });
      setCatBusyId(null);
      router.refresh();
    } catch {
      setCatMsg({
        kind: "error",
        text: "Koneksi terputus saat memperbarui kategori.",
      });
      setCatBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B051D]">
          Pengaturan
        </h1>
        <p className="mt-1 text-sm text-[#373544]">
          Perbarui profil, jadwal periode ke depan, dan kategori transaksi.
        </p>
      </div>

      <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0B051D]">
            Profil & jadwal periode
          </h2>
          <p className="mt-1 text-xs text-[#615F6D]">
            Email akun: {email} · Mulai pencatatan:{" "}
            <span className="tabular-nums">{initialProfile.trackingStart}</span>
          </p>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="set-name"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Nama panggilan
              </label>
              <input
                id="set-name"
                type="text"
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  profileReqRef.current = null;
                }}
                maxLength={80}
                required
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="set-tz"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Zona waktu
              </label>
              <select
                id="set-tz"
                value={timezone}
                onChange={(e) => {
                  setTimezone(e.target.value);
                  profileReqRef.current = null;
                }}
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="set-mode"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Mode periode
              </label>
              <select
                id="set-mode"
                value={periodMode}
                onChange={(e) => {
                  setPeriodMode(e.target.value as PeriodMode);
                  profileReqRef.current = null;
                }}
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-base text-[#0B051D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
              >
                {(["calendar", "payday", "flexible"] as PeriodMode[]).map(
                  (mode) => (
                    <option key={mode} value={mode}>
                      {PERIOD_MODE_LABELS[mode]}
                    </option>
                  )
                )}
              </select>
            </div>

            {periodMode === "payday" ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="set-anchor"
                  className="block text-sm font-medium text-[#0B051D]"
                >
                  Tanggal gajian
                </label>
                <select
                  id="set-anchor"
                  value={anchorDay}
                  onChange={(e) => {
                    setAnchorDay(Number(e.target.value));
                    profileReqRef.current = null;
                  }}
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
          </div>

          <p className="text-xs text-[#615F6D]">
            Perubahan jadwal hanya berlaku ke depan dan tidak mengubah tanggal
            lokal transaksi yang sudah tersimpan.
          </p>

          {profileMsg ? (
            <div
              role={profileMsg.kind === "error" ? "alert" : "status"}
              className={`rounded-2xl p-3 text-sm ${
                profileMsg.kind === "error"
                  ? "border border-[#931414] bg-[#FFFFFF] text-[#931414]"
                  : "border border-[#E2E2E7] bg-[#F3F3F5] text-[#0B051D]"
              }`}
            >
              {profileMsg.text}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={profileSaving}
            className="min-h-11 px-6 rounded-full bg-[#FFA8CD] text-base font-medium text-[#0B051D] hover:bg-[#FFD0E2] disabled:opacity-60 cursor-pointer"
          >
            {profileSaving ? "Menyimpan..." : "Simpan pengaturan"}
          </button>
        </form>
      </section>

      <section className="rounded-[32px] border border-[#E2E2E7] bg-[#FFFFFF] p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0B051D]">
            Kategori transaksi
          </h2>
          <p className="mt-1 text-xs text-[#615F6D]">
            Mengarsipkan kategori tidak menghapus atau mengubah histori
            transaksi lama.
          </p>
        </div>

        <form onSubmit={handleAddCategory} className="flex flex-col sm:flex-row gap-2">
          <label htmlFor="new-cat" className="sr-only">
            Nama kategori baru
          </label>
          <input
            id="new-cat"
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="Tambah kategori baru (misal: Hobi)"
            maxLength={60}
            required
            className="flex-1 min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#0B051D] placeholder:text-[#615F6D] focus:border-2 focus:border-[#0B051D] focus:outline-none"
          />
          <button
            type="submit"
            disabled={catBusyId === "new"}
            className="min-h-11 px-5 rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A] disabled:opacity-60 cursor-pointer"
          >
            {catBusyId === "new" ? "Menambah..." : "Tambah"}
          </button>
        </form>

        {catMsg ? (
          <div
            role={catMsg.kind === "error" ? "alert" : "status"}
            className={`rounded-2xl p-3 text-sm ${
              catMsg.kind === "error"
                ? "border border-[#931414] bg-[#FFFFFF] text-[#931414]"
                : "border border-[#E2E2E7] bg-[#F3F3F5] text-[#0B051D]"
            }`}
          >
            {catMsg.text}
          </div>
        ) : null}

        <ul className="divide-y divide-[#E2E2E7]">
          {activeCategories.map((cat) => (
            <li
              key={cat.id}
              className="py-2.5 flex flex-wrap items-center justify-between gap-2"
            >
              {editingId === cat.id ? (
                <div className="flex-1 flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    maxLength={60}
                    className="flex-1 min-w-[140px] min-h-11 rounded-2xl border border-[#0B051D] px-3 text-sm text-[#0B051D]"
                  />
                  <button
                    type="button"
                    disabled={catBusyId === cat.id}
                    onClick={() => handleRenameCategory(cat.id)}
                    className="min-h-11 px-4 rounded-full bg-[#0B051D] text-xs font-medium text-[#FFFFFF] cursor-pointer"
                  >
                    Simpan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setEditingName("");
                    }}
                    className="min-h-11 px-4 rounded-full border border-[#0B051D] text-xs font-medium text-[#0B051D] cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <>
                  <span className="text-sm font-medium text-[#0B051D]">
                    {cat.name}
                    {cat.isDefault ? (
                      <span className="ml-2 text-xs text-[#615F6D]">
                        (bawaan)
                      </span>
                    ) : null}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(cat.id);
                        setEditingName(cat.name);
                      }}
                      className="min-h-11 px-3 rounded-full border border-[#E2E2E7] hover:bg-[#F3F3F5] text-xs font-medium text-[#0B051D] cursor-pointer"
                    >
                      Ubah
                    </button>
                    <button
                      type="button"
                      disabled={catBusyId === cat.id}
                      onClick={() => handleToggleArchive(cat.id, true)}
                      className="min-h-11 px-3 rounded-full border border-[#E2E2E7] hover:bg-[#F3F3F5] text-xs font-medium text-[#615F6D] cursor-pointer"
                    >
                      Arsipkan
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>

        {archivedCategories.length > 0 ? (
          <div className="pt-4 border-t border-[#E2E2E7] space-y-2">
            <h3 className="text-sm font-semibold text-[#615F6D]">
              Kategori terarsip
            </h3>
            <ul className="divide-y divide-[#E2E2E7]">
              {archivedCategories.map((cat) => (
                <li
                  key={cat.id}
                  className="py-2 flex items-center justify-between gap-2 text-sm"
                >
                  <span className="text-[#615F6D]">{cat.name}</span>
                  <button
                    type="button"
                    disabled={catBusyId === cat.id}
                    onClick={() => handleToggleArchive(cat.id, false)}
                    className="min-h-11 px-3 rounded-full border border-[#0B051D] text-xs font-medium text-[#0B051D] cursor-pointer"
                  >
                    Aktifkan
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <AccountData email={email} canDelete={canDelete} />
      <section className="px-1 text-sm">
        <h2 className="font-display text-lg font-bold">Bantuan</h2>
        <p className="mt-2 text-[#373544]">
          Ceritakan kendalanya lewat website Ferry. Jangan sertakan kata sandi atau data keuangan pribadi.
        </p>
        <div className="flex flex-wrap gap-x-5">
          <BugReportLink />
          <Link href="/privasi" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
            Privasi dan penggunaan
          </Link>
          <Link href="/ketentuan" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Ketentuan layanan</Link>
        </div>
      </section>

      <section className="rounded-[32px] border border-[#E2E2E7] bg-[#F3F3F5] p-5 sm:p-6 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0B051D]">
          Sesi akun
        </h2>
        <p className="text-sm text-[#373544]">
          Keluar dari akun ini pada perangkat yang sedang kamu gunakan.
        </p>
        <form action={signOutAction}>
          <button
            type="submit"
            className="min-h-11 px-6 rounded-full bg-[#0B051D] text-sm font-medium text-[#FFFFFF] hover:bg-[#1D192A] transition-colors cursor-pointer"
          >
            Keluar dari akun
          </button>
        </form>
      </section>
    </div>
  );
}
