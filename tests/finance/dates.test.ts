import { describe, expect, it } from "bun:test";
import {
  addMonthsClamped,
  classifyDueStatus,
  computeNextPeriodStart,
  getActiveScopeEndExclusive,
  isDateInRange,
  isValidIsoDate,
} from "@/lib/finance/dates";
import { QA_FIXTURE_B5 } from "../fixtures/qa-fixtures";

describe("dates & period schedule (QA B5–B9)", () => {
  it("preserves anchor day 31 across short February and leap years (B5)", () => {
    for (const anchorCase of QA_FIXTURE_B5) {
      expect(addMonthsClamped(anchorCase.startDate, 0, 31)).toBe(
        anchorCase.expectedSequence[0]
      );
      expect(addMonthsClamped(anchorCase.startDate, 1, 31)).toBe(
        anchorCase.expectedSequence[1]
      );
      expect(addMonthsClamped(anchorCase.startDate, 2, 31)).toBe(
        anchorCase.expectedSequence[2]
      );
    }
    expect(isValidIsoDate("2027-02-29")).toBe(false);
    expect(isValidIsoDate("2028-02-29")).toBe(true);
  });

  it("steps from the superseded month when salary arrives early (B6)", () => {
    expect(computeNextPeriodStart("payday", 25, "2027-02-23", "2027-02-25")).toBe(
      "2027-03-25"
    );
    expect(computeNextPeriodStart("calendar", null, "2027-02-10")).toBe(
      "2027-03-01"
    );
    expect(computeNextPeriodStart("flexible", null, "2027-02-10")).toBeNull();
  });

  it("extends active scope safely without auto-reset (B7, B8)", () => {
    expect(getActiveScopeEndExclusive("payday", "2027-02-25", "2027-02-27")).toBe(
      "2027-02-28"
    );
    expect(getActiveScopeEndExclusive("flexible", null, "2027-12-31")).toBe(
      "2028-01-01"
    );
  });

  it("handles inclusive-start exclusive-end ranges cleanly (B9)", () => {
    expect(isDateInRange("2027-01-31", "2027-01-25", "2027-02-25")).toBe(true);
    expect(isDateInRange("2027-02-24", "2027-01-25", "2027-02-25")).toBe(true);
    expect(isDateInRange("2027-02-25", "2027-01-25", "2027-02-25")).toBe(false);
    expect(isDateInRange("2027-02-25", "2027-02-01", "2027-03-01")).toBe(true);
  });

  it("never marks undated items as overdue", () => {
    expect(classifyDueStatus(null, "2027-02-25").kind).toBe("none");
    expect(classifyDueStatus("2027-02-23", "2027-02-25")).toEqual({
      kind: "overdue",
      daysDiff: -2,
      label: "Terlambat 2 hari",
    });
    expect(classifyDueStatus("2027-02-25", "2027-02-25").kind).toBe("today");
    expect(classifyDueStatus("2027-02-26", "2027-02-25").kind).toBe("tomorrow");
    expect(classifyDueStatus("2027-03-01", "2027-02-25")).toEqual({
      kind: "upcoming",
      daysDiff: 4,
      label: "4 hari lagi",
    });
  });
});
