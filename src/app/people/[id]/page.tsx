import type { Metadata } from "next";
import { OwnerScreen } from "@/features/people/OwnerScreen";
import { collections } from "@/lib/server/models";
import { authUserIdSchema } from "@/lib/server/validation";

export async function generateMetadata(props: PageProps<"/people/[id]">): Promise<Metadata> {
  const { id: rawId } = await props.params;
  const parsed = authUserIdSchema.safeParse(rawId);
  if (!parsed.success) return { title: "Member", robots: { index: false } };
  try {
    const [user, profile] = await Promise.all([
      collections.authUsers.findOne({ id: parsed.data }, { projection: { name: 1 } }),
      collections.profiles.findOne({ _id: parsed.data }, { projection: { area: 1, rating: 1, exchanges: 1 } }),
    ]);
    if (!user || !profile) return { title: "Member", robots: { index: false } };
    const rating = profile.rating == null ? "New member" : `${profile.rating}★`;
    return {
      title: `${user.name} in ${profile.area || "Mumbai"}`,
      description: `${user.name} · ${rating} · ${profile.exchanges} completed exchanges on BorrowBox. See what they share nearby.`,
    };
  } catch {
    return { title: "Member" };
  }
}

export default async function PersonPage(props: PageProps<"/people/[id]">) {
  const { id } = await props.params;
  return <OwnerScreen id={id} />;
}
