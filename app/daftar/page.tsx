import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { SignUpForm } from "@/components/auth/SignUpForm";

export const metadata: Metadata = {
  title: "Daftar",
};

export default function DaftarPage() {
  return (
    <AuthShell
      title="Buat akun DonJuan"
      description="Mulai catat satu dompetmu agar tahu sisa uang bebas sebelum belanja."
      footer={
        <p className="text-center">
          Sudah punya akun?{" "}
          <Link
            href="/masuk"
            className="font-medium text-[#0B051D] underline underline-offset-4"
          >
            Masuk di sini
          </Link>
        </p>
      }
    >
      <SignUpForm />
    </AuthShell>
  );
}
