import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";
import { getUserProfile, requireUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Mulai setup",
};

async function OnboardingContent() {
  const user = await requireUser();
  const profile = await getUserProfile(user.id);

  if (profile) {
    redirect("/beranda");
  }

  const emailPrefix = user.email?.split("@")[0] ?? "";
  return <OnboardingWizard defaultName={emailPrefix} />;
}

export default function MulaiPage() {
  return (
    <div className="min-h-dvh bg-[#FFFFFF] text-[#0B051D] flex flex-col">
      <header className="h-16 border-b border-[#E2E2E7] px-4 sm:px-6 flex items-center justify-between">
        <span className="font-display text-2xl font-bold tracking-tight">
          donjuan<span className="text-[#FFA8CD]">.</span>
        </span>
        <span className="text-sm text-[#615F6D]">Setup awal</span>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-lg rounded-[32px] bg-[#FFFFFF] border border-[#E2E2E7] p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B051D]">
              Siapkan dompet pertamamu
            </h1>
            <p className="mt-2 text-sm sm:text-base text-[#373544] leading-relaxed">
              Isi saldo hari ini dan pilih cara mengatur periode. Bisa diubah
              kapan saja di pengaturan.
            </p>
          </div>
          <Suspense
            fallback={
              <div className="py-4 text-sm text-[#615F6D]">
                Memuat setup awal...
              </div>
            }
          >
            <OnboardingContent />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
