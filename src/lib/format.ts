const inrFormatter = new Intl.NumberFormat("en-IN");

/** ₹1,500 style Indian rupee formatting. */
export function inr(value: number): string {
  return `₹${inrFormatter.format(Number.isFinite(value) ? value : 0)}`;
}

export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((w) => w[0] ?? "")
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

const AVATAR_COLORS = ["#B8F23D", "#E3E4DA", "#F2DDA4", "#C9E4F5", "#F5C9C9", "#D8CFF0", "#CFEFD8"];

/** Stable pastel per person, matching the prototype. */
export function avatarColor(seed: string): string {
  const s = String(seed);
  return AVATAR_COLORS[(s.charCodeAt(0) + s.length) % AVATAR_COLORS.length];
}

export function plural(count: number, word: string, pluralWord = `${word}s`): string {
  return `${count} ${count === 1 ? word : pluralWord}`;
}

export function uid(prefix: string): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}${random}`;
}

/** Display a short "Oct 2025" member-since label. */
export function monthYear(date: Date): string {
  return date.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

export function timeOfDay(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

export function relativeTime(timestamp: number, now = Date.now()): string {
  const mins = Math.round((now - timestamp) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}
