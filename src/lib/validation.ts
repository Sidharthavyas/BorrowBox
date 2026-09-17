import { daysBetween, parseISODate, todayISO } from "./dates";

export const LIMITS = {
  nameMin: 3,
  nameMax: 60,
  descriptionMax: 500,
  priceMax: 10_000,
  depositMax: 1_00_000,
  messageMax: 300,
  bioMax: 80,
  maxBorrowDays: 30,
  maxPhotos: 5,
  passwordMin: 8,
} as const;

export type Errors<K extends string> = Partial<Record<K, string>>;

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}

export function validateEmail(value: string): string | undefined {
  const v = value.trim();
  if (!v) return "Enter your email address.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return "Enter an email like name@example.com.";
}

/** Indian mobile numbers: 10 digits starting 6–9, optional +91 / 0 prefix. */
export function normalisePhone(value: string): string {
  return value.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, "");
}

export function validatePhone(value: string): string | undefined {
  const v = normalisePhone(value);
  if (!v) return "Enter your mobile number.";
  if (!/^[6-9]\d{9}$/.test(v)) return "Enter a 10-digit Indian mobile number.";
}

export function validatePersonName(value: string): string | undefined {
  const v = value.trim();
  if (v.length < 2) return "Enter your name.";
  if (v.length > 40) return "Keep your name under 40 characters.";
}

export function validateWholeRupees(
  value: string,
  { required, max, requiredMessage }: { required: boolean; max: number; requiredMessage: string },
): string | undefined {
  const v = value.trim();
  if (!v) return required ? requiredMessage : undefined;
  if (!/^\d+$/.test(v)) return "Use whole rupees, like 100.";
  if (Number(v) > max) return `Keep it under ₹${max.toLocaleString("en-IN")}.`;
}

export type DateField = "start" | "end";

export function validateBorrowDates(start: string, end: string): Errors<DateField> {
  const errors: Errors<DateField> = {};
  const s = parseISODate(start);
  const e = parseISODate(end);
  if (!s) errors.start = "Pick a pick-up date.";
  else if (start < todayISO()) errors.start = "Pick-up can't be in the past.";
  if (!e) errors.end = "Pick a return date.";
  else if (s && daysBetween(start, end) === 0) errors.end = "Return date has to be after the pick-up date.";
  else if (s && daysBetween(start, end) > LIMITS.maxBorrowDays)
    errors.end = `You can borrow for up to ${LIMITS.maxBorrowDays} days at a time.`;
  return errors;
}

/** Only allow same-site relative redirects after login. */
export function safeNextPath(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
