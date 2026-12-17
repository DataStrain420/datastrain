"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { strainHref } from "@/lib/strain-url";
import Navbar, { PublicNavActions } from "@/components/Navbar";
import StrainCard, { CardData } from "@/components/StrainCard";
import ReviewCard from "@/components/ReviewCard";
import BatchMiniCard from "@/components/BatchMiniCard";
import StrainShareRow from "@/components/StrainShareRow";
import Footer from "@/components/Footer";
import { brand } from "@/lib/brand";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { terpeneSummary } from "@/lib/terpenes";

const C = brand;
const REVIEWS_PER_PAGE = 10;
const LEFT_COLUMN_MAX = 360; // matches the strain card's natural width, so
                              // the supporting boxes below it align to its edges
const BOTH_SIDES_MAX = 616; // two 300px card faces + 16px gap, front and back side by side

/* ── Types ─────────────────────────────────────────────────────────────────── */

interface Strain {
  id: number;
  name: string;
  slug?: string | null;
  aliases: string | null;
  genetics: string | null;
  strain_type: string;
  description: string | null;
  grower_id: number | null;
  grower_name: string | null;
  grower_country?: string | null;
  grower_verified?: boolean | null;
  created_at?: string;
}

/** UK 2-letter country codes for the flag emoji trick — accepts common
 *  full names our seed data uses and returns the emoji. */
function countryFlag(country: string | null | undefined): string {
  if (!country) return "";
  const map: Record<string, string> = {
    "United Kingdom": "\u{1F1EC}\u{1F1E7}",
    Canada: "\u{1F1E8}\u{1F1E6}",
    Netherlands: "\u{1F1F3}\u{1F1F1}",
    Germany: "\u{1F1E9}\u{1F1EA}",
    Australia: "\u{1F1E6}\u{1F1FA}",
    Israel: "\u{1F1EE}\u{1F1F1}",
    Portugal: "\u{1F1F5}\u{1F1F9}",
    Uruguay: "\u{1F1FA}\u{1F1FE}",
    Colombia: "\u{1F1E8}\u{1F1F4}",
    Spain: "\u{1F1EA}\u{1F1F8}",
    Denmark: "\u{1F1E9}\u{1F1F0}",
  };
  return map[country] ?? "";
}

/** Compute the pharmacological chemotype from THC:CBD ratio.
 *  Type I ≈ THC-dominant, II ≈ balanced, III ≈ CBD-dominant.
 *  Returns null when both values are missing so the chip stays hidden. */
function chemotype(thc: number | null | undefined, cbd: number | null | undefined): { label: string; hint: string } | null {
  if (thc == null || cbd == null) return null;
  if (thc <= 0 && cbd <= 0) return null;
  const ratio = cbd === 0 ? Infinity : thc / cbd;
  if (ratio >= 3) return { label: "Type I", hint: "THC-dominant (Type I chemotype)" };
  if (ratio <= 1 / 3) return { label: "Type III", hint: "CBD-dominant (Type III chemotype)" };
  return { label: "Type II", hint: "Mixed THC/CBD (Type II chemotype)" };
}

