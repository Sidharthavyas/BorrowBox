"use client";

import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/Icon";
import type { NavId } from "./routes";

const ITEMS: { id: NavId; href: string; label: string; icon: IconName; fab?: boolean }[] = [
  { id: "home", href: "/", label: "Home", icon: "home" },
  { id: "search", href: "/search", label: "Search", icon: "search" },
  { id: "list", href: "/list", label: "List Item", icon: "plus", fab: true },
  { id: "activity", href: "/activity", label: "Activity", icon: "swap" },
  { id: "profile", href: "/profile", label: "Profile", icon: "user" },
];

export function BottomNav({ active }: { active: NavId | null }) {
  return (
    <nav className="tabbar" aria-label="Main">
      <div className="tabbar-inner">
        {ITEMS.map((item) => {
          const on = active === item.id;
          return (
            <Link key={item.id} href={item.href} className="tab" aria-current={on ? "page" : undefined}>
              {item.fab ? (
                <span className="fab">
                  <Icon name="plus" size={22} />
                </span>
              ) : (
                <Icon name={item.icon} size={22} color={on ? "var(--ink)" : "var(--olive)"} />
              )}
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
