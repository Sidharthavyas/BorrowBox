import type { Metadata } from "next";
import { PublishedScreen } from "@/features/list/PublishedScreen";

export const metadata: Metadata = { title: "Your item is live", robots: { index: false } };

export default async function PublishedPage(props: PageProps<"/list/published/[id]">) {
  const { id } = await props.params;
  return <PublishedScreen id={id} />;
}
