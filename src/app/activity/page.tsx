import type { Metadata } from "next";
import { ActivityScreen } from "@/features/activity/ActivityScreen";

export const metadata: Metadata = { title: "Your exchanges", robots: { index: false } };

export default async function ActivityPage(props: PageProps<"/activity">) {
  const { tab } = await props.searchParams;
  const initial = tab === "lending" ? "lending" : "borrowing";
  return <ActivityScreen key={initial} initialTab={initial} />;
}
