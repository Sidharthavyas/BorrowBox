import type { Metadata } from "next";
import { LoginScreen } from "@/features/auth/LoginScreen";
import { safeNextPath } from "@/lib/validation";

export const metadata: Metadata = { title: "Log in", robots: { index: false } };

export default async function LoginPage(props: PageProps<"/login">) {
  const { next } = await props.searchParams;
  return <LoginScreen next={safeNextPath(Array.isArray(next) ? next[0] : next)} />;
}
