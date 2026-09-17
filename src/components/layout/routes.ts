export type NavId = "home" | "search" | "list" | "activity" | "profile";

/** Screens that show the bottom tab bar (matches the prototype's SHOW_NAV list). */
export function showsBottomNav(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/search" ||
    pathname === "/list" ||
    pathname === "/activity" ||
    pathname === "/messages" ||
    pathname === "/profile" ||
    pathname.startsWith("/profile/")
  );
}

export function activeNav(pathname: string): NavId | null {
  if (pathname === "/") return "home";
  if (pathname === "/search") return "search";
  if (pathname === "/list") return "list";
  if (pathname.startsWith("/activity") || pathname.startsWith("/messages") || pathname.startsWith("/requests"))
    return "activity";
  if (pathname.startsWith("/profile")) return "profile";
  return null;
}

export function showsDesktopHeader(pathname: string): boolean {
  return pathname !== "/welcome";
}
