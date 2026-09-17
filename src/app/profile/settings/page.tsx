import type { Metadata } from "next";
import { SettingsScreen } from "@/features/profile/SettingsScreen";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default function Page() {
  return <SettingsScreen />;
}
