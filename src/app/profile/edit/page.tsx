import type { Metadata } from "next";
import { EditProfileScreen } from "@/features/profile/EditProfileScreen";

export const metadata: Metadata = { title: "Edit profile", robots: { index: false } };

export default function Page() {
  return <EditProfileScreen />;
}
