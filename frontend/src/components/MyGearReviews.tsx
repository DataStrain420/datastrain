"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import GearReviewCard from "@/components/GearReviewCard";
import { apiFetch } from "@/lib/api";
import { brand } from "@/lib/brand";
import { GEAR, gearHref, type GearReview } from "@/lib/gear";

/** The signed-in patient's own equipment and supplier reviews, including
 *  ones other people can't see yet. */
export default function MyGearReviews() {
  const [reviews, setReviews] = useState<GearReview[] | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<GearReview[]>("/gear/reviews/mine")
      .then(setReviews)
      .catch(() => setError("Your equipment and supplier reviews couldn't be loaded."));
  }, []);

  async function remove(id: number) {
    setError("");
    if (confirming !== id) return setConfirming(id);
    try {
      await apiFetch(`/gear/reviews/${id}`, { method: "DELETE" });
      setReviews((prev) => prev?.filter((r) => r.id !== id) ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete it. Please try again.");
    }
    setConfirming(null);
  }

  return (
    <>
      {error && <p role="alert" className="mb-3 text-sm text-red-400">{error}</p>}
      {reviews?.length === 0 && (
        <div className="rounded-xl p-6 text-center text-sm" style={{ backgroundColor: brand.bgCard, color: brand.textMuted }}>
          <p>No equipment or supplier reviews yet.</p>
          <p className="mt-3 flex flex-wrap justify-center gap-4 font-semibold" style={{ color: brand.secondary }}>
            <Link href={GEAR.equipment.reviewHref} className="hover:underline">Review equipment</Link>
            <Link href={GEAR.supplier.reviewHref} className="hover:underline">Review a supplier</Link>
          </p>
        </div>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {reviews?.map((r) => (
          <GearReviewCard
            key={r.id}
            review={r}
            title={
              r.listing_approved ? (
                <Link href={gearHref(r.listing_kind, r.listing_id)} className="hover:underline">{r.listing_name}</Link>
              ) : (
                r.listing_name
              )
            }
            footer={
              <>
                <p className="flex-1 text-xs" style={{ color: brand.textMuted }}>
                  {r.status === "rejected"
                    ? `Removed by an admin.${r.rejection_reason ? ` Reason: ${r.rejection_reason}` : ""}`
                    : !r.listing_approved
                      ? "Only you can see this until an admin adds it to the list."
                      : r.is_verified
                        ? "Checked and counted in the score."
                        : ""}
                </p>
                {!r.is_verified && (
                  <button
                    type="button"
                    onClick={() => remove(r.id)}
                    onBlur={() => setConfirming(null)}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold"
                    style={{
                      border: "1px solid #f8717166",
                      backgroundColor: confirming === r.id ? "#f87171" : "transparent",
                      color: confirming === r.id ? brand.bgDeep : "#f87171",
                    }}
                  >
                    {confirming === r.id ? "Delete it?" : "Delete"}
                  </button>
                )}
              </>
            }
          />
        ))}
      </div>
    </>
  );
}
