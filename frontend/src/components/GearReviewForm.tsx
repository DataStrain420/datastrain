"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import GearListingFields, { EMPTY_GEAR_DRAFT } from "@/components/GearListingFields";
import PhotoUpload from "@/components/PhotoUpload";
import StarRating from "@/components/StarRating";
import { apiFetch } from "@/lib/api";
import { brand } from "@/lib/brand";
import { GEAR, gearHref, type GearKind, type GearListing, type GearReview } from "@/lib/gear";

const MIN_STORY = 20;

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl p-5 sm:p-6" style={{ backgroundColor: brand.bgCard, border: `1px solid ${brand.textMuted}22` }}>
      <h2 className="text-base font-bold text-white sm:text-lg">{title}</h2>
      {hint && <p className="mt-0.5 text-sm" style={{ color: brand.textMuted }}>{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Done({ review }: { review: GearReview }) {
  const { listing_kind: kind, listing_name: name } = review;
  return (
    <div className="rounded-2xl p-8 text-center" style={{ backgroundColor: brand.bgCard, border: `1px solid ${brand.primary}33` }}>
      <h1 className="text-2xl font-extrabold text-white">Thanks for your review</h1>
      <p className="mx-auto mt-3 max-w-md text-sm" style={{ color: brand.textMuted }}>
        {review.listing_approved
          ? `It's on the ${name} page now, marked as unverified. It counts towards the score once an admin has checked it.`
          : `${name} is new to DataStrain, so an admin will check it first. Your review appears once it's listed.`}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href={review.listing_approved ? gearHref(kind, review.listing_id) : GEAR[kind].listHref}
          className="rounded-lg px-5 py-2.5 text-sm font-semibold transition hover:opacity-90"
          style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
        >
          {review.listing_approved ? "See your review" : `See all ${GEAR[kind].plural}`}
        </Link>
        <Link
          href="/portal/dashboard"
          className="rounded-lg border px-5 py-2.5 text-sm font-semibold transition hover:brightness-110"
          style={{ borderColor: `${brand.secondary}66`, color: brand.secondary }}
        >
          Go to your dashboard
        </Link>
      </div>
    </div>
  );
}

function ReviewForm({ kind }: { kind: GearKind }) {
  const info = GEAR[kind];
  const requested = Number(useSearchParams().get("listing")) || null;
  const [listings, setListings] = useState<GearListing[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [listingId, setListingId] = useState<number | null>(requested);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(EMPTY_GEAR_DRAFT);
  const [overall, setOverall] = useState(0);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [story, setStory] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [genuine, setGenuine] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<GearReview | null>(null);

  useEffect(() => {
    apiFetch<GearListing[]>(`/gear/listings?kind=${kind}&sort=name`)
      .then((items) => {
        setListings(items);
        // An old or wrong link: fall back to an empty choice.
        setListingId((id) => (items.some((x) => x.id === id) ? id : null));
        if (items.length === 0) setAdding(true);
      })
      .catch(() => {
        setListings([]);
        setLoadFailed(true);
      });
  }, [kind]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!adding && !listingId) return setError(`Choose what you're reviewing, or add it if it isn't listed.`);
    if (!overall || info.ratings.some(({ key }) => !ratings[key])) return setError("Give every category a star rating.");
    if (story.trim().length < MIN_STORY) return setError(`Write at least ${MIN_STORY} characters about your experience.`);
    if (!genuine) return setError("Tick the box to confirm this is your own experience.");

    setSending(true);
    try {
      let target = listingId;
      if (adding) {
        // Sending the same new listing twice returns the first one, so a
        // retry after a failed review is safe.
        const created = await apiFetch<GearListing>("/gear/listings", {
          method: "POST",
          body: JSON.stringify({ kind, ...draft }),
        });
        target = created.id;
      }
      const form = new FormData();
      form.append("overall_rating", String(overall));
      form.append("ratings", JSON.stringify(ratings));
      form.append("written_narrative", story.trim());
      form.append("confirmed_genuine", "true");
      if (photo) form.append("photo", photo);
      setDone(await apiFetch<GearReview>(`/gear/listings/${target}/reviews`, { method: "POST", body: form }));
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send your review. Please try again.");
    }
    setSending(false);
  }

  if (done) return <Done review={done} />;

  return (
    <form onSubmit={submit} className="space-y-5">
      <header>
        <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
          {kind === "equipment" ? "Review equipment" : "Review a supplier"}
        </h1>
        <p className="mt-2 text-sm" style={{ color: brand.textMuted }}>
          {kind === "equipment"
            ? "Tell other patients how it works day to day."
            : "Tell other patients what it was like to buy from them. This is for equipment shops, not pharmacies."}
        </p>
      </header>

      <Section title={kind === "equipment" ? "What are you reviewing?" : "Which shop are you reviewing?"}>
        {loadFailed && (
          <p role="alert" className="mb-3 text-sm text-red-400">
            The list couldn&apos;t be loaded. Please refresh to try again.
          </p>
        )}
        {adding ? (
          <>
            <GearListingFields kind={kind} value={draft} onChange={setDraft} />
            <p className="mt-3 text-xs" style={{ color: brand.textMuted }}>
              {kind === "equipment"
                ? "An admin checks new entries before they appear. We don't list pipes, bongs or papers, because smoking prescribed cannabis is illegal."
                : "An admin checks new entries before they appear. We don't list anyone who sells cannabis."}
            </p>
          </>
        ) : (
          <select
            aria-label={kind === "equipment" ? "Equipment" : "Shop"}
            value={listingId ?? ""}
            disabled={!listings}
            onChange={(e) => setListingId(Number(e.target.value) || null)}
            className="w-full rounded-lg px-3 py-3 text-sm text-white focus:outline-none focus:ring-2"
            style={{ backgroundColor: brand.bgDeep, border: `1px solid ${brand.textMuted}33` }}
          >
            <option value="">{listings ? "Choose one" : "Loading..."}</option>
            {listings?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.maker ? `${x.name} (${x.maker})` : x.name}
              </option>
            ))}
          </select>
        )}
        {!!listings?.length && (
          <button
            type="button"
            onClick={() => setAdding(!adding)}
            className="mt-3 text-sm font-semibold hover:underline"
            style={{ color: brand.secondary }}
          >
            {adding ? "Choose from the list instead" : "It isn't listed"}
          </button>
        )}
      </Section>

      <Section title="Your ratings">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <StarRating label="Overall" value={overall} onChange={setOverall} />
          </div>
          {info.ratings.map(({ key, label }) => (
            <StarRating
              key={key}
              label={label}
              value={ratings[key] ?? 0}
              onChange={(v) => setRatings((prev) => ({ ...prev, [key]: v }))}
            />
          ))}
        </div>
      </Section>

      <Section
        title="Your experience"
        hint="What went well, and what didn't? This is public, so please leave out your medical details."
      >
        <textarea
          aria-label="Your experience"
          value={story}
          onChange={(e) => setStory(e.target.value)}
          rows={5}
          maxLength={3000}
          className="w-full rounded-lg px-3 py-3 text-sm text-white focus:outline-none focus:ring-2"
          style={{ backgroundColor: brand.bgDeep, border: `1px solid ${brand.textMuted}33` }}
        />
        <div className="mt-4 flex w-32 flex-col">
          <PhotoUpload label="Add" sublabel="Photo" hint="Optional" file={photo} onChange={setPhoto} />
          {photo && (
            <button
              type="button"
              onClick={() => setPhoto(null)}
              className="mt-2 text-xs hover:underline"
              style={{ color: brand.textMuted }}
            >
              Remove photo
            </button>
          )}
        </div>
      </Section>

      <label className="flex items-start gap-3 px-1 text-sm text-white">
        <input
          type="checkbox"
          checked={genuine}
          onChange={(e) => setGenuine(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0"
          style={{ accentColor: brand.primary }}
        />
        This is my own experience. I don&apos;t work for the company, and nobody paid me or gave me anything for this review.
      </label>

      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      <button
        type="submit"
        disabled={sending || loadFailed}
        className="w-full rounded-lg px-6 py-3 text-sm font-bold transition hover:opacity-90 disabled:opacity-50 sm:w-auto"
        style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
      >
        {sending ? "Sending..." : "Send review"}
      </button>
    </form>
  );
}

export default function GearReviewForm({ kind }: { kind: GearKind }) {
  return (
    <div className="mx-auto max-w-2xl pb-16">
      <Suspense fallback={null}>
        <ReviewForm kind={kind} />
      </Suspense>
    </div>
  );
}
