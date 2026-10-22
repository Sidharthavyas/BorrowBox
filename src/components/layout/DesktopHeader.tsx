"use client";

import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Wordmark } from "@/components/ui/Logo";
import { LocationButton } from "./LocationButton";
import { NotificationsButton } from "./NotificationsButton";
import type { NavId } from "./routes";

const LINKS: { id: NavId | "messages"; href: string; label: string; icon: IconName }[] = [
  { id: "home", href: "/", label: "Home", icon: "home" },
  { id: "search", href: "/search", label: "Search", icon: "search" },
  { id: "activity", href: "/activity", label: "Activity", icon: "swap" },
  { id: "profile", href: "/profile", label: "Profile", icon: "user" },
];

export function DesktopHeader({ active }: { active: NavId | null }) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <div className="brand">
          <Link href="/" aria-label="BorrowHere home">
            <Wordmark />
          </Link>
          <LocationButton />
        </div>
        <nav className="site-nav" aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.id} href={l.href} aria-current={active === l.id ? "page" : undefined}>
              <Icon name={l.icon} size={18} />
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="topbar-actions">
          <Link href="/messages" className="icon-btn" aria-label="Messages">
            <Icon name="chat" size={19} />
          </Link>
          <NotificationsButton />
          <Link href="/list" className="btn btn-primary btn-sm" aria-current={active === "list" ? "page" : undefined}>
            <Icon name="plus" size={18} /> List Item
          </Link>
        </div>
      </div>
    </header>
  );
}
