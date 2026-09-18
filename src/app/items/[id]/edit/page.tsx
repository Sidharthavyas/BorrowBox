import type { Metadata } from "next";
import { ListItemScreen } from "@/features/list/ListItemScreen";

export const metadata: Metadata = { title: "Edit listing", robots: { index: false } };

export default async function EditListingPage(props: PageProps<"/items/[id]/edit">) {
  const { id } = await props.params;
  return <ListItemScreen editId={id} />;
}
