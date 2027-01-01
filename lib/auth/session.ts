import "server-only";

import type { User } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { PeriodMode } from "@/lib/finance/types";
import { createClient } from "@/lib/supabase/server";

export interface UserProfile {
  user_id: string;
  display_name: string;
  timezone: string;
  tracking_start: string;
  opening_balance: number;
  opening_savings: number;
  period_mode: PeriodMode;
  anchor_day: number | null;
  data_version: number;
}

export async function getAppOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) {
    return configured.replace(/\/$/, "");
  }
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host") ?? "localhost:3000";
  const proto = headerStore.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function getCurrentUser(): Promise<User | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "user_id, display_name, timezone, tracking_start, opening_balance, opening_savings, period_mode, anchor_day, data_version"
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data as UserProfile;
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/masuk");
  }
  return user;
}

export async function requireOnboardedUser(): Promise<{
  user: User;
  profile: UserProfile;
}> {
  const user = await requireUser();
  const profile = await getUserProfile(user.id);
  if (!profile) {
    redirect("/mulai");
  }
  return { user, profile };
}
