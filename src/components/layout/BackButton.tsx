"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { canGoBack } from "@/lib/navigation";

export function BackButton({
  fallback = "/",
  className = "icon-btn flat",
  size = 22,
}: {
  fallback?: string;
  className?: string;
  size?: number;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      aria-label="Back"
      onClick={() => (canGoBack() ? router.back() : router.push(fallback))}
    >
      <Icon name="back" size={size} />
    </button>
  );
}
