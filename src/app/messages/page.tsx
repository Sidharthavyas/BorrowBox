import type { Metadata } from "next";
import { MessagesScreen } from "@/features/messages/MessagesScreen";

export const metadata: Metadata = { title: "Messages", robots: { index: false } };

export default function MessagesPage() {
  return <MessagesScreen />;
}
