"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Navbar, { PublicNavActions } from "@/components/Navbar";
import Footer from "@/components/Footer";
import GearReviewCard from "@/components/GearReviewCard";
import GearStars from "@/components/GearStars";
import PageTitle from "@/components/PageTitle";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { brand } from "@/lib/brand";
import { GEAR, gearCategory, type GearKind, type GearListing, type GearReview } from "@/lib/gear";

const PAGE_SIZE = 20;

export default function GearDetailPage({ kind }: { kind: GearKind }) {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const info = GEAR[kind];
  const [listing, setListing] = useState<GearListing | null>(null);
  const [reviews, setReviews] = useState<GearReview[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "failed">("loading");

  // Ask for one extra so we know whether "Load more" is needed.
  async function fetchReviews(skip: number) {
    const page = await apiFetch<GearReview[]>(
      `/gear/listings/${id}/reviews?limit=${PAGE_SIZE + 1}&skip=${skip}`
    );
    setHasMore(page.length > PAGE_SIZE);
    return page.slice(0, PAGE_SIZE);
  }

  useEffect(() => {
    async function load() {
      try {
        const found = await apiFetch<GearListing>(`/gear/listings/${id}`);
        if (found.kind !== kind) return setState("missing");
        setListing(found);
        setReviews(found.approved ? await fetchReviews(0) : []);
        setState("ready");
      } catch (err) {
        const message = err instanceof Error ? err.message : "";
        setState(message === "Listing not found" ? "missing" : "failed");
      }
    }
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, kind]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const next = await fetchReviews(reviews.length);
      setReviews((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...next.filter((r) => !seen.has(r.id))];
      });
    } catch {
      // The button stays, so they can try again.
    }
    setLoadingMore(false);
  }

  const category = listing && gearCategory(kind, listing.category);
  const writeHref = `${info.reviewHref}?listing=${id}`;
  const alreadyReviewed = !!user && reviews.some((r) => r.username === user.username);

  return (
    <div className="min-h-screen">
      <Navbar rightSlot={<PublicNavActions />} showSearch />
      <PageTitle title={listing?.name} />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <Link href={info.listHref} className="text-sm hover:underline" style={{ color: brand.secondary }}>
          &larr; All {info.plural}
        </Link>

        {state !== "ready" || !listing ? (
          <p className="py-16 text-center" style={{ color: brand.textMuted }}>
            {state === "loading"
              ? "Loading..."
              : state === "missing"
                ? "We couldn't find that page."
                : "This page couldn't be loaded. Please refresh to try again."}
          </p>
        ) : (
          <>
            <section className="mt-4 rounded-2xl p-6" style={{ backgroundColor: brand.bgCard }}>
              <div className="flex flex-wrap items-start gap-5">
                <span
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl text-3xl"
                  style={{ backgroundColor: brand.bgDeep }}
                  aria-hidden
                >
                  {category?.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <h1 className="break-words text-2xl font-extrabold text-white">{listing.name}</h1>
                  <p className="mt-1 text-sm" style={{ color: brand.textMuted }}>
                    {[listing.maker && `Made by ${listing.maker}`, category?.label].filter(Boolean).join(" · ")}
                  </p>
                  {listing.website && (
                    <a
                      href={listing.website}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="mt-1 inline-block break-all text-sm hover:underline"
                      style={{ color: brand.secondary }}
                    >
                      Visit website
                    </a>
                  )}
                </div>
                {!alreadyReviewed && (
                  <Link
                    href={user ? writeHref : `/login?redirect=${encodeURIComponent(writeHref)}`}
                    className="rounded-lg px-4 py-2 text-sm font-semibold transition hover:opacity-90"
                    style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
                  >
                    Write a review
                  </Link>
                )}
              </div>

              {listing.average_rating !== null ? (
                <div className="mt-6 grid gap-6 border-t pt-6 sm:grid-cols-[auto_1fr]" style={{ borderColor: `${brand.textMuted}18` }}>
                  <div>
                    <p className="text-4xl font-extrabold text-white">{listing.average_rating.toFixed(1)}</p>
                    <GearStars score={listing.average_rating} className="mt-1 text-xl" />
                    <p className="mt-1 text-xs" style={{ color: brand.textMuted }}>
                      From {listing.review_count} checked {listing.review_count === 1 ? "review" : "reviews"}
                    </p>
                  </div>
                  <dl className="space-y-2">
                    {info.ratings.map(({ key, label }) => {
                      const score = listing.rating_averages[key];
                      if (score === undefined) return null;
                      return (
                        <div key={key} className="flex items-center gap-3 text-sm">
                          <dt className="w-36 shrink-0" style={{ color: brand.textMuted }}>{label}</dt>
                          <dd className="flex flex-1 items-center gap-3">
                            <span className="h-2 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: brand.bgDeep }} aria-hidden>
                              <span
                                className="block h-full rounded-full"
                                style={{ width: `${(score / 5) * 100}%`, backgroundColor: brand.primary }}
                              />
                            </span>
                            <span className="w-7 text-right font-bold text-white">{score.toFixed(1)}</span>
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              ) : (
                <p className="mt-6 border-t pt-4 text-sm" style={{ borderColor: `${brand.textMuted}18`, color: brand.textMuted }}>
                  No score yet. It appears once an admin has checked the first review.
                </p>
              )}
            </section>

            <h2 className="mb-4 mt-8 text-lg font-bold text-white">Patient reviews</h2>
            {reviews.length === 0 ? (
              <p className="rounded-2xl p-8 text-center text-sm" style={{ backgroundColor: brand.bgCard, color: brand.textMuted }}>
                No reviews yet.
              </p>
            ) : (
              <div className="space-y-4">
                {reviews.map((review) => (
                  <GearReviewCard key={review.id} review={review} />
                ))}
              </div>
            )}
            {hasMore && (
              <div className="mt-6 text-center">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="rounded-full border-2 px-8 py-2.5 text-sm font-semibold transition hover:opacity-90 disabled:opacity-50"
                  style={{ borderColor: brand.secondary, color: brand.secondary }}
                >
                  {loadingMore ? "Loading..." : "Load more reviews"}
                </button>
              </div>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
