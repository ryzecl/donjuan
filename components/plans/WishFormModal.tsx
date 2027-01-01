"use client";

import { dialogFocus } from "@/components/app/dialogFocus";

import { useEffect, useState, useTransition } from "react";
import { saveWishAction } from "@/app/actions/wishes";
import type { CategoryOption } from "./SettlePlanModal";

export interface EditableWishData {
  id: string;
  name: string;
  categoryId: string;
  estimatedAmount: number;
  note: string | null;
}

export function WishFormModal({
  editWish,
  categories,
  expectedVersion,
  onClose,
  onSuccess,
}: {
  editWish?: EditableWishData | null;
  categories: CategoryOption[];
  expectedVersion?: number;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const isEdit = Boolean(editWish);
  const activeCategories = categories.filter((c) => !c.archivedAt);
  const [requestId] = useState(() => crypto.randomUUID());
  const [name, setName] = useState(editWish?.name ?? "");
  const [categoryId, setCategoryId] = useState(
    editWish?.categoryId ?? activeCategories[0]?.id ?? categories[0]?.id ?? ""
  );
  const [estimatedAmountRaw, setEstimatedAmountRaw] = useState(
    editWish ? String(editWish.estimatedAmount) : ""
  );
  const [note, setNote] = useState(editWish?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await saveWishAction({
        requestId,
        wishId: editWish?.id ?? null,
        name,
        categoryId,
        estimatedAmountRaw,
        note: note || null,
        expectedVersion: expectedVersion ?? null,
      });

      if (!res.ok) {
        setError(res.message ?? "Wish belum berhasil disimpan.");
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
        aria-labelledby="wish-form-title"
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-[32px] sm:rounded-[32px] bg-[#FFFFFF] border border-[#E2E2E7] p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="wish-form-title"
              className="font-display text-xl font-bold text-[#0B051D]"
            >
              {isEdit ? "Ubah wish" : "Tambah wish"}
            </h2>
            <p className="text-sm text-[#615F6D]">
              Keinginan di daftar ini belum memotong uang bebas sampai kamu
              masukkan ke periode aktif.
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="wish-name"
              className="block text-sm font-medium text-[#0B051D]"
            >
              Nama barang atau keinginan
            </label>
            <input
              id="wish-name"
              type="text"
              maxLength={100}
              placeholder="Contoh: Sepatu lari"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="wish-amount"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Estimasi harga (Rp)
              </label>
              <input
                id="wish-amount"
                type="text"
                inputMode="numeric"
                placeholder="Contoh: 750000"
                value={estimatedAmountRaw}
                onChange={(e) => setEstimatedAmountRaw(e.target.value)}
                className="w-full min-h-11 rounded-2xl border border-[#767484] bg-[#FFFFFF] px-4 text-sm text-[#0B051D] tabular-nums focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="wish-category"
                className="block text-sm font-medium text-[#0B051D]"
              >
                Kategori
              </label>
              <select
                id="wish-category"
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

          <div className="space-y-1.5">
            <label
              htmlFor="wish-note"
              className="block text-sm font-medium text-[#0B051D]"
            >
              Catatan (opsional)
            </label>
            <textarea
              id="wish-note"
              rows={2}
              maxLength={240}
              placeholder="Contoh: Tunggu diskon akhir bulan"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-2xl border border-[#767484] bg-[#FFFFFF] p-3 text-sm text-[#0B051D] focus:outline-none focus:border-[#0B051D] focus-visible:ring-2 focus-visible:ring-[#7B57D8]"
            />
          </div>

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
              {isPending ? "Menyimpan..." : isEdit ? "Simpan perubahan" : "Simpan wish"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
