import { format, isValid, parseISO } from "date-fns";

/** A real calendar date written as YYYY-MM-DD, so 2026-02-30 isn't one. */
export function isIsoDate(text: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && isValid(parseISO(text));
}

export function formatDate(value: string): string {
  return format(parseISO(value), "MMM d, yyyy");
}

export function formatShortDate(value: string): string {
  return format(parseISO(value), "MMM d");
}

export function formatDateTime(value: string): string {
  return format(parseISO(value), "MMM d, h:mm a");
}

/** Today as a plain date, in the computer's own time zone. */
export function todayIso(now: Date = new Date()): string {
  return format(now, "yyyy-MM-dd");
}
