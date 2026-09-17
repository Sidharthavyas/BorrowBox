"use client";

import { useToast } from "@/lib/toast";

export function Toaster() {
  const current = useToast();
  return (
    <div className={`toast${current ? " show" : ""}`} role="status" aria-live="polite" aria-atomic="true">
      {current?.message}
    </div>
  );
}
