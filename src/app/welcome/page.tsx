import type { Metadata } from "next";
import localFont from "next/font/local";
import { WelcomeScreen } from "@/features/welcome/WelcomeScreen";

/* The handwritten accent font is only used on this screen, so it loads here rather than globally. */
const caveat = localFont({
  src: "../fonts/caveat-latin-700.woff2",
  weight: "700",
  display: "swap",
  variable: "--font-caveat",
  preload: false,
});

export const metadata: Metadata = {
  title: "Welcome",
  description: "Borrow things from people around you. Save money. Share more. Build a stronger community.",
};

export default function WelcomePage() {
  return <WelcomeScreen handClassName={caveat.variable} />;
}
