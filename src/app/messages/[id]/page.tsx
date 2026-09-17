import type { Metadata } from "next";
import { ThreadScreen } from "@/features/messages/ThreadScreen";

export const metadata: Metadata = { title: "Chat", robots: { index: false } };

export default async function ThreadPage(props: PageProps<"/messages/[id]">) {
  const { id } = await props.params;
  return <ThreadScreen id={id} />;
}
