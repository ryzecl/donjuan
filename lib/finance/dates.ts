import { DEFAULT_TIMEZONE, type DueStatus, type PeriodMode } from "./types";

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function toUtcDate(iso: string): Date {
  const match = ISO_DATE_RE.exec(iso);
  if (!match) {
    throw new Error(`Tanggal tidak valid: ${iso}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Tanggal kalender tidak valid: ${iso}`);
  }
  return date;
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function getLocalToday(
  timezone: string = DEFAULT_TIMEZONE,
  now: Date = new Date()
): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function addDays(iso: string, days: number): string {
  const date = toUtcDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return formatUtcDate(date);
}

export function daysBetween(startIso: string, endIso: string): number {
  const msPerDay = 86_400_000;
  return Math.round(
    (toUtcDate(endIso).getTime() - toUtcDate(startIso).getTime()) / msPerDay
  );
}

export function firstDayOfMonth(iso: string): string {
  const date = toUtcDate(iso);
  return formatUtcDate(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)));
}

export function firstDayOfNextMonth(iso: string): string {
  const date = toUtcDate(iso);
  return formatUtcDate(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)));
}

export function addMonthsClamped(
  baseIso: string,
  months: number,
  anchorDay?: number
): string {
  const base = toUtcDate(baseIso);
  const desiredDay = anchorDay ?? base.getUTCDate();
  const totalMonths = base.getUTCFullYear() * 12 + base.getUTCMonth() + months;
  const year = Math.floor(totalMonths / 12);
  const month0 = ((totalMonths % 12) + 12) % 12;
  const day = Math.min(Math.max(desiredDay, 1), daysInMonth(year, month0 + 1));
  return formatUtcDate(new Date(Date.UTC(year, month0, day)));
}

/**
 * Mirrors private.compute_next_period_start in PostgreSQL.
 * Early payday closes step from the superseded schedule month (e.g. Feb 23 replacing Feb 25 -> Mar 25).
 */
export function computeNextPeriodStart(
  mode: PeriodMode,
  anchorDay: number | null,
  startedOn: string,
  previousSuggested: string | null = null
): string | null {
  if (mode === "flexible") {
    return null;
  }
  if (mode === "calendar") {
    return firstDayOfNextMonth(startedOn);
  }
  if (!anchorDay || anchorDay < 1 || anchorDay > 31) {
    throw new Error("Tanggal gajian harus antara 1 sampai 31.");
  }

  let baseMonth: string;
  let offset: number;
  if (previousSuggested && previousSuggested > startedOn) {
    baseMonth = firstDayOfMonth(previousSuggested);
    offset = 1;
  } else {
    baseMonth = firstDayOfMonth(startedOn);
    offset = 0;
  }

  while (true) {
    const candidate = addMonthsClamped(baseMonth, offset, anchorDay);
    if (candidate > startedOn) {
      return candidate;
    }
    offset += 1;
  }
}

export function getActiveScopeEndExclusive(
  mode: PeriodMode,
  suggestedNextStart: string | null,
  todayIso: string
): string {
  if (mode === "flexible") {
    return firstDayOfNextMonth(todayIso);
  }
  const tomorrow = addDays(todayIso, 1);
  if (!suggestedNextStart || suggestedNextStart < tomorrow) {
    return tomorrow;
  }
  return suggestedNextStart;
}

export function getInclusiveEndDate(endExclusiveIso: string): string {
  return addDays(endExclusiveIso, -1);
}

export function isDateInRange(
  dateIso: string,
  startInclusiveIso: string,
  endExclusiveIso: string
): boolean {
  return dateIso >= startInclusiveIso && dateIso < endExclusiveIso;
}

export function classifyDueStatus(dueOn: string | null, todayIso: string): DueStatus {
  if (!dueOn) {
    return { kind: "none", daysDiff: null, label: "Tanpa tanggal pasti" };
  }
  const diff = daysBetween(todayIso, dueOn);
  if (diff < 0) {
    return {
      kind: "overdue",
      daysDiff: diff,
      label: `Terlambat ${Math.abs(diff)} hari`,
    };
  }
  if (diff === 0) {
    return { kind: "today", daysDiff: 0, label: "Hari ini" };
  }
  if (diff === 1) {
    return { kind: "tomorrow", daysDiff: 1, label: "Besok" };
  }
  return { kind: "upcoming", daysDiff: diff, label: `${diff} hari lagi` };
}
