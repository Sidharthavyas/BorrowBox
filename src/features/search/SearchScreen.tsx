"use client";

import { useDeferredValue, useEffect, useState } from "react";
import { ChipGroup } from "@/components/forms/ChipGroup";
import { ListingCard } from "@/components/listings/ListingCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { apiRequest } from "@/lib/api/client";
import { categoryLabel } from "@/lib/data/categories";
import { DEFAULT_CATALOG, loadMarketplaceCatalog, type MarketplaceCatalog } from "@/lib/catalog";
import { areasForCity } from "@/lib/data/places";
import { plural } from "@/lib/format";
import {
  AVAILABILITY_FILTERS,
  CONDITION_FILTERS,
  DEFAULT_FILTERS,
  DISTANCE_OPTIONS,
  PRICE_OPTIONS,
  RATING_OPTIONS,
  activeFilterCount,
  filtersToQuery,
  type SearchFilters,
} from "@/lib/search";
import { mergeState, useAppState } from "@/lib/store/store";
import type { Account, Listing } from "@/lib/types";

export function SearchScreen({ initialFilters }: { initialFilters: SearchFilters }) {
  const state = useAppState();
  const [filters, setFilters] = useState<SearchFilters>(initialFilters);
  const [catalog, setCatalog] = useState<MarketplaceCatalog>(DEFAULT_CATALOG);
  const [moreOpen, setMoreOpen] = useState(
    initialFilters.city !== "any" ||
      initialFilters.area !== "any" ||
      initialFilters.condition !== "any" ||
      initialFilters.rating !== "any" ||
      initialFilters.avail !== "any",
  );
  const deferred = useDeferredValue(filters);
  const [results, setResults] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [searchError, setSearchError] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");
  const activeCount = activeFilterCount(filters);

  useEffect(() => {
    const controller = new AbortController();
    void loadMarketplaceCatalog(controller.signal)
      .then(setCatalog)
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setSearchError("");
      setLoadMoreError("");
      const params = new URLSearchParams(filtersToQuery(deferred).replace(/^\?/, ""));
      params.set("location", state.location);
      params.set("limit", "40");
      try {
        const data = await apiRequest<{ items: Listing[]; users: Record<string, Account>; nextCursor: string | null }>(
          `/api/listings?${params.toString()}`,
          { signal: controller.signal, cache: "no-store" },
        );
        setResults(data.items);
        setNextCursor(data.nextCursor);
        mergeState((current) => ({
          ...current,
          accounts: { ...current.accounts, ...data.users },
          listings: [
            ...data.items,
            ...current.listings.filter((item) => !data.items.some((incoming) => incoming.id === item.id)),
          ],
        }));
      } catch (error) {
        if (!controller.signal.aborted) {
          setResults([]);
          setNextCursor(null);
          setSearchError(error instanceof Error ? error.message : "Search is unavailable right now.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [deferred, state.location]);

  // Keep the URL shareable without a server round trip on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      const url = `/search${filtersToQuery(filters)}`;
      if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", url);
    }, 250);
    return () => clearTimeout(t);
  }, [filters]);

  const categoryOptions = [
    { value: "all", label: "All" },
    ...catalog.categories.map((category) => ({ value: category.id, label: category.label })),
  ];
  if (filters.cat !== "all" && !categoryOptions.some((option) => option.value === filters.cat)) {
    categoryOptions.push({ value: filters.cat, label: categoryLabel(filters.cat) });
  }
  const cities = [...new Set(catalog.places.map((place) => place.city))];
  const areaChoices = [
    ...new Set([
      ...(filters.city === "any"
        ? catalog.places.map((place) => place.area)
        : areasForCity(filters.city, catalog.places)),
      ...(filters.area !== "any" ? [filters.area] : []),
    ]),
  ];

  const set = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) =>
    setFilters((f) => ({ ...f, [key]: value }));
  const setCity = (city: string) =>
    setFilters((current) => ({
      ...current,
      city,
      area:
        city === "any" || current.area === "any" || areasForCity(city, catalog.places).includes(current.area)
          ? current.area
          : "any",
    }));
  const clearAll = () => setFilters({ ...DEFAULT_FILTERS });

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError("");
    const params = new URLSearchParams(filtersToQuery(filters).replace(/^\?/, ""));
    params.set("location", state.location);
    params.set("limit", "40");
    params.set("cursor", nextCursor);
    try {
      const data = await apiRequest<{ items: Listing[]; users: Record<string, Account>; nextCursor: string | null }>(
        `/api/listings?${params.toString()}`,
        { cache: "no-store" },
      );
      setResults((current) => [
        ...current,
        ...data.items.filter((incoming) => !current.some((item) => item.id === incoming.id)),
      ]);
      setNextCursor(data.nextCursor);
      mergeState((current) => ({
        ...current,
        accounts: { ...current.accounts, ...data.users },
        listings: [
          ...data.items,
          ...current.listings.filter((item) => !data.items.some((incoming) => incoming.id === item.id)),
        ],
      }));
    } catch (error) {
      setLoadMoreError(error instanceof Error ? error.message : "More results could not be loaded.");
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="screen wide">
      <header className="topbar bare" style={{ gap: 10 }}>
        <form
          role="search"
          className="searchbar"
          style={{ flex: 1 }}
          onSubmit={(e) => {
            e.preventDefault();
            (document.activeElement as HTMLElement | null)?.blur();
          }}
        >
          <Icon name="search" size={19} color="var(--olive)" />
          <label htmlFor="search-input" className="visually-hidden">
            Search for things to borrow
          </label>
          <input
            id="search-input"
            type="search"
            value={filters.q}
            onChange={(e) => set("q", e.target.value)}
            placeholder="Search for tripod, books, calculator..."
            enterKeyHint="search"
            autoComplete="off"
            maxLength={80}
          />
          {filters.q ? (
            <button type="button" className="icon-tap" onClick={() => set("q", "")} aria-label="Clear search">
              <Icon name="x" size={17} color="var(--olive)" />
            </button>
          ) : null}
          <button
            type="button"
            className="icon-tap desktop-hide"
            aria-expanded={moreOpen}
            aria-controls="more-filters"
            aria-label={activeCount ? `More filters, ${activeCount} active` : "More filters"}
            onClick={() => setMoreOpen((o) => !o)}
          >
            <Icon name="sliders" size={19} color={moreOpen ? "var(--ink)" : "var(--olive)"} />
            {activeCount ? <span className="count-badge">{activeCount}</span> : null}
          </button>
        </form>
      </header>

      <div className="search-layout">
        <div className="pad filters" style={{ paddingTop: 4 }}>
          <h2 className="visually-hidden">Filters</h2>
          <p className="filter-label desktop-only">Category</p>
          <ChipGroup
            label="Category"
            hideLabel
            options={categoryOptions}
            value={filters.cat}
            onChange={(v) => set("cat", v)}
          />
          <p className="filter-label desktop-only">Distance</p>
          <ChipGroup
            label="Distance"
            hideLabel
            className="mt8"
            options={DISTANCE_OPTIONS}
            value={filters.dist}
            onChange={(v) => set("dist", v)}
          />
          <p className="filter-label desktop-only">Price</p>
          <ChipGroup
            label="Price"
            hideLabel
            className="mt8"
            options={PRICE_OPTIONS}
            value={filters.price}
            onChange={(v) => set("price", v)}
          />
          <div id="more-filters" className={moreOpen ? "" : "collapsed-mobile"}>
            <p className="filter-label">City</p>
            <select
              className="input filter-select"
              value={filters.city}
              onChange={(event) => setCity(event.target.value)}
            >
              <option value="any">Any city</option>
              {cities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
            <p className="filter-label">Locality</p>
            <select
              className="input filter-select"
              value={filters.area}
              onChange={(event) => set("area", event.target.value)}
            >
              <option value="any">Any locality</option>
              {areaChoices.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
            <p className="filter-label">Condition</p>
            <ChipGroup
              label="Condition"
              hideLabel
              options={CONDITION_FILTERS}
              value={filters.condition}
              onChange={(v) => set("condition", v)}
            />
            <p className="filter-label">Owner rating</p>
            <ChipGroup
              label="Owner rating"
              hideLabel
              options={RATING_OPTIONS}
              value={filters.rating}
              onChange={(v) => set("rating", v)}
            />
            <p className="filter-label">Availability</p>
            <ChipGroup
              label="Availability"
              hideLabel
              options={AVAILABILITY_FILTERS}
              value={filters.avail}
              onChange={(v) => set("avail", v)}
            />
          </div>
          {activeCount > 0 ? (
            <button type="button" className="text-btn mt8" onClick={clearAll}>
              Clear all filters
            </button>
          ) : null}
        </div>

        <section aria-labelledby="results-count">
          <p
            className="tiny pad results-head"
            id="results-count"
            style={{ fontWeight: 600, marginTop: 16 }}
            aria-live="polite"
          >
            {loading ? "Searching…" : `${plural(results.length, "thing")} near you`}
            {!loading && filters.q.trim() ? ` for “${filters.q.trim()}”` : ""}
          </p>
          {searchError ? (
            <EmptyState icon="search" title="Search is unavailable" body={searchError} />
          ) : results.length ? (
            <>
              <div className="grid dense">
                {results.map((l, i) => (
                  <ListingCard key={l.id} listing={l} priority={i < 2} />
                ))}
              </div>
              {nextCursor ? (
                <div className="pad center mt16">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={loadingMore}
                    onClick={() => void loadMore()}
                  >
                    {loadingMore ? "Loading more…" : "Load more"}
                  </button>
                  {loadMoreError ? <p className="tiny mt8">{loadMoreError}</p> : null}
                </div>
              ) : null}
            </>
          ) : !loading ? (
            <EmptyState
              icon="search"
              title="Nothing matches yet"
              body="Try a different word, or widen the distance and price filters."
              action={{ label: "Clear filters", onClick: clearAll }}
            />
          ) : null}
        </section>
      </div>
    </div>
  );
}
