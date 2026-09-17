import type { Metadata } from "next";
import { MyListingsScreen } from "@/features/profile/MyListingsScreen";

export const metadata: Metadata = { title: "My listings", robots: { index: false } };

export default function Page() {
  return <MyListingsScreen />;
}
