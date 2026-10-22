import type { Metadata } from "next";
import { OwnerScreen } from "@/features/people/OwnerScreen";
import { loadPublicUser } from "@/lib/server/trust-profile";
import { authUserIdSchema } from "@/lib/server/validation";

export async function generateMetadata(props: PageProps<"/people/[id]">): Promise<Metadata> {
  const { id: rawId } = await props.params;
  const parsed = authUserIdSchema.safeParse(rawId);
  if (!parsed.success) return { title: "Member", robots: { index: false } };
  try {
    const user = await loadPublicUser(parsed.data);
    if (!user) return { title: "Member", robots: { index: false } };
    const reputation = user.newToBorrowBox ? "New to BorrowHere" : `${user.completedExchanges} completed exchanges`;
    return {
      title: `${user.name} in ${user.area || user.city || "Mumbai"}`,
      description: `${user.name} · ${reputation}. See what they share nearby on BorrowHere.`,
    };
  } catch {
    return { title: "Member" };
  }
}

export default async function PersonPage(props: PageProps<"/people/[id]">) {
  const { id } = await props.params;
  return <OwnerScreen id={id} />;
}
