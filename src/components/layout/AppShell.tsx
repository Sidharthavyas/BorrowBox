"use client";

import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "@/components/ui/Toaster";
import { recordPath } from "@/lib/navigation";
import { refreshServerState } from "@/lib/store/store";
import { BottomNav } from "./BottomNav";
import { DesktopHeader } from "./DesktopHeader";
import { activeNav, showsBottomNav, showsDesktopHeader } from "./routes";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const withNav = showsBottomNav(pathname);
  const active = activeNav(pathname);

  useEffect(() => {
    void refreshServerState().catch((error) => console.error("BorrowHere bootstrap failed", error));
  }, []);

  useEffect(() => {
    recordPath(pathname);
  }, [pathname]);

  return (
    <div className="app">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      {showsDesktopHeader(pathname) ? <DesktopHeader active={active} /> : null}
      <main id="main" tabIndex={-1} className={`app-main ${withNav ? "with-nav" : "no-nav"}`}>
        {children}
      </main>
      {withNav ? <BottomNav active={active} /> : null}
      <Toaster />
    </div>
  );
}