function formatFirstListed(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

interface StatEntry { name: string; percentage: number }

interface StrainStats {
  strain_id: number;
  total_strains: number;
  overall_rank: number;
  avg_thc: number;
  avg_cbd: number;
  review_count: number;
  top_conditions: StatEntry[];
  top_effects: StatEntry[];
  top_flavours: StatEntry[];
  top_terpenes: string[];
}

interface SimilarStrain {
  id: number;
  name?: string;
  strain_type?: string;
  grower_name?: string | null;
}

interface StrainPharmacy {
  id: number;
  name: string;
  location: string;
  website: string | null;
  logo_url: string | null;
  verified: boolean;
}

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

import StrainTypeIcon from "@/components/StrainTypeIcon";

/* ── Stat row helper ───────────────────────────────────────────────────────── */

function StatRow({ label, color, entries }: { label: string; color: string; entries: StatEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span
        className="shrink-0 rounded-md px-3 py-1 text-xs font-semibold text-white"
        style={{ backgroundColor: color }}
      >
        {label}
      </span>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {entries.map((e) => (
          <span key={e.name} className="text-sm text-white">
            <span style={{ color: C.primary }} className="font-semibold">{e.percentage}%</span>{" "}
            {e.name}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ── Rank hex matching the StrainCard's RankHex visual ─────────────────────── */

const HEX_PATH =
  "M219.9,66.7l-84,-47.4c-4.888,-2.799-10.912,-2.799-15.8,0l-84,47.4c-4.997,2.885-8.089,8.23-8.1,14l0,94.6c0.011,5.77,3.103,11.115,8.1,14l84,47.4c4.888,2.799,10.912,2.799,15.8,0l84,-47.4c4.997,-2.885,8.089,-8.23,8.1,-14l0,-94.6c-0.011,-5.77-3.103,-11.115-8.1,-14Z";

/** Rich rank/rating summary panel that sits on the right of the strain
 *  header. Combines the branded rank hex with the average rating, review
 *  count, percentile chip and a rank-trend indicator so the reader gets
 *  the strain's "one-line reputation" without leaving the hero. */
function RankStatsPanel({
  rank,
  totalStrains,
  reviewCount,
  avgRating,
  recentRank,
}: {
  rank: number;
  totalStrains: number;
  reviewCount: number;
  avgRating: number | null;
  recentRank: number | null;
}) {
  const isGold = rank === 1;
  const isSilver = rank >= 2 && rank <= 10;
  const isHolo = isGold || isSilver;
  const fill = isGold ? "url(#page-hex-gold)" : isSilver ? "url(#page-hex-silver)" : C.secondary;
  const textColor = isGold ? "#2a1f00" : isSilver ? "#1a1d20" : C.bgDeep;
  const stroke = isGold ? "#6b4a0e" : isSilver ? "#3a3f46" : "none";
  const accent = isGold ? "#f5d76e" : isSilver ? "#c0c8d0" : C.secondary;

  // Percentile — how highly this strain scores against the catalogue. Clamp
  // to a minimum of 1% so a #1 rank shows "Top 1%" instead of "Top 0%".
  const percentile = Math.max(1, Math.ceil((rank / Math.max(totalStrains, 1)) * 100));

  // Rank trend — recent_rank comes off the current batch card. Lower rank
  // is better, so recent < overall means the strain is climbing.
  let trend: { label: string; icon: string; color: string } | null = null;
  if (recentRank && recentRank !== rank) {
    if (recentRank < rank) trend = { label: "Rising this month", icon: "↑", color: C.primary };
    else trend = { label: "Cooling this month", icon: "↓", color: C.textMuted };
  } else if (recentRank && recentRank === rank) {
    trend = { label: "Steady this month", icon: "→", color: C.textMuted };
  }

  // Star row — five stars, filled proportional to the average rating.
  const stars = avgRating !== null
    ? [1, 2, 3, 4, 5].map((i) => {
        const diff = avgRating - i + 1;
        if (diff >= 1) return "full";
        if (diff >= 0.5) return "half";
        return "empty";
      })
    : null;

  return (
    <div
      className="w-full max-w-[220px] shrink-0 rounded-2xl p-4"
      style={{
        backgroundColor: C.bgDeep,
        border: `1px solid ${C.textMuted}22`,
        boxShadow: `inset 0 0 0 1px ${accent}18`,
      }}
    >
      {/* Rank hex + rank line */}
      <div className="flex items-center gap-3">
        <div className="relative h-14 w-14 shrink-0">
          <svg viewBox="0 0 256 256" className="absolute inset-0 h-full w-full">
            <defs>
              {isGold && (
                <linearGradient id="page-hex-gold" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#d4a942" />
                  <stop offset="40%" stopColor="#f5d76e" />
                  <stop offset="60%" stopColor="#f5d76e" />
                  <stop offset="100%" stopColor="#c9953c" />
                </linearGradient>
              )}
              {isSilver && (
                <linearGradient id="page-hex-silver" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#8a9199" />
                  <stop offset="35%" stopColor="#c0c8d0" />
                  <stop offset="55%" stopColor="#d8dee4" />
                  <stop offset="100%" stopColor="#8a9199" />
                </linearGradient>
              )}
            </defs>
            <path
              d={HEX_PATH}
              fill={fill}
              stroke={stroke}
              strokeWidth={isHolo ? 9 : 0}
              strokeLinejoin="round"
            />
          </svg>
          <span
            className="absolute inset-0 flex items-center justify-center text-lg font-black"
            style={{ color: textColor }}
          >
            {rank}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: C.textMuted }}>
            Overall rank
          </p>
          <p className="text-sm font-semibold text-white">
            #{rank} <span style={{ color: C.textMuted }}>of {totalStrains.toLocaleString()}</span>
          </p>
          <span
            className="mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold"
            style={{ backgroundColor: `${accent}22`, color: accent }}
          >
            Top {percentile}%
          </span>
        </div>
      </div>

      {/* Divider */}
      <div className="my-3 h-px w-full" style={{ backgroundColor: `${C.textMuted}22` }} />

      {/* Rating */}
      {avgRating !== null ? (
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold" style={{ color: C.primary }}>
              {avgRating.toFixed(1)}
            </span>
            <span className="text-[10px] uppercase tracking-wider" style={{ color: C.textMuted }}>
              / 5
            </span>
          </div>
          <div className="mt-1 flex items-center gap-0.5 text-sm">
            {stars!.map((s, i) => (
              <span
                key={i}
                style={{
                  color: s === "empty" ? `${C.textMuted}44` : C.primary,
                }}
              >
                {s === "half" ? "⯪" : "★"}
              </span>
            ))}
          </div>
          <p className="mt-1 text-xs" style={{ color: C.textMuted }}>
            {reviewCount.toLocaleString()} {reviewCount === 1 ? "review" : "reviews"}
          </p>
        </div>
      ) : (
        <div>
          <p className="text-sm font-semibold text-white">Not yet rated</p>
          <p className="mt-0.5 text-xs" style={{ color: C.textMuted }}>
            Be the first to review
          </p>
        </div>
      )}

      {/* Trend */}
      {trend && (
        <>
          <div className="my-3 h-px w-full" style={{ backgroundColor: `${C.textMuted}22` }} />
          <p className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: trend.color }}>
            <span aria-hidden>{trend.icon}</span>
            {trend.label}
          </p>
        </>
      )}
    </div>
  );
}

/* ── Page ───────────────────────────────────────────────────────────────────── */

export default function StrainDetailPage() {
  // The URL segment is a readable slug (/strain/amnesia-haze) or, for old
  // links, the numeric id (/strain/18). Both resolve through /strains/{ref}.
  const { id: ref } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [strain, setStrain] = useState<Strain | null>(null);
  const [stats, setStats] = useState<StrainStats | null>(null);
  const [card, setCard] = useState<CardData | null>(null);
  const [batchCards, setBatchCards] = useState<CardData[]>([]);
  const [batchApproved, setBatchApproved] = useState<Record<number, boolean>>({});
  const [reviews, setReviews] = useState<ReviewData[]>([]);
  const [reviewPage, setReviewPage] = useState(1);
  const [similarStrains, setSimilarStrains] = useState<SimilarStrain[]>([]);
  const [similarCards, setSimilarCards] = useState<CardData[]>([]);
  const [pharmacies, setPharmacies] = useState<StrainPharmacy[]>([]);
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const similarScrollRef = useRef<HTMLDivElement>(null);
  const reviewsTopRef = useRef<HTMLDivElement>(null);
  const loadedStrainRef = useRef<Strain | null>(null);

  useEffect(() => {
    // Rewriting /strain/18 to /strain/amnesia-haze changes the route param;
    // don't refetch the strain we already have.
    const loaded = loadedStrainRef.current;
    if (loaded && (ref === loaded.slug || ref === String(loaded.id))) return;

    async function load() {
      try {
        // Phase 1 — block the loading screen on the minimum needed to render
        // the hero card. Strain + stats + the batch list go in parallel; the
        // per-batch cards then fetch in parallel too instead of sequentially.
        // An id lets the other requests start straight away; a slug has to
        // be resolved to the id first.
        const strainReq = apiFetch<Strain>(`/strains/${encodeURIComponent(ref)}`);
        const id = /^\d+$/.test(ref) ? Number(ref) : (await strainReq).id;
        const [s, st, batches] = await Promise.all([
          strainReq,
          apiFetch<StrainStats>(`/strains/${id}/stats`),
          // Post-moderation: patient-submitted batches go live immediately
          // with an "Unverified" badge — so include unapproved batches in
          // the strain's batch list. approved={approved} tracked per batch
          // via approvedById lookup below.
          apiFetch<{ id: number; approved: boolean }[]>(`/batches/?strain_id=${id}`),
        ]);
        loadedStrainRef.current = s;
        setStrain(s);
        setStats(st);
        if (s.slug && ref !== s.slug) {
          const { search, hash } = window.location;
          window.history.replaceState(null, "", `/strain/${s.slug}${search}${hash}`);
        }

        const approvedById: Record<number, boolean> = {};
        for (const b of batches) approvedById[b.id] = b.approved;

        const cardResults = await Promise.all(
          batches.map((b) =>
            apiFetch<CardData>(`/batches/${b.id}/card`).catch(() => null),
          ),
        );
        const filteredCards = cardResults.filter((c): c is CardData => c !== null);
        setBatchCards(filteredCards);
        setBatchApproved(approvedById);
        // Pick the newest APPROVED batch as the featured card so the hero
        // still reflects the strain's verified state. Falls back to the
        // newest of any batches if there are no approved ones yet.
        const firstApproved = filteredCards.find((c) => approvedById[c.id]);
        setCard(firstApproved ?? filteredCards[0] ?? null);

        setLoading(false);

        // Phase 2 — similar strains + reviews load in the background.
        const [similar, strainReviews, strainPharmacies] = await Promise.all([
          apiFetch<SimilarStrain[]>(`/strains/${id}/similar?limit=12`).catch(() => []),
          apiFetch<ReviewData[]>(`/reviews/?strain_id=${id}&limit=100`).catch(() => []),
          apiFetch<StrainPharmacy[]>(`/strains/${id}/pharmacies`).catch(() => []),
        ]);
        setSimilarStrains(similar);
        setReviews(strainReviews);
        setPharmacies(strainPharmacies);

        const simCardResults = await Promise.all(
          similar.map(async (sim) => {
            const simBatches = await apiFetch<{ id: number }[]>(
              `/batches/?strain_id=${sim.id}&approved=true&limit=1`,
            ).catch(() => []);
            if (simBatches.length === 0) return null;
            return apiFetch<CardData>(`/batches/${simBatches[0].id}/card`).catch(() => null);
          }),
        );
        setSimilarCards(simCardResults.filter((c): c is CardData => c !== null));
      } catch {
        // error
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [ref]);

  // Reset to page 1 whenever the underlying reviews list changes (eg. on a
  // route change between strains while the component is still mounted).
  useEffect(() => {
    setReviewPage(1);
  }, [reviews.length]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p style={{ color: C.textMuted }}>Loading...</p>
      </div>
    );
  }

  if (!strain) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p style={{ color: C.textMuted }}>Strain not found.</p>
      </div>
    );
  }

  function scrollBatches(dir: "left" | "right") {
    scrollRef.current?.scrollBy({ left: dir === "right" ? 200 : -200, behavior: "smooth" });
  }

  function scrollSimilar(dir: "left" | "right") {
    const el = similarScrollRef.current;
    if (!el) return;
    const distance = dir === "right" ? 296 : -296;
    const duration = 400;
    const start = el.scrollLeft;
    const startTime = performance.now();

    function step(now: number) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const ease = progress < 0.5
        ? 4 * progress * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 3) / 2;
      el!.scrollLeft = start + distance * ease;
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  const totalReviewPages = Math.max(1, Math.ceil(reviews.length / REVIEWS_PER_PAGE));
  const pageStart = (reviewPage - 1) * REVIEWS_PER_PAGE;
  const pageReviews = reviews.slice(pageStart, pageStart + REVIEWS_PER_PAGE);

  function gotoPage(p: number) {
    setReviewPage(Math.max(1, Math.min(totalReviewPages, p)));
    reviewsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="min-h-screen">
      <Navbar rightSlot={<PublicNavActions />} showSearch />

      <main className="mx-auto max-w-7xl px-4 py-8">
        {/* ── Hero: strain card (left) + name/grower/chips/share (right) on
              desktop. Mobile stacks with the card on top so the visual
              anchor still leads. */}
        <div className="mb-8 flex flex-col gap-6 lg:flex-row lg:items-stretch">
          <div
            className="mx-auto w-full shrink-0 lg:mx-0"
            style={{ maxWidth: card ? BOTH_SIDES_MAX : LEFT_COLUMN_MAX }}
          >
            {card ? (
              <StrainCard card={stats ? { ...card, rank: stats.overall_rank } : card} bothSides />
            ) : (
              <div
                className="flex h-[468px] w-full items-center justify-center rounded-2xl"
                style={{ backgroundColor: C.bgCard }}
              >
                <p style={{ color: C.textMuted }}>No batch data yet</p>
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-4">
          <header
            className="flex flex-wrap items-start justify-between gap-4 rounded-2xl px-6 py-5"
            style={{ backgroundColor: C.bgCard, border: `1px solid ${C.textMuted}15` }}
          >
            <div className="min-w-0 flex-1 basis-full sm:basis-0">
              {/* Batch-first hero — the current batch is the primary
                  identity on this page; the strain is the subtitle. Reads
                  as "Batch BN-2026-003, an Aurora by Farm Gas". */}
              {card ? (
                <>
                  <p
                    className="text-[11px] font-bold uppercase tracking-widest"
                    style={{ color: C.secondary }}
                  >
                    Current batch
                  </p>
                  <h1 className="font-mono text-2xl font-extrabold text-white sm:text-3xl">
                    {card.batch_number}
                  </h1>
                  <p className="mt-1 text-sm" style={{ color: C.textMuted }}>
                    <Link
                      href={strainHref(strain.id, strain.slug)}
                      className="font-semibold transition hover:underline"
                      style={{ color: C.primary }}
                    >
                      {strain.name}
                    </Link>
                    {strain.grower_name && strain.grower_id && (
                      <>
                        {" · by "}
                        <Link
                          href={`/grower/${strain.grower_id}`}
                          className="font-semibold transition hover:underline"
                          style={{ color: C.primary }}
                        >
                          {strain.grower_name}
                        </Link>
                      </>
                    )}
                  </p>
                </>
              ) : (
                <>
                  <h1 className="text-3xl font-extrabold text-white">{strain.name}</h1>
                  {strain.grower_name && strain.grower_id && (
                    <Link
                      href={`/grower/${strain.grower_id}`}
                      className="mt-1 inline-block text-sm font-medium transition hover:underline"
                      style={{ color: C.primary }}
                    >
                      By {strain.grower_name}
                    </Link>
                  )}
                </>
              )}

              {strain.aliases && (
                <p className="mt-1 text-xs" style={{ color: C.textMuted }}>
                  Also known as: {strain.aliases}
                </p>
              )}

              {/* Batch facts row — tested date + potency + irradiation.
                  These change with every batch, so they belong up here
                  with the batch identity instead of in the "chips" below. */}
              {card && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  {card.tested_date && (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium"
                      style={{ backgroundColor: C.bgDeep, color: C.textMuted, border: `1px solid ${C.textMuted}22` }}
                      title={`Tested ${new Date(card.tested_date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`}
                    >
                      <span aria-hidden>{"\u{1F5D3}\u{FE0F}"}</span>
                      Tested {new Date(card.tested_date).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}
                    </span>
                  )}
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold"
                    style={{ backgroundColor: `${C.primary}18`, color: C.primary, border: `1px solid ${C.primary}55` }}
                  >
                    THC {card.thc_percentage}%
                  </span>
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold"
                    style={{ backgroundColor: `${C.tertiary}18`, color: C.tertiary, border: `1px solid ${C.tertiary}55` }}
                  >
                    CBD {card.cbd_percentage}%
                  </span>
                  {card.irradiated !== null && card.irradiated !== undefined && (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium"
                      style={{ backgroundColor: C.bgDeep, color: C.textMuted, border: `1px solid ${C.textMuted}22` }}
                      title={card.irradiated ? "Gamma-irradiated for sterilisation" : "Not irradiated"}
                    >
                      <span aria-hidden>{card.irradiated ? "\u{2622}\u{FE0F}" : "\u{1F33F}"}</span>
                      {card.irradiated ? "Irradiated" : "Non-irradiated"}
                    </span>
                  )}
                </div>
              )}

            {/* Description sits directly under the byline so the reader
                gets the strain's own words before the metadata chips and
                the shareables cluster below. */}
            {strain.description && (
              <p className="mt-3 text-sm leading-relaxed" style={{ color: C.textMuted }}>
                {strain.description}
              </p>
            )}

            {/* Provenance + chemotype + first-listed chips.
                MedBud pattern — surface the "who / where / when / what
                type of medication" facts right at the top of the page
                instead of burying them in a sidebar. */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              {strain.grower_country && (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium"
                  style={{ backgroundColor: C.bgDeep, color: C.textMuted, border: `1px solid ${C.textMuted}22` }}
                  title={`Produced in ${strain.grower_country}`}
                >
                  <span aria-hidden>{countryFlag(strain.grower_country)}</span>
                  Produced in {strain.grower_country}
                </span>
              )}
              {strain.grower_verified && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold"
                  style={{ backgroundColor: `${C.primary}18`, color: C.primary, border: `1px solid ${C.primary}55` }}
                  title="Verified grower"
                >
                  {"\u{2705}"} Verified grower
                </span>
              )}
              {(() => {
                const ct = chemotype(stats?.avg_thc, stats?.avg_cbd);
                if (!ct) return null;
                return (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold"
                    style={{ backgroundColor: `${C.secondary}18`, color: C.secondary, border: `1px solid ${C.secondary}55` }}
                    title={ct.hint}
                  >
                    {"\u{1F9EA}"} {ct.label}
                  </span>
                );
              })()}
              {strain.created_at && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1"
                  style={{ backgroundColor: C.bgDeep, color: C.textMuted, border: `1px solid ${C.textMuted}22` }}
                  title={`First listed on DataStrain ${new Date(strain.created_at).toLocaleDateString("en-GB")}`}
                >
                  {"\u{1F5D3}\u{FE0F}"} Listed {formatFirstListed(strain.created_at)}
                </span>
              )}
            </div>

            {/* Share row — one-tap out to common places patients share links.
                Kept as icon-only pill row so it doesn't dominate the header. */}
            <StrainShareRow name={strain.name} />
          </div>
            {stats && (() => {
              const r = card
                ? [
                    card.avg_appearance_rating,
                    card.avg_aroma_rating,
                    card.avg_moisture_rating,
                    card.avg_flavour_rating,
                    card.avg_effect_rating,
                  ]
                : [];
              const ratings = r.filter((v): v is number => typeof v === "number");
              const avg = ratings.length === 5 ? ratings.reduce((a, b) => a + b, 0) / 5 : null;
              return (
                <RankStatsPanel
                  rank={stats.overall_rank}
                  totalStrains={stats.total_strains}
                  reviewCount={stats.review_count}
                  avgRating={avg}
                  recentRank={card?.recent_rank ?? null}
                />
              );
            })()}
          </header>

            {/* Info blocks that sit next to the card on desktop —
                aggregated stats, terpenes, genetics and description all
                live here so the reader can absorb the strain's identity in
                one glance before dropping into the batches / pharmacies /
                reviews content further down the page. */}

            {/* What people are saying + Terpene profile — side-by-side on
                desktop so the reader gets a lightweight "vibe" (effects /
                conditions / flavours) alongside the objective chemistry
                (terpene bar chart, same visual language as the card back). */}
            {((stats && stats.review_count > 0) || (card && card.top_terpenes.length > 0)) && (
              <div className="grid flex-1 gap-4 md:grid-cols-3">
                {stats && stats.review_count > 0 && (
                  <div
                    className="space-y-3 rounded-2xl p-5 md:col-span-2"
                    style={{ backgroundColor: C.bgCard, border: `1px solid ${C.textMuted}15` }}
                  >
                    <p className="text-sm" style={{ color: C.textMuted }}>
                      What people are saying...
                    </p>
                    <StatRow label="Helps With" color={C.success} entries={stats.top_conditions} />
                    <StatRow label="Effects" color={C.secondary} entries={stats.top_effects} />
                    <StatRow label="Flavours" color={C.tertiary} entries={stats.top_flavours} />
                  </div>
                )}

                {card && card.top_terpenes.length > 0 && (
                  <div
                    className="rounded-2xl p-5 md:col-span-1"
                    style={{ backgroundColor: C.bgCard, border: `1px solid ${C.textMuted}15` }}
                  >
                    <p className="mb-3 text-xs font-bold uppercase tracking-widest" style={{ color: C.textMuted }}>
                      Terpene Profile
                    </p>
                    {card.top_terpenes.map((t) => (
                      <div key={t.terpene_name} className="mb-1.5 flex items-center gap-2">
                        <span
                          className="w-20 shrink-0 cursor-help text-xs text-white underline decoration-dotted decoration-1 underline-offset-2"
                          title={terpeneSummary(t.terpene_name)}
                        >
                          {t.terpene_name}
                        </span>
                        <div
                          className="h-1.5 flex-1 rounded-full"
                          style={{ backgroundColor: `${C.textMuted}22` }}
                        >
                          <div
                            className="h-1.5 rounded-full"
                            style={{
                              width: `${Math.min(t.percentage * 50, 100)}%`,
                              background: `linear-gradient(90deg, ${C.secondary}, ${C.primary})`,
                            }}
                          />
                        </div>
                        <span className="w-10 shrink-0 text-right text-xs text-white">
                          {t.percentage}%
                        </span>
                      </div>
                    ))}

                    {/* Genetics sits inside the terpene card so both pieces
                        of "what this strain is made of" live together. */}
                    {strain.genetics && (
                      <>
                        <div className="my-3 h-px w-full" style={{ backgroundColor: `${C.textMuted}22` }} />
                        <p className="mb-1 text-xs font-bold uppercase tracking-widest" style={{ color: C.textMuted }}>
                          Genetics
                        </p>
                        <p className="text-sm text-white">{strain.genetics}</p>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Most Recent Batches — full-width horizontal row so the
              batches read as a sequence rather than a stack. */}
        {batchCards.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-white">
              Most Recent Batches
            </h2>
            <div className="relative">
              <div
                ref={scrollRef}
                className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide"
                style={{ scrollbarWidth: "none" }}
              >
                {batchCards.map((bc) => (
                  <BatchMiniCard
                    key={bc.id}
                    id={bc.id}
                    batchNumber={bc.batch_number}
                    growerName={bc.grower_name}
                    growerId={bc.grower_id ?? undefined}
                    approved={batchApproved[bc.id] ?? true}
                    avgRating={
                      bc.avg_appearance_rating && bc.avg_aroma_rating && bc.avg_moisture_rating && bc.avg_flavour_rating && bc.avg_effect_rating
                        ? (bc.avg_appearance_rating + bc.avg_aroma_rating + bc.avg_moisture_rating + bc.avg_flavour_rating + bc.avg_effect_rating) / 5
                        : 0
                    }
                  />
                ))}
              </div>
              {batchCards.length > 2 && (
                <button
                  onClick={() => scrollBatches("right")}
                  className="absolute -right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full transition hover:opacity-80"
                  style={{ backgroundColor: C.primary }}
                  aria-label="Scroll batches right"
                >
                  <svg className="h-4 w-4" fill="none" stroke={C.bgDeep} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              )}
            </div>
          </section>
        )}

        {/* ── Where to get it — pharmacies that dispense this strain */}
        {pharmacies.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-white">
              Where to Get It
            </h2>
            <div
              className="rounded-2xl p-4"
              style={{ backgroundColor: C.bgCard, border: `1px solid ${C.textMuted}15` }}
            >
              <p className="mb-3 text-xs" style={{ color: C.textMuted }}>
                UK pharmacies currently dispensing batches of {strain.name}.
              </p>
              <div className="flex flex-wrap gap-2">
                {pharmacies.map((p) => (
                  <Link
                    key={p.id}
                    href={`/pharmacy/${p.id}`}
                    className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition hover:brightness-125"
                    style={{
                      backgroundColor: `${C.primary}15`,
                      color: C.primary,
                      border: `1px solid ${C.primary}44`,
                    }}
                  >
                    <span>{"\u{1F3E5}"}</span>
                    <span>{p.name}</span>
                    {p.verified && <span title="Verified pharmacy">{"\u{2705}"}</span>}
                    <span aria-hidden style={{ opacity: 0.6 }}>{"→"}</span>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ── Reviews — full width; the cards themselves flow into two
              columns on desktop so the section fills the viewport width. */}
        <section ref={reviewsTopRef} id="reviews" className="mb-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-white">
              Reviews{reviews.length > 0 && ` (${reviews.length})`}
            </h2>
            <Link
              href={user ? "/portal/review/new" : "/login"}
              className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition hover:opacity-90"
              style={{ backgroundColor: C.primary, color: C.bgDeep }}
            >
              {user ? "Write a Review" : "Sign in to Review"}
            </Link>
          </div>

          {reviews.length === 0 ? (
            <div
              className="flex items-center justify-center rounded-2xl p-8 text-center"
              style={{ backgroundColor: C.bgCard, border: `1px solid ${C.textMuted}15` }}
            >
              <p className="text-sm" style={{ color: C.textMuted }}>
                No reviews yet. Be the first!
              </p>
            </div>
          ) : (
            <>
              <div className="columns-1 gap-4 lg:columns-2">
                {pageReviews.map((r) => (
                    <ReviewCard
                      key={r.id}
                      id={r.id}
                      username={r.username || "Anonymous"}
                      avatarUrl={r.avatar_url}
                      communityStatus={r.community_status}
                      strainName={r.strain_name || strain.name}
                      strainId={strain.id}
                      strainSlug={strain.slug}
                      batchNumber={r.batch_number || ""}
                      batchId={r.batch_id}
                      growerName={r.grower_name || strain.grower_name || ""}
                      growerId={r.grower_id ?? strain.grower_id ?? undefined}
                      ratings={{
                        appearance: r.appearance_rating,
                        aroma: r.aroma_rating,
                        moisture: r.moisture_rating,
                        flavour: r.flavour_rating,
                        effect: r.effect_rating,
                      }}
                      narrative={r.written_narrative}
                      photos={[r.photo_product_url, r.photo_closeup_url, r.photo_packaging_url].filter((u): u is string => !!u)}
                      effects={r.effects || []}
                      flavours={r.flavours || []}
                      conditions={(r.condition_ratings || []).map((c) => c.condition_name)}
                      helpfulVotes={r.helpful_votes}
                      createdAt={r.created_at}
                      verified={r.is_verified ?? true}
                    />
                  ))}
                </div>

                {totalReviewPages > 1 && (
                  <div className="mt-6 flex items-center justify-center gap-3">
                    <button
                      onClick={() => gotoPage(reviewPage - 1)}
                      disabled={reviewPage === 1}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold transition hover:opacity-90 disabled:opacity-40"
                      style={{
                        backgroundColor: C.bgCard,
                        border: `1px solid ${C.textMuted}33`,
                        color: C.textMuted,
                      }}
                    >
                      ‹ Prev
                    </button>
                    <span className="text-xs font-medium" style={{ color: C.textMuted }}>
                      Page {reviewPage} of {totalReviewPages}
                    </span>
                    <button
                      onClick={() => gotoPage(reviewPage + 1)}
                      disabled={reviewPage === totalReviewPages}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold transition hover:opacity-90 disabled:opacity-40"
                      style={{
                        backgroundColor: C.bgCard,
                        border: `1px solid ${C.textMuted}33`,
                        color: C.textMuted,
                      }}
                    >
                      Next ›
                    </button>
                  </div>
                )}
              </>
            )}
        </section>

        {/* ── Prescription CTA — links out to /clinics regardless of
              whether pharmacies were found, since patients need a
              prescription before any pharmacy will dispense. */}
        <section className="mb-8">
          <div
            className="flex flex-col gap-3 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between"
            style={{
              backgroundColor: `${C.secondary}12`,
              border: `1px solid ${C.secondary}44`,
            }}
          >
            <div>
              <h3 className="text-base font-bold text-white">Need a prescription?</h3>
              <p className="mt-0.5 text-sm" style={{ color: C.textMuted }}>
                See the UK clinics that can assess and prescribe medical cannabis.
              </p>
            </div>
            <Link
              href="/clinics"
              className="inline-flex shrink-0 items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition hover:brightness-110"
              style={{ backgroundColor: C.secondary, color: C.bgDeep }}
            >
              Browse clinics
              <span aria-hidden>{"→"}</span>
            </Link>
          </div>
        </section>

        {/* ── Similar Strains (full width, unchanged) ──────────────────── */}
        {similarCards.length > 0 && (
          <section className="mb-12">
            <h2 className="mb-6 text-xl font-bold text-white">
              Similar Strains
            </h2>
            <div className="relative">
              <button
                onClick={() => scrollSimilar("left")}
                className="absolute -left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full transition hover:opacity-80"
                style={{ backgroundColor: C.primary }}
                aria-label="Scroll similar strains left"
              >
                <svg className="h-5 w-5" fill="none" stroke={C.bgDeep} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
                </svg>
              </button>

              <div
                ref={similarScrollRef}
                className="flex gap-4 overflow-x-auto px-6 pb-2"
                style={{ scrollbarWidth: "none" }}
              >
                {similarCards.map((c) => (
                  <div key={c.id} className="flex-shrink-0">
                    <StrainCard card={c} />
                  </div>
                ))}
              </div>

              <button
                onClick={() => scrollSimilar("right")}
                className="absolute -right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full transition hover:opacity-80"
                style={{ backgroundColor: C.primary }}
                aria-label="Scroll similar strains right"
              >
                <svg className="h-5 w-5" fill="none" stroke={C.bgDeep} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </section>
        )}

        {/* ── Community contributions — always visible so patients know
              they can help correct the record. MedBud pattern. Simple
              mailto/prefilled review flow for now — a proper submission
              form is a later iteration. */}
        <section className="mt-12 mb-4">
          <div
            className="grid gap-3 rounded-2xl p-5 sm:grid-cols-2"
            style={{ backgroundColor: C.bgCard, border: `1px solid ${C.textMuted}15` }}
          >
            <a
              href={`mailto:corrections@datastrain.co.uk?subject=${encodeURIComponent(`Correction for ${strain.name}`)}&body=${encodeURIComponent(`Strain: ${strain.name}\nURL: ${typeof window !== "undefined" ? window.location.href : ""}\n\nWhat's wrong:\n\n\nSuggested correction:\n`)}`}
              className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition hover:brightness-125"
              style={{ backgroundColor: C.bgDeep, color: C.textMuted, border: `1px solid ${C.textMuted}22` }}
            >
              <span className="text-lg" aria-hidden>{"\u{270F}\u{FE0F}"}</span>
              <div className="flex flex-col leading-tight">
                <span className="text-white">Submit a correction</span>
                <span className="text-xs" style={{ color: C.textMuted }}>
                  Spot something wrong on this page? Tell us.
                </span>
              </div>
            </a>
            <Link
              href={user ? "/portal/review/new" : "/register?redirect=/portal/review/new"}
              className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition hover:brightness-125"
              style={{ backgroundColor: `${C.primary}18`, color: C.primary, border: `1px solid ${C.primary}55` }}
            >
              <span className="text-lg" aria-hidden>{"\u{1F4F8}"}</span>
              <div className="flex flex-col leading-tight">
                <span className="text-white">Submit a photo review</span>
                <span className="text-xs" style={{ color: C.textMuted }}>
                  Add your own batch photos + rating.
                </span>
              </div>
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
