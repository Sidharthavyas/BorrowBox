import type { ReactNode } from "react";
import { BackButton } from "./BackButton";

export function TitleBar({ title, fallback, right }: { title: string; fallback?: string; right?: ReactNode }) {
  return (
    <header className="topbar bare">
      <BackButton fallback={fallback} />
      <h1 className="page-title">{title}</h1>
      <div className="topbar-side">{right}</div>
    </header>
  );
}

export function PlainBar({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="topbar bare">
      <h1 className="page-title lg">{title}</h1>
      {right ?? <div />}
    </header>
  );
}
