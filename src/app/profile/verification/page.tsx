import type { Metadata } from "next";
import { VerificationScreen } from "@/features/profile/VerificationScreen";

export const metadata: Metadata = { title: "Verification", robots: { index: false } };

export default function Page() {
  return <VerificationScreen />;
}
