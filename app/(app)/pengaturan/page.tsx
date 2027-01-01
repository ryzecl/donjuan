import type { Metadata } from "next";
import { Suspense } from "react";
import {
  SettingsClient,
  type CategoryItem,
} from "@/components/settings/SettingsClient";
import { requireOnboardedUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Pengaturan",
};

async function PengaturanContent() {
  const { user, profile } = await requireOnboardedUser();
  const supabase = await createClient();

  const { data: categoryRows } = await supabase
    .from("categories")
    .select("id, name, is_default, archived_at")
    .order("name", { ascending: true });

  const categories: CategoryItem[] = (categoryRows ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    isDefault: Boolean(row.is_default),
    archivedAt: (row.archived_at as string | null) ?? null,
  }));

  return (
    <SettingsClient
      canDelete={Boolean(process.env.SUPABASE_SECRET_KEY && user.email)}
      email={user.email ?? ""}
      initialProfile={{
        displayName: profile.display_name,
        timezone: profile.timezone,
        periodMode: profile.period_mode,
        anchorDay: profile.anchor_day,
        trackingStart: profile.tracking_start,
        dataVersion: profile.data_version,
      }}
      categories={categories}
    />
  );
}

export default function PengaturanPage() {
  return (
    <Suspense
      fallback={
        <div className="py-6 text-sm text-[#615F6D]">Memuat pengaturan...</div>
      }
    >
      <PengaturanContent />
    </Suspense>
  );
}
