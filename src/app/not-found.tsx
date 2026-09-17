import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";

export default function NotFound() {
  return (
    <div className="screen narrow" style={{ paddingTop: 40 }}>
      <EmptyState
        headingLevel={1}
        icon="search"
        title="This page doesn't exist"
        body="The link may be old or mistyped. You can still find plenty of things to borrow nearby."
        action={{ label: "Back to home", href: "/" }}
        secondary={
          <Link href="/search" className="text-btn">
            Search things nearby
          </Link>
        }
      />
    </div>
  );
}
