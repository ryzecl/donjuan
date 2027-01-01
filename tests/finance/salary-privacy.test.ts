import { expect, test } from "bun:test";

test("salary drafts stay out of links, query parameters and persistent storage", async () => {
  const sources = await Promise.all([
    "components/transactions/TransactionFormModal.tsx",
    "components/app/SalaryDraft.tsx",
    "app/(app)/periode/tutup/page.tsx",
  ].map(path => Bun.file(path).text()));

  expect(sources[0]).toContain("startClose({");
  expect(sources[1]).toContain('router.push("/periode/tutup")');
  expect(sources.join("\n")).not.toMatch(/salary_(amount|desc|plan)|localStorage|sessionStorage/);
  expect(sources[2]).not.toContain("searchParams");
});
