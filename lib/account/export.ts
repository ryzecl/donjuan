import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages, type PageResult } from "@/lib/supabase/pagination";

const PROFILE_FIELDS =
  "user_id, display_name, timezone, tracking_start, opening_balance, opening_savings, period_mode, anchor_day, data_version, created_at, updated_at";

const USER_TABLES = [
  "periods",
  "categories",
  "schedules",
  "wishes",
  "plans",
  "transactions",
  "savings_entries",
  "forecast_inputs",
] as const;

type UserTable = (typeof USER_TABLES)[number];
type ExportRow = Record<string, unknown>;

export interface AccountExport {
  format: "donjuan-account-export";
  version: 1;
  exported_at: string;
  data_version: number;
  account: {
    email: string | null;
    profile: ExportRow;
  };
  data: Record<UserTable, ExportRow[]>;
}

export class AccountExportError extends Error {
  constructor(
    message: string,
    public readonly code: "not_found" | "read_failed" | "changed_during_export"
  ) {
    super(message);
    this.name = "AccountExportError";
  }
}

/**
 * Reads only user-facing, RLS-protected data. Every collection has a stable
 * created_at/id ordering and fetchAllPages verifies that pagination completed.
 */
export async function createAccountExport(
  supabase: SupabaseClient,
  userId: string,
  email: string | null,
  exportedAt = new Date().toISOString()
): Promise<AccountExport> {
  const readProfile = async (): Promise<ExportRow> => {
    const { data, error } = await supabase
      .from("profiles")
      .select(PROFILE_FIELDS)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new AccountExportError("Could not read account profile.", "read_failed");
    if (!data) throw new AccountExportError("Account profile was not found.", "not_found");
    return data as unknown as ExportRow;
  };

  const initialProfile = await readProfile();
  const dataVersion = Number(initialProfile.data_version);
  const collections = await Promise.all(
    USER_TABLES.map(async (table) => {
      const result = await fetchAllPages<ExportRow>((from, to) =>
        supabase
          .from(table)
          .select("*", { count: "exact" })
          .eq("user_id", userId)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(from, to) as unknown as PromiseLike<PageResult<ExportRow>>
      );
      if (result.error) {
        throw new AccountExportError(`Could not read ${table}.`, "read_failed");
      }
      return [table, result.data] as const;
    })
  );
  const finalProfile = await readProfile();
  if (Number(finalProfile.data_version) !== dataVersion) {
    throw new AccountExportError("Account data changed while the export was being prepared.", "changed_during_export");
  }

  return {
    format: "donjuan-account-export",
    version: 1,
    exported_at: exportedAt,
    data_version: dataVersion,
    account: { email, profile: initialProfile },
    data: Object.fromEntries(collections) as Record<UserTable, ExportRow[]>,
  };
}
