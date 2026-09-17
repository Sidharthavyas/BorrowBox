"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { toggleFavorite } from "@/lib/store/actions";
import { useAppState, useHydrated } from "@/lib/store/store";
import { isFavorite } from "@/lib/store/selectors";
import { toast } from "@/lib/toast";

export function FavoriteButton({
  listingId,
  name,
  variant = "card",
}: {
  listingId: string;
  name: string;
  variant?: "card" | "icon";
}) {
  const state = useAppState();
  const hydrated = useHydrated();
  const on = hydrated && isFavorite(state, listingId);
  const [pop, setPop] = useState(false);

  const onClick = async () => {
    const result = await toggleFavorite(listingId);
    if (!result.ok) {
      toast(result.error);
      return;
    }
    setPop(result.value);
    toast(result.value ? "Saved. Find it in your profile." : "Removed from saved");
  };

  const cls = variant === "card" ? "heart" : "icon-btn fav";
  return (
    <button
      type="button"
      className={`${cls}${on ? " on" : ""}${pop ? " pop" : ""}`}
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from saved` : `Save ${name}`}
      onClick={() => void onClick()}
      onAnimationEnd={() => setPop(false)}
    >
      <Icon
        name="heart"
        size={variant === "card" ? 17 : 19}
        color="var(--ink)"
        strokeWidth={variant === "card" ? 1.7 : 1.9}
      />
    </button>
  );
}
