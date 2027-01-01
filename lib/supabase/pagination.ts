export const DEFAULT_PAGE_SIZE = 50;

export interface PageResult<T> {
  data: T[] | null;
  error: { message: string } | null;
  count?: number | null;
}

/** Reads every row even when PostgREST returns fewer rows than requested per page. */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize = 1000
): Promise<{ data: T[]; error: { message: string } | null }> {
  const rows: T[] = [];
  let offset = 0;

  while (true) {
    const result = await fetchPage(offset, offset + pageSize - 1);
    if (result.error) return { data: rows, error: result.error };

    const page = result.data ?? [];
    rows.push(...page);
    if (page.length === 0) {
      if (typeof result.count === "number" && rows.length < result.count) {
        return {
          data: rows,
          error: { message: "Pagination ended before the exact row count." },
        };
      }
      return { data: rows, error: null };
    }
    if (typeof result.count === "number" && rows.length >= result.count) {
      return { data: rows.slice(0, result.count), error: null };
    }
    offset += page.length;
  }
}

export function pageOffset(page: number, pageSize = DEFAULT_PAGE_SIZE): number {
  return (Math.max(1, Math.floor(page)) - 1) * pageSize;
}
