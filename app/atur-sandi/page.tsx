import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Atur kata sandi baru",
};

async function ResetPasswordContent() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div className="space-y-4">
        <div
          role="alert"
          className="rounded-2xl border border-[#931414] bg-[#FFFFFF] p-4 text-sm text-[#931414] leading-relaxed"
        >
          Tautan pemulihan tidak ditemukan atau sudah kedaluwarsa. Minta tautan baru dari halaman lupa kata sandi.
        </div>
        <Link
          href="/lupa-sandi"
          className="w-full min-h-11 inline-flex items-center justify-center rounded-full bg-[#FFA8CD] px-5 py-2.5 text-base font-medium text-[#0B051D] hover:bg-[#FFD0E2] transition-colors"
        >
          Minta tautan baru
        </Link>
      </div>
    );
  }

  return <ResetPasswordForm />;
}

export default function AturSandiPage() {
  return (
    <AuthShell
      title="Atur kata sandi baru"
      description="Gunakan kata sandi baru minimal 8 karakter untuk mengamankan akunmu."
      footer={
        <p className="text-center">
          <Link
            href="/masuk"
            className="font-medium text-[#0B051D] underline underline-offset-4"
          >
            Kembali ke halaman masuk
          </Link>
        </p>
      }
    >
      <Suspense
        fallback={
          <div className="py-2 text-sm text-[#615F6D]">
            Memeriksa tautan pemulihan...
          </div>
        }
      >
        <ResetPasswordContent />
      </Suspense>
    </AuthShell>
  );
}
