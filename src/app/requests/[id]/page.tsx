import type { Metadata } from "next";
import { RequestStatusScreen } from "@/features/request/RequestStatusScreen";

export const metadata: Metadata = { title: "Request", robots: { index: false } };

export default async function RequestStatusPage(props: PageProps<"/requests/[id]">) {
  const [{ id }, { sent }] = await Promise.all([props.params, props.searchParams]);
  return <RequestStatusScreen id={id} sent={sent === "1"} />;
}
