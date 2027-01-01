import { describe, expect, test } from "bun:test";
import { fetchAllPages, pageOffset } from "@/lib/supabase/pagination";

describe("Supabase pagination helpers", () => {
  test("does not silently accept an incomplete set when the API stops early", async () => {
    const result = await fetchAllPages(async (from) => ({
      data: from === 0 ? [1, 2] : [],
      count: 3,
      error: null,
    }));
    expect(result.error).not.toBeNull();
  });

  test("keeps all 1,825 analytics rows across the API limit", async () => {
    const rows = Array.from({ length: 1825 }, (_, index) => index);
    const result = await fetchAllPages(async (from, to) => ({
      data: rows.slice(from, to + 1),
      count: rows.length,
      error: null,
    }));
    expect(result.error).toBeNull();
    expect(result.data).toEqual(rows);
  });

  test("continues when the server caps each response below the requested page size", async () => {
    const rows = Array.from({ length: 43 }, (_, id) => id);
    const requestedOffsets: number[] = [];
    const result = await fetchAllPages(async (from, to) => {
      requestedOffsets.push(from);
      return { data: rows.slice(from, Math.min(to + 1, from + 7)), error: null };
    }, 1000);

    expect(result).toEqual({ data: rows, error: null });
    expect(requestedOffsets).toEqual([0, 7, 14, 21, 28, 35, 42, 43]);
  });

  test("returns an error instead of treating a partial result as complete", async () => {
    const result = await fetchAllPages(async (from) =>
      from === 0
        ? { data: [1, 2], error: null }
        : { data: null, error: { message: "unavailable" } }
    );

    expect(result).toEqual({ data: [1, 2], error: { message: "unavailable" } });
  });

  test("uses exact count to avoid an out-of-range request after a full final page", async () => {
    const requestedOffsets: number[] = [];
    const result = await fetchAllPages(async (from) => {
      requestedOffsets.push(from);
      return { data: [from, from + 1], count: 4, error: null };
    }, 2);

    expect(result.data).toEqual([0, 1, 2, 3]);
    expect(requestedOffsets).toEqual([0, 2]);
  });

  test("calculates one-based page offsets", () => {
    expect(pageOffset(1, 50)).toBe(0);
    expect(pageOffset(3, 50)).toBe(100);
    expect(pageOffset(0, 50)).toBe(0);
  });
});
