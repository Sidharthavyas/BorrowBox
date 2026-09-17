import type { Metadata } from "next";
import { ReviewsScreen } from "@/features/profile/ReviewsScreen";

export const metadata: Metadata = { title: "Reviews", robots: { index: false } };

export default function Page() {
  return <ReviewsScreen />;
}
