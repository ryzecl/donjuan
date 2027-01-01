import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { SignInForm } from "@/components/auth/SignInForm";
import { sanitizeNextPath } from "@/lib/auth/routes";

export const metadata: Metadata = {
  title: "Masuk",
};

async function SignInContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  const rawNotice = Array.isArray(params.notice) ? params.notice[0] : params.notice;

  const initialError =
    rawError === "link_expired"
      ? "Tautan verifikasi sudah kedaluwarsa atau tidak valid. Masuk atau minta tautan baru."
      : undefined;

  const initialNotice =
    rawNotice === "signed_out"
      ? "Kamu sudah keluar dari akun."
      : undefined;

  return (
    <SignInForm
      nextPath={sanitizeNextPath(rawNext, "/beranda")}
      initialNotice={initialNotice}
      initialError={initialError}
    />
  );
}

export default function MasukPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <AuthShell
      title="Masuk ke DonJuan"
      description="Lanjutkan pencatatan saldo, tabungan, dan rencanamu."
      footer={
        <p className="text-center">
          Belum punya akun?{" "}
          <Link
            href="/daftar"
            className="font-medium text-[#0B051D] underline underline-offset-4"
          >
            Daftar sekarang
          </Link>
        </p>
      }
    >
      <Suspense
        fallback={
          <div className="space-y-4 py-2 text-sm text-[#615F6D]">
            Memuat formulir masuk...
          </div>
        }
      >
        <SignInContent searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
