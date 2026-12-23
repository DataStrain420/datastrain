"use client";

import { useCallback, useEffect, useState } from "react";
import Navbar, { PublicNavActions } from "@/components/Navbar";
import ReviewCard from "@/components/ReviewCard";
import Footer from "@/components/Footer";
import { brand } from "@/lib/brand";
import { apiFetch } from "@/lib/api";

// Every review on the site, newest first, loaded a page at a time. The home
// page's "View All Reviews" button lands here.

const PAGE_SIZE = 24;

interface ReviewData {
  id: number;
  username: string | null;
  avatar_url: string | null;
  community_status: string | null;
  batch_id: number;
  strain_id: number | null;
  strain_name: string | null;
  batch_number: string | null;
  grower_id: number | null;
  grower_name: string | null;
  appearance_rating: number;
  aroma_rating: number;
  moisture_rating: number;
  flavour_rating: number;
  effect_rating: number;
  written_narrative: string | null;
  photo_product_url: string | null;
  photo_closeup_url: string | null;
  photo_packaging_url: string | null;
  effects: string[] | null;
  flavours: string[] | null;
  condition_ratings: { condition_name: string; efficacy_rating: number }[];
  helpful_votes: number;
  is_verified?: boolean;
  created_at: string;
}

export default function AllReviewsPage() {
  const [reviews, setReviews] = useState<ReviewData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState(false);

  const loadPage = useCallback(async (skip: number) => {
    // Ask for one extra so we know whether a "Load more" button is needed.
    const page = await apiFetch<ReviewData[]>(`/reviews/?limit=${PAGE_SIZE + 1}&skip=${skip}`);
    setHasMore(page.length > PAGE_SIZE);
    return page.slice(0, PAGE_SIZE);
  }, []);

  useEffect(() => {
    loadPage(0)
      .then(setReviews)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [loadPage]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const next = await loadPage(reviews.length);
      setReviews((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...next.filter((r) => !seen.has(r.id))];
      });
    } catch {
      setError(true);
    }
    setLoadingMore(false);
  }

  return (
    <div className="min-h-screen">
      <Navbar rightSlot={<PublicNavActions />} showSearch />
      <main className="mx-auto max-w-7xl px-4 py-8">
        <h1 className="mb-2 text-3xl font-extrabold text-white">All Reviews</h1>
        <p className="mb-8 text-sm" style={{ color: brand.textMuted }}>
          Every patient review on DataStrain, newest first.
        </p>

        {loading ? (
          <p className="py-12 text-center text-sm" style={{ color: brand.textMuted }}>
            Loading reviews...
          </p>
        ) : error && reviews.length === 0 ? (
          <p className="py-12 text-center text-sm" style={{ color: brand.textMuted }}>
            Reviews couldn&apos;t be loaded. Please refresh to try again.
          </p>
        ) : reviews.length === 0 ? (
          <p className="py-12 text-center text-sm" style={{ color: brand.textMuted }}>
            No reviews yet.
          </p>
        ) : (
          <>
            <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
              {reviews.map((r) => (
                <ReviewCard
                  key={r.id}
                  id={r.id}
                  username={r.username || "Anonymous"}
                  avatarUrl={r.avatar_url}
                  communityStatus={r.community_status}
                  strainName={r.strain_name || "Unknown Strain"}
                  strainId={r.strain_id ?? undefined}
                  batchNumber={r.batch_number || ""}
                  batchId={r.batch_id}
                  growerName={r.grower_name || "Unknown Grower"}
                  growerId={r.grower_id ?? undefined}
                  ratings={{
                    appearance: r.appearance_rating,
                    aroma: r.aroma_rating,
                    moisture: r.moisture_rating,
                    flavour: r.flavour_rating,
                    effect: r.effect_rating,
                  }}
                  narrative={r.written_narrative}
                  photos={[r.photo_product_url, r.photo_closeup_url, r.photo_packaging_url].filter(
                    (u): u is string => !!u
                  )}
                  effects={r.effects || []}
                  flavours={r.flavours || []}
                  conditions={(r.condition_ratings || []).map((c) => c.condition_name)}
                  helpfulVotes={r.helpful_votes}
                  createdAt={r.created_at}
                  verified={r.is_verified ?? true}
                />
              ))}
            </div>
            {hasMore && (
              <div className="mt-8 text-center">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="inline-block rounded-full border-2 px-8 py-2.5 text-sm font-semibold transition hover:opacity-90 disabled:opacity-50"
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
