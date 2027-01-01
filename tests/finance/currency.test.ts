import { describe, expect, it } from "bun:test";
import {
  assertSafeRupiah,
  formatRupiah,
  formatRupiahInput,
  parseBigIntRupiah,
  parseRupiahInput,
} from "@/lib/finance/currency";

describe("currency helpers (QA C1)", () => {
  it("formats positive, zero, negative, and bigint rupiah in Indonesian notation", () => {
    expect(formatRupiah(0)).toBe("Rp0");
    expect(formatRupiah(1_500_000)).toBe("Rp1.500.000");
    expect(formatRupiah(-450_000)).toBe("-Rp450.000");
    expect(formatRupiah(BigInt("900719925474099300"))).toBe(
      "Rp900.719.925.474.099.300"
    );
  });

  it("formats typing input with thousand separators", () => {
    expect(formatRupiahInput("")).toBe("");
    expect(formatRupiahInput("00050000")).toBe("50.000");
    expect(formatRupiahInput("Rp 1234567")).toBe("1.234.567");
  });

  it("allows zero for onboarding setup and rejects invalid inputs", () => {
    expect(parseRupiahInput("0", { allowZero: true })).toBe(0);
    expect(parseRupiahInput("1.500.000")).toBe(1_500_000);
    expect(() => parseRupiahInput("0")).toThrow();
    expect(() => parseRupiahInput("")).toThrow();
    expect(() => parseRupiahInput("-50000")).toThrow();
    expect(() => parseRupiahInput("50000.5")).toThrow();
    expect(() => parseRupiahInput("50000,50")).toThrow();
    expect(() => assertSafeRupiah(123.45)).toThrow();
    expect(() => assertSafeRupiah(-1)).toThrow();
  });

  it("parses very large rupiah values safely as bigint", () => {
    expect(parseBigIntRupiah("90.071.992.547.409.930")).toBe(
      BigInt("90071992547409930")
    );
    expect(() => parseBigIntRupiah("0")).toThrow();
    expect(() => parseBigIntRupiah("-10")).toThrow();
    expect(parseBigIntRupiah("-10", { allowNegative: true })).toBe(BigInt(-10));
  });
});
