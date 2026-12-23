"use client";

import { useState } from "react";
import Link from "next/link";
import GearStars from "@/components/GearStars";
import { ReviewerAvatar, RankPill } from "@/components/ReviewCard";
import { apiFetch, mediaUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { brand } from "@/lib/brand";
import { GEAR, type GearReview } from "@/lib/gear";

const REPORT_REASONS = [
  "Spam or advertising",
  "Personal or identifying details",
  "Abusive or offensive",
  "Not a genuine review",
  "Something else",
];

function ReportReview({ review }: { review: GearReview }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  async function send() {
    setState("sending");
    try {
      await apiFetch("/reports/", {
        method: "POST",
        body: JSON.stringify({
          report_type: "other",
          severity: "medium",
          title: `${review.listing_kind === "equipment" ? "Equipment" : "Supplier"} review #${review.id} reported (${review.listing_name}, by ${review.username})`.slice(0, 200),
          description: reason || "No reason given.",
          page_path: window.location.pathname,
          user_agent: navigator.userAgent.slice(0, 500),
        }),
      });
      setState("sent");
    } catch {
      setState("failed");
    }
  }

  if (state === "sent") {
    return (
      <p role="status" className="text-xs" style={{ color: brand.textMuted }}>
        Thanks. An admin will look at this review.
      </p>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Report ${review.username}'s review`}
        className="text-xs transition hover:text-white"
        style={{ color: brand.textMuted }}
      >
        Report
      </button>
    );
  }
  if (!user) {
    return (
      <p className="text-xs" style={{ color: brand.textMuted }}>
        Sign in to report a review.
      </p>
    );
  }
  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <select
        aria-label="What's wrong?"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        className="min-w-0 flex-1 rounded-lg px-2 py-2 text-xs text-white"
        style={{ backgroundColor: brand.bgDeep, border: `1px solid ${brand.textMuted}33` }}
      >
        <option value="">Choose a reason (optional)</option>
        {REPORT_REASONS.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
      <button
        type="button"
        onClick={send}
        disabled={state === "sending"}
        className="rounded-lg px-3 py-2 text-xs font-semibold transition hover:opacity-90 disabled:opacity-40"
        style={{ backgroundColor: "#f87171", color: brand.bgDeep }}
      >
        {state === "sending" ? "Sending..." : "Send report"}
      </button>
      {state === "failed" && (
        <p role="alert" className="w-full text-xs text-red-400">
          Couldn&apos;t send your report. Please try again.
        </p>
      )}
    </div>
  );
}

/** One review of a piece of equipment or a supplier. `footer` replaces the
 *  report link where the reader is the author or an admin; `title` names
 *  what was reviewed where the page doesn't already say. */
export default function GearReviewCard({
  review,
  title,
  footer,
}: {
  review: GearReview;
  title?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const photo = mediaUrl(review.photo_url);
  return (
    <article
      className="rounded-2xl p-5"
      style={{
        backgroundColor: brand.bgCard,
        border: `1px solid ${review.is_verified ? `${brand.textMuted}15` : `${brand.secondary}44`}`,
      }}
    >
      {title && <div className="mb-3 break-words text-base font-bold text-white">{title}</div>}
      <header className="flex flex-wrap items-center gap-3">
        <ReviewerAvatar username={review.username} avatarUrl={review.avatar_url} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/user/${encodeURIComponent(review.username)}`}
              className="text-sm font-semibold hover:underline"
              style={{ color: brand.primary }}
            >
              {review.username}
            </Link>
            {review.community_status && <RankPill communityStatus={review.community_status} />}
          </div>
          <p className="text-xs" style={{ color: brand.textMuted }}>
            {new Date(review.created_at).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>
        <GearStars score={review.overall_rating} className="text-xl" />
      </header>

      {review.status === "pending" && (
        <p
          className="mt-3 rounded-lg px-3 py-1.5 text-xs font-semibold"
          style={{ backgroundColor: `${brand.secondary}18`, color: brand.secondary }}
        >
          Unverified: this won&apos;t count towards the score until an admin has checked it.
        </p>
      )}

      <p className="mt-4 whitespace-pre-line break-words text-sm leading-relaxed text-white">
        {review.written_narrative}
      </p>
      {photo && (
        <a href={photo} target="_blank" rel="noopener noreferrer" className="mt-4 block w-fit">
          <img
            src={photo}
            alt={`${review.username}'s photo of ${review.listing_name}`}
            className="h-28 w-28 rounded-xl object-cover"
          />
        </a>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-4">
        {GEAR[review.listing_kind].ratings.map(({ key, label }) => (
          <div key={key}>
            <dt style={{ color: brand.textMuted }}>{label}</dt>
            <dd className="font-bold text-white">{review.ratings[key]}/5</dd>
          </div>
        ))}
      </dl>
      <footer className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: `${brand.textMuted}18` }}>
        {footer ?? <ReportReview review={review} />}
      </footer>
    </article>
  );
}
