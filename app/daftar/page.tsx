import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { SignUpForm } from "@/components/auth/SignUpForm";
import { GoogleSignIn } from "@/components/auth/GoogleSignIn";

export const metadata: Metadata = {
  title: "Daftar",
};

export default function DaftarPage() {
  return (
    <AuthShell
      title="Buat akun DonJuan"
      description="DonJuan adalah proyek pribadi untuk mencatat keuangan. Aplikasi ini tidak memproses pembayaran atau transfer."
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
      <p className="mb-5 text-sm leading-relaxed text-[#373544]">
        DonJuan menyimpan data akun dan catatan keuanganmu di Supabase.
        Sebelum mendaftar, baca{" "}
        <Link className="font-semibold underline underline-offset-4" href="/privasi" target="_blank" rel="noopener noreferrer">
          kebijakan privasi
        </Link>{" "}dan{" "}
        <Link className="font-semibold underline underline-offset-4" href="/ketentuan" target="_blank" rel="noopener noreferrer">
          ketentuan layanan
        </Link>.
      </p>
      <GoogleSignIn />
      <SignUpForm />
    </AuthShell>
  );
}
