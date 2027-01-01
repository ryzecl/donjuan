import { describe, expect, it } from "bun:test";
import {
  computeActualReport,
  computeBalancePosition,
  validateManualSavingsMove,
} from "@/lib/finance/engine";

describe("Stage 3 internal savings & transaction isolation (QA C6)", () => {
  it("keeps S unchanged and report income/expense zero on manual deposit and withdrawal", () => {
    const savingsEntries = [
      {
        id: "s1",
        kind: "deposit" as const,
        amount: 100_000,
        occurredOn: "2027-02-02",
        reason: "manual" as const,
      },
      {
        id: "s2",
        kind: "withdrawal" as const,
        amount: 40_000,
        occurredOn: "2027-02-03",
        reason: "manual" as const,
      },
    ];

    const pos = computeBalancePosition({
      openingBalance: 1_000_000,
      openingSavings: 200_000,
      transactions: [],
      savingsEntries,
      plans: [],
      scopeEndExclusive: "2027-03-01",
    });
    expect(pos.S).toBe(1_000_000);
    expect(pos.D).toBe(260_000);
    expect(pos.A).toBe(740_000);

    const report = computeActualReport({
      openingBalance: 1_000_000,
      openingSavings: 200_000,
      transactions: [],
      savingsEntries,
      categoryNames: {},
      rangeStart: "2027-02-01",
      rangeEndExclusive: "2027-03-01",
    });
    expect(report.totalIncome).toBe(0);
    expect(report.totalExpense).toBe(0);
    expect(report.netSavingsChange).toBe(60_000);
  });

  it("blocks deposits when F is negative and withdrawals above T", () => {
    const pos = { S: 500_000, D: 300_000, A: 200_000, R: 250_000, H: 100_000, F: -50_000, T: 200_000 };
    expect(validateManualSavingsMove({ kind: "deposit", amount: 10_000, position: pos })).toEqual({
      ok: false,
      maxAllowed: 0,
      reason: "Setoran melebihi sisa uang bebas (F).",
    });
    expect(validateManualSavingsMove({ kind: "withdrawal", amount: 250_000, position: pos })).toEqual({
      ok: false,
      maxAllowed: 200_000,
      reason: "Penarikan melebihi tabungan yang tersedia (T).",
    });
  });
});
