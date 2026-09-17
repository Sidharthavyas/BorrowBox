import type { Metadata } from "next";
import { RegisterScreen } from "@/features/auth/RegisterScreen";
import { safeNextPath } from "@/lib/validation";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

export default async function RegisterPage(props: PageProps<"/register">) {
  const { next } = await props.searchParams;
  return <RegisterScreen next={safeNextPath(Array.isArray(next) ? next[0] : next)} />;
}
