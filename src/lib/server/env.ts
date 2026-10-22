import "server-only";

function required(name: string, developmentFallback?: string): string {
  const value = process.env[name]?.trim();
  if (value) return value;
  if (process.env.NODE_ENV !== "production" && developmentFallback) return developmentFallback;
  throw new Error(`Missing required environment variable: ${name}`);
}

function normalizeUrl(value?: string): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    return new URL(candidate).origin;
  } catch {
    return undefined;
  }
}

function resolvedSiteUrl(): string {
  return (
    normalizeUrl(process.env.NEXT_PUBLIC_SITE_URL) ??
    normalizeUrl(process.env.BETTER_AUTH_URL) ??
    normalizeUrl(process.env.VERCEL_PROJECT_PRODUCTION_URL) ??
    normalizeUrl(process.env.VERCEL_URL) ??
    "http://localhost:3000"
  );
}

export const env = {
  get mongoUri() {
    return required("MONGODB_URI", "mongodb://127.0.0.1:27017/borrowbox");
  },
  get mongoDbName() {
    return process.env.MONGODB_DB?.trim() || "borrowbox";
  },
  get authUrl() {
    return normalizeUrl(process.env.BETTER_AUTH_URL) ?? resolvedSiteUrl();
  },
  get authSecret() {
    return required("BETTER_AUTH_SECRET", "dev-only-borrowbox-secret-change-before-production-1234567890");
  },
  get siteUrl() {
    return resolvedSiteUrl();
  },
  get googleClientId() {
    return process.env.GOOGLE_CLIENT_ID?.trim();
  },
  get googleClientSecret() {
    return process.env.GOOGLE_CLIENT_SECRET?.trim();
  },
  get resendApiKey() {
    return process.env.RESEND_API_KEY?.trim();
  },
  get emailFrom() {
    return process.env.EMAIL_FROM?.trim() || "BorrowHere <noreply@borrowbox.example>";
  },
  get cloudinaryCloudName() {
    return required("CLOUDINARY_CLOUD_NAME", "demo");
  },
  get cloudinaryApiKey() {
    return required("CLOUDINARY_API_KEY", "development-key");
  },
  get cloudinaryApiSecret() {
    return required("CLOUDINARY_API_SECRET", "development-secret");
  },
};
