import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { SignInForm } from "@/components/auth/SignInForm";
import { GoogleSignIn } from "@/components/auth/GoogleSignIn";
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
      : rawError === "google"
        ? "Login Google dibatalkan atau gagal. Coba lagi atau masuk dengan email."
        : undefined;

  const initialNotice =
    rawNotice === "signed_out"
      ? "Kamu sudah keluar dari akun."
      : rawNotice === "deleted" ? "Akun dan catatan DonJuan kamu sudah dihapus dari sistem aktif." : undefined;

  const nextPath = sanitizeNextPath(rawNext, "/beranda");
  return (
    <>
      <GoogleSignIn nextPath={nextPath} />
      <SignInForm nextPath={nextPath} initialNotice={initialNotice} initialError={initialError} />
      <p className="mt-4 text-sm leading-relaxed text-[#373544]">
        {process.env.NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED === "true" &&
          "Pertama kali pakai Google? DonJuan akan membuat akun jika kamu belum punya. "}
        <Link href="/privasi" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">
          Kebijakan privasi
        </Link>{" "}dan{" "}
        <Link href="/ketentuan" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">
          ketentuan layanan
        </Link>
      </p>
    </>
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
