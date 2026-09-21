"use client";

import { useState } from "react";
import { apiRequest } from "@/lib/api/client";
import { toast } from "@/lib/toast";

export function BlockUserButton({
  userId,
  initiallyBlocked = false,
  onChange,
}: {
  userId: string;
  initiallyBlocked?: boolean;
  onChange?: (blocked: boolean) => void;
}) {
  const [blocked, setBlocked] = useState(initiallyBlocked);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await apiRequest(`/api/blocks/${userId}`, { method: blocked ? "DELETE" : "POST" });
      setBlocked(!blocked);
      onChange?.(!blocked);
      toast(blocked ? "Member unblocked" : "Member blocked");
    } catch (error) {
      toast(error instanceof Error ? error.message : "This setting could not be changed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void toggle()}>
      {busy ? "Saving…" : blocked ? "Unblock user" : "Block user"}
    </button>
  );
}
