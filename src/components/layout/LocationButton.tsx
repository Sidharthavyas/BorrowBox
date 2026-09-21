"use client";

import { useEffect, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { Icon } from "@/components/ui/Icon";
import { DEFAULT_CATALOG, loadMarketplaceCatalog, type MarketplaceCatalog } from "@/lib/catalog";
import { areasForCity } from "@/lib/data/places";
import { setLocation } from "@/lib/store/actions";
import { useAppState, useHydrated } from "@/lib/store/store";
import { toast } from "@/lib/toast";

export function LocationButton({ variant = "inline" }: { variant?: "inline" | "menu" }) {
  const state = useAppState();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [catalog, setCatalog] = useState<MarketplaceCatalog>(DEFAULT_CATALOG);
  const location = hydrated ? state.location : "Mumbai";

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void loadMarketplaceCatalog(controller.signal)
      .then(setCatalog)
      .catch(() => undefined);
    return () => controller.abort();
  }, [open]);

  const cities = [...new Set(catalog.places.map((place) => place.city))];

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
        <p className="tiny">Choose a city or a specific locality to browse nearby items.</p>
        <div className="choice-list mt8" role="radiogroup" aria-label="Location">
          {cities.map((city) => (
            <div key={city}>
              <button
                type="button"
                role="radio"
                aria-checked={city === location}
                className="choice"
                onClick={() => choose(city)}
              >
                <Icon name="pin" size={18} color="var(--olive)" />
                <strong>{city}</strong>
                <span className="tick">{city === location ? <Icon name="check" size={14} /> : null}</span>
              </button>
              {areasForCity(city, catalog.places).map((place) => (
                <button
                  key={`${city}-${place}`}
                  type="button"
                  role="radio"
                  aria-checked={place === location}
                  className="choice location-child"
                  onClick={() => choose(place)}
                >
                  <span aria-hidden="true" />
                  {place}
                  <span className="tick">{place === location ? <Icon name="check" size={14} /> : null}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </Sheet>
    </>
  );
}
