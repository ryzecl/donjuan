import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/app/AppShell";
import { requireOnboardedUser } from "@/lib/auth/session";

async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const { profile } = await requireOnboardedUser();
  return <AppShell displayName={profile.display_name}>{children}</AppShell>;
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#FFFFFF] text-[#615F6D] flex items-center justify-center px-4 text-sm">
          Memuat ruang kerja DonJuan...
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
