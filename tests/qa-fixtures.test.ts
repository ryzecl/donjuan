import { describe, expect, it } from "bun:test";
import {
  QA_FIXTURE_A,
  QA_FIXTURE_B1,
  QA_FIXTURE_B5,
  type MoneySnapshot,
} from "./fixtures/qa-fixtures";

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function assertSnapshotInvariants(snapshot: MoneySnapshot) {
  for (const [key, value] of Object.entries(snapshot)) {
    expect(Number.isSafeInteger(value), `${key} must be a safe integer`).toBe(
      true
    );
  }
  expect(snapshot.A).toBe(snapshot.S - snapshot.D);
  expect(snapshot.F).toBe(snapshot.A - (snapshot.R - snapshot.H));
  expect(snapshot.T).toBe(snapshot.D - snapshot.H);
  expect(snapshot.S).toBe(snapshot.F + snapshot.R + snapshot.T);
  expect(snapshot.S).toBeGreaterThanOrEqual(snapshot.D);
  expect(snapshot.D).toBeGreaterThanOrEqual(snapshot.H);
  expect(snapshot.H).toBeGreaterThanOrEqual(0);
}

describe("QA Fixture A (rekonsiliasi end-to-end)", () => {
  it("menjaga invarian S = F + R + T dan delta di setiap langkah", () => {
    let S = 0;
    let D = 0;
    let R = 0;
    let H = 0;
    let expenseCount = 0;
    let totalExpense = 0;
    let totalIncome = 0;
    let netSavingsChange = 0;

    for (const [index, step] of QA_FIXTURE_A.steps.entries()) {
      S += step.deltaS;
      D += step.deltaD;
      R += step.deltaR;
      H += step.deltaH;

      const computed: MoneySnapshot = {
        S,
        D,
        A: S - D,
        R,
        H,
        F: S - D - (R - H),
        T: D - H,
      };

      assertSnapshotInvariants(computed);
      expect(computed).toEqual(step.expected);

      if (step.countsAsExpense) {
        expenseCount += 1;
        totalExpense += Math.abs(step.deltaS);
      }
      if (step.countsAsIncome) {
        totalIncome += step.deltaS;
      }
      // Step 0 is opening balance/savings, excluded from period flows.
      if (index > 0) {
        netSavingsChange += step.deltaD;
      }
    }

    expect({
      expenseCount,
      totalExpense,
      totalIncome,
      netSavingsChange,
    }).toEqual(QA_FIXTURE_A.expectedFinalReport);
  });
});

describe("QA Fixture B1 (tutup periode 25 Feb)", () => {
  it("menghitung sisa bisa dibagi, spare, dan posisi periode baru dengan tepat", () => {
    expect(isIsoDate(QA_FIXTURE_B1.previousPositionDate)).toBe(true);
    expect(isIsoDate(QA_FIXTURE_B1.closeDate)).toBe(true);

    const carriedR = QA_FIXTURE_B1.openItems
      .filter((item) => item.decision === "carry")
      .reduce((sum, item) => sum + item.amount, 0);

    const divisible =
      QA_FIXTURE_B1.previousPosition.S -
      QA_FIXTURE_B1.previousPosition.D -
      carriedR;
    const spare = divisible - QA_FIXTURE_B1.depositAmount;

    const newS = QA_FIXTURE_B1.previousPosition.S + QA_FIXTURE_B1.salaryAmount;
    const newD =
      QA_FIXTURE_B1.previousPosition.D + QA_FIXTURE_B1.depositAmount;
    const newH = 0;

    const newPosition: MoneySnapshot = {
      S: newS,
      D: newD,
      A: newS - newD,
      R: carriedR,
      H: newH,
      F: newS - newD - (carriedR - newH),
      T: newD - newH,
    };

    assertSnapshotInvariants(newPosition);
    expect(carriedR).toBe(QA_FIXTURE_B1.expected.carriedR);
    expect(divisible).toBe(QA_FIXTURE_B1.expected.divisible);
    expect(spare).toBe(QA_FIXTURE_B1.expected.spare);
    expect(newPosition).toEqual(QA_FIXTURE_B1.expected.newPosition);
    expect(QA_FIXTURE_B1.expected.incomeCount).toBe(1);
  });
});

describe("QA Fixture B5 (anchor tanggal 31 non-kabisat dan kabisat)", () => {
  it("menjaga anchor 31 tanpa bergeser setelah bulan Februari", () => {
    for (const anchorCase of QA_FIXTURE_B5) {
      expect(anchorCase.anchorDay).toBe(31);
      expect(isIsoDate(anchorCase.startDate)).toBe(true);
      expect(anchorCase.expectedSequence[0]).toBe(anchorCase.startDate);
      for (const date of anchorCase.expectedSequence) {
        expect(isIsoDate(date)).toBe(true);
      }
      expect(anchorCase.expectedSequence[2].endsWith("-03-31")).toBe(true);
    }

    expect(QA_FIXTURE_B5[0].expectedSequence[1]).toBe("2027-02-28");
    expect(QA_FIXTURE_B5[1].expectedSequence[1]).toBe("2028-02-29");
  });
});
