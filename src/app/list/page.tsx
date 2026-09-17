import type { Metadata } from "next";
import { ListItemScreen } from "@/features/list/ListItemScreen";

export const metadata: Metadata = {
  title: "Share something",
  description: "Lend something you already own to someone nearby. It takes about a minute.",
};

export default function ListPage() {
  return <ListItemScreen />;
}
