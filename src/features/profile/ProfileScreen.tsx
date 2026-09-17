"use client";

import Link from "next/link";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { PlainBar } from "@/components/layout/TopBars";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ProfileHeader } from "@/features/people/ProfileHeader";

const MENU: { href: string; label: string; icon: IconName }[] = [
  { href: "/profile/listings", label: "My listings", icon: "box" },
  { href: "/activity", label: "Borrowing", icon: "swap" },
  { href: "/activity?tab=lending", label: "Lending", icon: "users" },
  { href: "/profile/saved", label: "Saved items", icon: "heart" },
  { href: "/profile/reviews", label: "Reviews", icon: "star" },
  { href: "/profile/settings", label: "Settings", icon: "sliders" },
];

export function ProfileScreen() {
  return (
    <RequireAuth
      header={<PlainBar title="Profile" />}
      title="Log in to see your profile"
      body="Your profile shows your rating, exchanges and verification to people nearby."
    >
      {(account) => (
        <div className="screen narrow fade">
          <PlainBar
            title="Profile"
            right={
              <Link href="/profile/edit" className="text-btn">
                Edit
              </Link>
            }
          />
          <div className="pad">
            <ProfileHeader user={account} />
            <nav className="menu mt16" aria-label="Profile">
              {MENU.map((m) => (
                <Link key={m.href} href={m.href}>
                  <Icon name={m.icon} size={19} /> {m.label}
                  <span className="arw">
                    <Icon name="chev" size={16} />
                  </span>
                </Link>
              ))}
            </nav>
          </div>
        </div>
      )}
    </RequireAuth>
  );
}
