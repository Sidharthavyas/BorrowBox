"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { Icon } from "@/components/ui/Icon";
import { relativeTime } from "@/lib/format";
import { markNotificationsSeen } from "@/lib/store/actions";
import { useSession } from "@/lib/store/hooks";
import { notificationsFor } from "@/lib/store/selectors";

export function NotificationsButton() {
  const { state, account } = useSession();
  const [open, setOpen] = useState(false);
  const [snapshotAt, setSnapshotAt] = useState(0);

  const items = useMemo(() => (account ? notificationsFor(state, account.id) : []), [state, account]);
  const hasUnread = items.some((n) => n.unread);

  const openSheet = () => {
    setSnapshotAt(Date.now());
    setOpen(true);
    markNotificationsSeen();
  };

  return (
    <>
      <button
        type="button"
        className="icon-btn"
        onClick={openSheet}
        aria-haspopup="dialog"
        aria-label={hasUnread ? "Notifications, new updates" : "Notifications"}
      >
        <Icon name="bell" size={19} />
        {hasUnread ? <span className="dot" /> : null}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Updates">
        {!account ? (
          <div className="empty" style={{ padding: "20px 10px" }}>
            <p>Log in to see requests and replies from people nearby.</p>
            <Link href="/login" className="btn btn-primary btn-sm" onClick={() => setOpen(false)}>
              Log in
            </Link>
          </div>
        ) : items.length === 0 ? (
          <div className="empty" style={{ padding: "20px 10px" }}>
            <p>No updates yet. Requests and replies will show up here.</p>
          </div>
        ) : (
          <ul style={{ listStyle: "none", padding: 0 }}>
            {items.map((n) => (
              <li key={n.id}>
                <Link href={n.href} className={`notif${n.unread ? " unread" : ""}`} onClick={() => setOpen(false)}>
                  <span className="ic">
                    <Icon name={n.kind === "message" ? "chat" : "swap"} size={17} />
                  </span>
                  <span className="meta">
                    {n.text}
                    <span className="tiny" style={{ display: "block", marginTop: 3 }}>
                      {relativeTime(n.at, snapshotAt || undefined)}
                    </span>
                  </span>
                  <Icon name="chev" size={16} color="var(--olive)" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </>
  );
}
