import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export const metadata: Metadata = {
  title: "Lupa kata sandi",
};

async function ForgotPasswordContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  const initialError =
    rawError === "link_expired"
      ? "Tautan pemulihan sudah kedaluwarsa. Masukkan email kamu untuk meminta tautan baru."
      : undefined;

  return <ForgotPasswordForm initialError={initialError} />;
}

export default function LupaSandiPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <AuthShell
      title="Pulihkan kata sandi"
      description="Masukkan email akun kamu. Kami akan mengirim tautan untuk mengatur ulang sandi."
      footer={
        <p className="text-center">
          Ingat kata sandimu?{" "}
          <Link
            href="/masuk"
            className="font-medium text-[#0B051D] underline underline-offset-4"
          >
            Kembali ke masuk
          </Link>
        </p>
      }
    >
      <Suspense
        fallback={
          <div className="py-2 text-sm text-[#615F6D]">
            Memuat formulir pemulihan...
          </div>
        }
      >
        <ForgotPasswordContent searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
