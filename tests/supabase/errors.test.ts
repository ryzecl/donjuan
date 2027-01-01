import { describe, expect, it } from "bun:test";
import { parseSupabaseError } from "@/lib/supabase/errors";

describe("parseSupabaseError", () => {
  it("maps known DJ_* codes and formats conflict_date safely", () => {
    const err = parseSupabaseError({
      message: "DJ_HISTORY_CONFLICT",
      details: JSON.stringify({ conflict_date: "2027-02-10" }),
    });
    expect(err.code).toBe("DJ_HISTORY_CONFLICT");
    expect(err.message).toContain("2027-02-10");
  });

  it("maps duplicate and privilege errors without exposing raw SQL", () => {
    expect(parseSupabaseError({ code: "23505", message: "duplicate key..." }).code).toBe(
      "DJ_DUPLICATE"
    );
    expect(parseSupabaseError({ code: "42501", message: "permission denied" }).code).toBe(
      "DJ_UNAUTHORIZED"
    );
    const unknown = parseSupabaseError({ message: "SELECT * FROM secret_table" });
    expect(unknown.code).toBe("DJ_UNKNOWN");
    expect(unknown.message).not.toContain("secret_table");
  });
});
