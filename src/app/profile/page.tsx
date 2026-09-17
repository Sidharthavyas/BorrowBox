import type { Metadata } from "next";
import { ProfileScreen } from "@/features/profile/ProfileScreen";

export const metadata: Metadata = { title: "Profile", robots: { index: false } };

export default function Page() {
  return <ProfileScreen />;
}
