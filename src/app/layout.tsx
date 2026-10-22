import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AppShell } from "@/components/layout/AppShell";
import "./globals.css";

const inter = localFont({
  src: "./fonts/inter-latin-var.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-inter",
});

function resolveMetadataBase(): URL {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || process.env.VERCEL_URL?.trim();
  const raw = configured || vercelHost || "http://localhost:3000";
  const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;

  try {
    return new URL(normalized);
  } catch {
    return new URL("http://localhost:3000");
  }
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: "BorrowHere — Need it. Don’t buy it. Borrow it.",
    template: "%s · BorrowHere",
  },
  description:
    "Borrow tripods, textbooks, speakers, trekking gear and more from verified people near you. Save money, share more, build a stronger community.",
  applicationName: "BorrowHere",
  openGraph: {
    type: "website",
    siteName: "BorrowHere",
    locale: "en_IN",
    title: "BorrowHere — Need it. Don’t buy it. Borrow it.",
    description: "Someone nearby has what you need. Borrow useful things from verified people instead of buying them.",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F7F5EE",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={inter.variable}>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
