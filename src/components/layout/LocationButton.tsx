"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { Icon } from "@/components/ui/Icon";
import { LOCATIONS } from "@/lib/data/places";
import { setLocation } from "@/lib/store/actions";
import { useAppState, useHydrated } from "@/lib/store/store";
import { toast } from "@/lib/toast";

export function LocationButton({ variant = "inline" }: { variant?: "inline" | "menu" }) {
  const state = useAppState();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const location = hydrated ? state.location : "Mumbai";

  const choose = (place: string) => {
    setLocation(place);
    setOpen(false);
    toast(`Showing things near ${place}`);
  };

  return (
    <>
      {variant === "inline" ? (
        <button
          type="button"
          className="loc"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-label={`Location: ${location}. Change location`}
        >
          <Icon name="pin" size={15} /> {location} <Icon name="chev" size={13} color="var(--olive)" />
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog">
          <Icon name="pin" size={19} /> Location
          <span className="arw">
            {location} <Icon name="chev" size={16} />
          </span>
        </button>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Browse near">
        <p className="tiny">BorrowBox is live across the Mumbai region first.</p>
        <div className="choice-list mt8" role="radiogroup" aria-label="Location">
          {LOCATIONS.map((place) => (
            <button
              key={place}
              type="button"
              role="radio"
              aria-checked={place === location}
              className="choice"
              onClick={() => choose(place)}
            >
              <Icon name="pin" size={18} color="var(--olive)" />
              {place}
              <span className="tick">{place === location ? <Icon name="check" size={14} /> : null}</span>
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}
