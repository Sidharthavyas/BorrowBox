"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { ScreenSkeleton } from "@/components/ui/Skeleton";
import { useSession } from "@/lib/store/hooks";
import type { Account } from "@/lib/types";

interface RequireAuthProps {
  title: string;
  body: string;
  header?: ReactNode;
  children: (account: Account) => ReactNode;
}

/**
 * Shows sign-in prompts for member-only screens.
 * This component provides the signed-in UX gate; every protected API independently enforces server-side authorisation.
 */
export function RequireAuth({ title, body, header, children }: RequireAuthProps) {
  const { hydrated, account } = useSession();
  const pathname = usePathname();

  if (!hydrated) return <ScreenSkeleton />;
  if (!account) {
    const next = encodeURIComponent(pathname);
    return (
      <div className="screen narrow">
        {header}
        <EmptyState
          icon="user"
          title={title}
          body={body}
          action={{ label: "Log in", href: `/login?next=${next}` }}
          secondary={
            <Link href={`/register?next=${next}`} className="text-btn">
              Create an account
            </Link>
          }
        />
      </div>
    );
  }
  return <>{children(account)}</>;
}
