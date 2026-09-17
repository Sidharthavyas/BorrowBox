import "server-only";

const SENSITIVE_KEYS = new Set(["password", "token", "authorization", "cookie", "email", "phone"]);

function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitize);
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? "[REDACTED]" : sanitize(child);
  }
  return out;
}

function write(level: "info" | "warn" | "error", event: string, data?: Record<string, unknown>) {
  const payload = JSON.stringify({
    time: new Date().toISOString(),
    level,
    event,
    ...(data ? (sanitize(data) as Record<string, unknown>) : {}),
  });
  if (level === "error") console.error(payload);
  else if (level === "warn") console.warn(payload);
  else console.info(payload);
}

export const logger = {
  info: (event: string, data?: Record<string, unknown>) => write("info", event, data),
  warn: (event: string, data?: Record<string, unknown>) => write("warn", event, data),
  error: (event: string, data?: Record<string, unknown>) => write("error", event, data),
};
