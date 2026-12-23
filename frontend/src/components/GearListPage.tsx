"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar, { PublicNavActions } from "@/components/Navbar";
import Footer from "@/components/Footer";
import GearStars from "@/components/GearStars";
import { apiFetch } from "@/lib/api";
import { brand } from "@/lib/brand";
import { GEAR, gearCategory, gearHref, type GearKind, type GearListing } from "@/lib/gear";

const SORTS = [
  { value: "top-rated", label: "Top rated" },
  { value: "most-reviewed", label: "Most reviewed" },
  { value: "newest", label: "Newest" },
  { value: "name", label: "A to Z" },
];

function GearListCard({ listing }: { listing: GearListing }) {
  const category = gearCategory(listing.kind, listing.category);
  return (
    <Link
      href={gearHref(listing.kind, listing.id)}
      className="flex items-start gap-4 rounded-2xl p-5 transition hover:brightness-110"
      style={{ backgroundColor: brand.bgCard }}
    >
      <span
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl"
        style={{ backgroundColor: brand.bgDeep }}
        aria-hidden
      >
        {category?.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words font-bold text-white">{listing.name}</span>
        <span className="block text-xs" style={{ color: brand.textMuted }}>
          {[listing.maker, category?.label].filter(Boolean).join(" · ")}
        </span>
        <span className="mt-3 flex flex-wrap items-center gap-2 text-sm" style={{ color: brand.textMuted }}>
          {listing.average_rating !== null ? (
            <>
              <GearStars score={listing.average_rating} />
              <span className="font-bold text-white">{listing.average_rating.toFixed(1)}</span>
              <span>
                ({listing.review_count} {listing.review_count === 1 ? "review" : "reviews"})
              </span>
            </>
          ) : (
            "No score yet"
          )}
        </span>
      </span>
    </Link>
  );
}

function GearList({ kind }: { kind: GearKind }) {
  const info = GEAR[kind];
  const router = useRouter();
  const params = useSearchParams();
  const category = params.get("category") || "";
  const sort = params.get("sort") || "top-rated";
  const [items, setItems] = useState<GearListing[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    setError(false);
    const query = new URLSearchParams({ kind, sort });
    if (category) query.set("category", category);
    apiFetch<GearListing[]>(`/gear/listings?${query}`)
      .then((data) => !cancelled && setItems(data))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [kind, category, sort]);

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    const query = next.toString();
    router.replace(query ? `${info.listHref}?${query}` : info.listHref, { scroll: false });
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="mb-2 text-3xl font-extrabold text-white">
            {gearCategory(kind, category)?.label ?? info.title}
          </h1>
          <p className="text-sm" style={{ color: brand.textMuted }}>
            {info.intro}
          </p>
        </div>
        <Link
          href={info.reviewHref}
          className="rounded-lg px-4 py-2 text-sm font-semibold transition hover:opacity-90"
          style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
        >
          {kind === "equipment" ? "Review equipment" : "Review a supplier"}
        </Link>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {[{ value: "", label: "All" }, ...info.categories].map((c) => {
          const active = c.value === category;
          return (
            <button
              key={c.value}
              type="button"
              aria-pressed={active}
              onClick={() => setParam("category", c.value)}
              className="rounded-full px-4 py-1.5 text-sm font-medium transition hover:brightness-125"
              style={{
                border: `1px solid ${active ? brand.secondary : `${brand.textMuted}33`}`,
                backgroundColor: active ? `${brand.secondary}18` : "transparent",
                color: active ? brand.secondary : brand.textMuted,
              }}
            >
              {c.label}
            </button>
          );
        })}
        <label className="flex items-center gap-2 text-sm sm:ml-auto" style={{ color: brand.textMuted }}>
          Sort by
          <select
            value={sort}
            onChange={(e) => setParam("sort", e.target.value)}
            className="rounded-lg px-3 py-1.5 text-sm text-white"
            style={{ backgroundColor: brand.bgCard, border: `1px solid ${brand.textMuted}33` }}
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="mb-6 text-xs" style={{ color: brand.textMuted }}>
        Order comes from patient reviews. Nobody can pay for a better position.
      </p>

      {error ? (
        <p className="py-12 text-center text-sm" style={{ color: brand.textMuted }}>
          This list couldn&apos;t be loaded. Please refresh to try again.
        </p>
      ) : items === null ? (
        <p className="py-12 text-center text-sm" style={{ color: brand.textMuted }}>
          Loading...
        </p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl px-6 py-12 text-center" style={{ backgroundColor: brand.bgCard }}>
          <p className="font-semibold text-white">Nothing here yet</p>
          <p className="mt-1 text-sm" style={{ color: brand.textMuted }}>
            {kind === "equipment"
              ? "Review something you use and we'll add it to the list."
              : "Review a shop you've bought from and we'll add it to the list."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((listing) => (
            <GearListCard key={listing.id} listing={listing} />
          ))}
        </div>
      )}
    </>
  );
}

export default function GearListPage({ kind }: { kind: GearKind }) {
  return (
    <div className="min-h-screen">
      <Navbar rightSlot={<PublicNavActions />} showSearch />
      <main className="mx-auto max-w-7xl px-4 py-8">
        <Suspense fallback={null}>
          <GearList kind={kind} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
