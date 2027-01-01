import { describe, expect, test } from "bun:test";
import { AccountExportError, createAccountExport } from "@/lib/account/export";

const TABLES = [
  "periods",
  "categories",
  "schedules",
  "wishes",
  "plans",
  "transactions",
  "savings_entries",
  "forecast_inputs",
];

function fakeSupabase(options: { profileVersions?: number[]; rows?: Record<string, Record<string, unknown>[]> } = {}) {
  const profileVersions = options.profileVersions ?? [7, 7];
  const rows = options.rows ?? {};
  const calls: { table: string; owner?: string; orders: string[]; ranges: [number, number][] }[] = [];
  let profileRead = 0;

  const client = {
    from(table: string) {
      const call = { table, orders: [] as string[], ranges: [] as [number, number][], owner: undefined as string | undefined };
      calls.push(call);
      const query = {
        select() { return query; },
        eq(column: string, value: string) {
          if (column === "user_id") call.owner = value;
          return query;
        },
        order(column: string) {
          call.orders.push(column);
          return query;
        },
        range(from: number, to: number) {
          call.ranges.push([from, to]);
          const data = rows[table] ?? [];
          return Promise.resolve({ data: data.slice(from, to + 1), error: null });
        },
        maybeSingle() {
          const version = profileVersions[Math.min(profileRead++, profileVersions.length - 1)];
          return Promise.resolve({
            data: { user_id: "user-1", display_name: "Mira", data_version: version },
            error: null,
          });
        },
      };
      return query;
    },
  };
  return { client, calls };
}

describe("account JSON export", () => {
  test("includes the user's own profile and all visible collections with stable pagination", async () => {
    const { client, calls } = fakeSupabase({
      rows: { transactions: Array.from({ length: 3 }, (_, id) => ({ id: String(id), amount: id + 1 })) },
    });
    const result = await createAccountExport(client as never, "user-1", "mira@example.invalid", "2027-01-01T00:00:00.000Z");

    expect(result).toMatchObject({
      format: "donjuan-account-export",
      version: 1,
      data_version: 7,
      account: { email: "mira@example.invalid", profile: { user_id: "user-1", display_name: "Mira" } },
    });
    expect(result.data.transactions).toHaveLength(3);
    expect(Object.keys(result.data).sort()).toEqual([...TABLES].sort());
    expect(calls.filter((call) => call.table !== "profiles").every((call) => call.owner === "user-1")).toBe(true);
    expect(calls.find((call) => call.table === "transactions")?.orders).toEqual(["created_at", "id"]);
    expect(calls.filter((call) => call.table === "transactions").flatMap((call) => call.ranges)).toEqual([[0, 999], [3, 1002]]);
  });

  test("rejects a collection read if the profile version changes during export", async () => {
    const { client } = fakeSupabase({ profileVersions: [7, 8] });
    await expect(createAccountExport(client as never, "user-1", null)).rejects.toMatchObject({
      code: "changed_during_export",
    } satisfies Partial<AccountExportError>);
  });
});
