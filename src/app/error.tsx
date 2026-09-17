"use client";

import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";

export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="screen narrow" style={{ paddingTop: 40 }}>
      <EmptyState
        headingLevel={1}
        icon="shield"
        title="This screen didn't load"
        body="Something went wrong while showing this page. Your saved items and requests remain safely stored in your account."
        action={{ label: "Try again", onClick: reset }}
        secondary={
          <Link href="/" className="text-btn">
            Back to home
          </Link>
        }
      />
    </div>
  );
}
