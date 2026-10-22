"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { LocationButton } from "@/components/layout/LocationButton";
import { NotificationsButton } from "@/components/layout/NotificationsButton";
import { ListingCard } from "@/components/listings/ListingCard";
import { ListingRow } from "@/components/listings/ListingRow";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { ItemArt } from "@/components/ui/ItemArt";
import { Wordmark } from "@/components/ui/Logo";
import { CATEGORIES } from "@/lib/data/categories";
import { DEFAULT_CATALOG, loadMarketplaceCatalog, type MarketplaceCatalog } from "@/lib/catalog";
import { firstName } from "@/lib/format";
import { useSession } from "@/lib/store/hooks";
import { allListings, getListing, isMine, newestListings, viewerKey } from "@/lib/store/selectors";
import type { Listing } from "@/lib/types";

export function HomeScreen() {
  const router = useRouter();
  const { state, hydrated, account } = useSession();
  const [query, setQuery] = useState("");
  const [catalog, setCatalog] = useState<MarketplaceCatalog>(DEFAULT_CATALOG);

  // First visit on this device goes through the welcome screen, like the prototype.
  useEffect(() => {
    if (hydrated && !state.onboarded && !state.session) router.replace("/welcome");
  }, [hydrated, state.onboarded, state.session, router]);

  useEffect(() => {
    const controller = new AbortController();
    void loadMarketplaceCatalog(controller.signal)
      .then(setCatalog)
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const listings = useMemo(() => allListings(state), [state]);
  const nearby = useMemo(
    () => listings.filter((l) => !(hydrated && isMine(state, l))).slice(0, 8),
    [listings, hydrated, state],
  );
  const recent = useMemo(() => newestListings(state, 4), [state]);
  const location = hydrated ? state.location : "Mumbai";
  const recentlyViewed = useMemo(
    () =>
      hydrated
        ? (state.recentlyViewed[viewerKey(state)] ?? [])
            .map((id) => getListing(state, id))
            .filter((l): l is Listing => Boolean(l))
            .slice(0, 3)
        : [],
    [hydrated, state],
  );

  const categoryNav = [
    CATEGORIES[0],
    ...catalog.categories.map((category) => ({
      id: category.id,
      label: category.label,
      icon: CATEGORIES.find((item) => item.id === category.id)?.icon ?? "grid",
    })),
  ];

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  };

  return (
    <div className="screen wide">
      <header className="topbar mobile-only">
        <div>
          <Link href="/" aria-label="BorrowHere home">
            <Wordmark />
          </Link>
          <LocationButton />
        </div>
        <div className="topbar-actions">
          <Link href="/messages" className="icon-btn" aria-label="Messages">
            <Icon name="chat" size={19} />
          </Link>
          <NotificationsButton />
        </div>
      </header>

      <section className="pad home-intro" aria-labelledby="home-hello">
        <div>
          <h1 className="hello" id="home-hello">
            Hey {account ? firstName(account.name) : "there"}!
          </h1>
          <p className="lede mt8">What do you need today?</p>
        </div>
        <form role="search" className="searchbar mt16" onSubmit={onSearch}>
          <Icon name="search" size={19} color="var(--olive)" />
          <label htmlFor="home-search" className="visually-hidden">
            Search for things to borrow
          </label>
          <input
            id="home-search"
            type="search"
            placeholder="Search tripod, books, speaker…"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Link href="/search" className="icon-tap" aria-label="Filters">
            <Icon name="sliders" size={19} color="var(--olive)" />
          </Link>
        </form>
      </section>

      <nav className="cats" aria-label="Categories">
        {categoryNav.map((c) => (
          <Link
            key={c.id}
            href={c.id === "all" ? "/search" : `/search?cat=${encodeURIComponent(c.id)}`}
            className="cat"
          >
            <Icon name={c.icon} size={22} />
            <span>{c.label}</span>
          </Link>
        ))}
      </nav>

      <section aria-labelledby="near-head">
        <div className="sec-head">
          <h2 id="near-head">People near you</h2>
          <Link href="/search" className="link">
            See all
          </Link>
        </div>
        <p className="sec-sub">Things shared by people around {location}</p>
        {hydrated && nearby.length === 0 ? (
          <EmptyState
            icon="pin"
            title="Nothing shared nearby yet"
            body="Be the first to lend something to people around you."
            action={{ label: "List an item", href: "/list" }}
          />
        ) : (
          <div className="grid">
            {nearby.map((l, i) => (
              <div key={l.id} className={i >= 6 ? "desktop-only" : undefined}>
                <ListingCard listing={l} priority={i < 2} />
              </div>
            ))}
          </div>
        )}
      </section>

      {recentlyViewed.length > 0 ? (
        <section aria-labelledby="viewed-head">
          <div className="sec-head">
            <h2 id="viewed-head">Recently viewed</h2>
          </div>
          <div className="stack cols">
            {recentlyViewed.map((l) => (
              <ListingRow key={l.id} listing={l} />
            ))}
          </div>
        </section>
      ) : null}

      <div className="home-lower">
        {recent.length > 0 ? (
          <section aria-labelledby="recent-head">
            <div className="sec-head">
              <h2 id="recent-head">Recently listed nearby</h2>
            </div>
            <div className="stack">
              {recent.map((l) => (
                <ListingRow key={l.id} listing={l} />
              ))}
            </div>
          </section>
        ) : null}

        <div className="promo-col">
          <div className="pad mt24">
            <div className="panel lime promo">
              <div className="meta">
                <h2 style={{ fontSize: 15 }}>Got something lying unused?</h2>
                <p className="tiny mt8" style={{ lineHeight: 1.45 }}>
                  Lend it to someone nearby and earn a little on the side.
                </p>
                <Link href="/list" className="btn btn-dark btn-sm mt12">
                  Share something
                </Link>
              </div>
              <ItemArt art="box" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
