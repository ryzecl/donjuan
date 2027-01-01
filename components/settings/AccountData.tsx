"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { deleteAccountAction } from "@/app/actions/delete-account";

function DeleteConfirmation({ email, cancel }: { email: string; cancel: () => void }) {
  const [error, action, pending] = useActionState(deleteAccountAction, "");
  return (
    <form action={action} className="mt-4 space-y-4 rounded-2xl border border-[#931414] p-4">
      <p className="break-words">
        Akun <strong>{email}</strong> dan seluruh catatan DonJuan kamu akan dihapus
        permanen dari sistem aktif. Akun Google dan uang di rekeningmu tetap utuh.
      </p>
      <p>Unduh salinan data dulu jika masih diperlukan. Demi keamanan, konfirmasi dalam 10 menit sejak login terakhir.</p>
      <input type="hidden" name="account" value={email} />
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="acknowledge" value="yes" required className="size-5 shrink-0" />
        Saya paham tindakan ini tidak bisa dibatalkan.
      </label>
      <label className="block">
        Ketik <strong>HAPUS</strong> untuk mengonfirmasi
        <input name="confirmation" required pattern="HAPUS" autoComplete="off"
          className="mt-2 block min-h-11 w-full rounded-2xl border border-[#767484] px-4 text-base" />
      </label>
      {error && <p role="alert" className="text-[#931414]">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={pending} onClick={cancel} className="min-h-11 rounded-full border px-5">Batal</button>
        <button type="submit" disabled={pending} className="min-h-11 rounded-full bg-[#931414] px-5 font-medium text-white disabled:opacity-60">
          {pending ? "Menghapus…" : "Hapus akun permanen"}
        </button>
      </div>
    </form>
  );
}

export function AccountData({ email, canDelete }: { email: string; canDelete: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [message, setMessage] = useState("");

  async function download() {
    setDownloading(true);
    setMessage("");
    try {
      const response = await fetch("/api/akun/ekspor", { cache: "no-store" });
      if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
        setMessage(response.status === 401 ? "Masuk kembali untuk mengunduh data." : "Data belum bisa diunduh. Coba lagi.");
        return;
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = "donjuan-data.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      setMessage("Unduhan dimulai. Simpan file di tempat yang aman.");
    } catch {
      setMessage("Unduhan terputus. Periksa koneksi lalu coba lagi.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section className="rounded-[32px] border border-[#E2E2E7] p-5 text-sm leading-relaxed sm:p-6">
      <h2 className="font-display text-lg font-bold">Data dan akun</h2>
      <p className="mt-2">Unduh profil dan catatan keuanganmu dalam format JSON. File ini berisi informasi pribadi.</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="button" disabled={downloading} onClick={download} className="min-h-11 rounded-full border px-5 font-medium disabled:opacity-60">
          {downloading ? "Menyiapkan file…" : "Unduh data saya"}
        </button>
        {canDelete ? (
          <button type="button" aria-expanded={confirming} onClick={() => setConfirming(!confirming)}
            className="min-h-11 font-medium text-[#931414] underline underline-offset-4">
            Hapus akun
          </button>
        ) : (
          <Link href="/privasi#kontak" className="inline-flex min-h-11 items-center underline underline-offset-4">Minta penghapusan akun</Link>
        )}
      </div>
      {message && <p role="status" className="mt-2">{message}</p>}
      {confirming && <DeleteConfirmation email={email} cancel={() => setConfirming(false)} />}
    </section>
  );
}
