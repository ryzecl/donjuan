"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function QueryFailure({ title }: { title: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <section role="alert" className="rounded-[32px] border border-[#931414] bg-white p-6 space-y-3">
      <h1 className="font-display text-2xl font-bold text-[#0B051D]">{title}</h1>
      <p className="text-sm text-[#373544]">
        Sebagian data gagal dimuat. Coba lagi untuk melihat angka terbaru.
      </p>
      <button
        type="button"
        className="min-h-11 px-5 rounded-full bg-[#0B051D] text-sm font-medium text-white disabled:opacity-60"
        disabled={pending}
        onClick={() => startTransition(() => router.refresh())}
      >
        {pending ? "Memuat ulang…" : "Coba muat ulang"}
      </button>
    </section>
  );
}
