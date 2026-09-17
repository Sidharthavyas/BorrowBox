import type { Metadata } from "next";
import { SavedScreen } from "@/features/profile/SavedScreen";

export const metadata: Metadata = { title: "Saved items", robots: { index: false } };

export default function Page() {
  return <SavedScreen />;
}
