import type { Metadata } from "next";
import { RequestScreen } from "@/features/request/RequestScreen";

export const metadata: Metadata = { title: "Request to borrow", robots: { index: false } };

export default async function RequestPage(props: PageProps<"/items/[id]/request">) {
  const { id } = await props.params;
  return <RequestScreen id={id} />;
}
