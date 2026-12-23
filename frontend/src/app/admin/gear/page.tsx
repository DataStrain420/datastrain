"use client";

import { useCallback, useEffect, useState } from "react";
import GearListingFields, { EMPTY_GEAR_DRAFT, type GearListingDraft } from "@/components/GearListingFields";
import GearReviewCard from "@/components/GearReviewCard";
import { adminFetch } from "@/lib/admin-api";
import { brand } from "@/lib/brand";
import { GEAR, gearCategory, type GearKind, type GearListing, type GearReview } from "@/lib/gear";

const C = brand;
const KINDS: GearKind[] = ["equipment", "supplier"];
const button = "rounded-lg px-4 py-2 text-sm font-bold transition hover:opacity-90 disabled:opacity-40";
const primary = { backgroundColor: C.primary, color: C.bgDeep };
const quiet = { border: `1px solid ${C.secondary}66`, color: C.secondary };
const danger = { border: "1px solid #f8717166", color: "#f87171" };
const dangerNow = { border: "1px solid #f87171", backgroundColor: "#f87171", color: C.bgDeep };

function message(err: unknown) {
  return err instanceof Error ? err.message : "Couldn't save. Please try again.";
}

function toDraft(x: GearListing): GearListingDraft {
  return { name: x.name, category: x.category, maker: x.maker ?? "", website: x.website ?? "" };
}

function ListingRow({ listing, onChanged }: { listing: GearListing; onChanged: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => toDraft(listing));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(options: RequestInit) {
    setBusy(true);
    setError("");
    try {
      await adminFetch(`/gear/admin/listings/${listing.id}`, options);
      setOpen(false);
      await onChanged();
    } catch (err) {
      setError(message(err));
    }
    setConfirming(false);
    setBusy(false);
  }

  return (
    <li className="px-4 py-3" style={{ borderTop: `1px solid ${C.textMuted}15` }}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-semibold text-white">{listing.name}</p>
          <p className="break-all text-xs" style={{ color: C.textMuted }}>
            {[listing.maker, gearCategory(listing.kind, listing.category)?.label, listing.website]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {!listing.approved && (
          <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ backgroundColor: `${C.secondary}22`, color: C.secondary }}>
            Waiting
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            setDraft(toDraft(listing));
            setOpen(!open);
          }}
          aria-expanded={open}
          aria-label={`${listing.approved ? "Edit" : "Check"} ${listing.name}`}
          className={button}
          style={quiet}
        >
          {open ? "Close" : listing.approved ? "Edit" : "Check"}
        </button>
      </div>
      {open && (
        <form
          className="mt-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run({ method: "PUT", body: JSON.stringify({ kind: listing.kind, ...draft }) });
          }}
        >
          <GearListingFields kind={listing.kind} value={draft} onChange={setDraft} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className={button} style={primary}>
              {listing.approved ? "Save changes" : "Approve and show it"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => (confirming ? void run({ method: "DELETE" }) : setConfirming(true))}
              onBlur={() => setConfirming(false)}
              className={button}
              style={confirming ? dangerNow : danger}
            >
              {confirming ? "Remove it and its unchecked reviews?" : "Remove"}
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-400">{error}</p>}
    </li>
  );
}

function AddListing({ kind, onChanged }: { kind: GearKind; onChanged: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_GEAR_DRAFT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={button} style={quiet}>
        {kind === "equipment" ? "Add equipment" : "Add a supplier"}
      </button>
    );
  }
  return (
    <form
      className="w-full space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await adminFetch("/gear/listings", { method: "POST", body: JSON.stringify({ kind, ...draft }) });
          setDraft(EMPTY_GEAR_DRAFT);
          setOpen(false);
          await onChanged();
        } catch (err) {
          setError(message(err));
        }
        setBusy(false);
      }}
    >
      <GearListingFields kind={kind} value={draft} onChange={setDraft} />
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={button} style={primary}>Add and show it</button>
        <button type="button" onClick={() => setOpen(false)} className={button} style={{ color: C.textMuted }}>Cancel</button>
      </div>
    </form>
  );
}

function ReviewActions({ review, onChanged }: { review: GearReview; onChanged: () => Promise<void> }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function moderate(action: "approve" | "reject") {
    setBusy(true);
    setError("");
    try {
      await adminFetch(`/gear/admin/reviews/${review.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action, rejection_reason: action === "reject" ? reason.trim() || null : null }),
      });
      await onChanged();
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  return (
    <>
      {rejecting ? (
        <>
          <input
            aria-label="Reason, shown to the reviewer"
            placeholder="Reason, shown to the reviewer"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="min-w-0 flex-1 rounded-lg px-3 py-2 text-sm text-white"
            style={{ backgroundColor: C.bgDeep, border: `1px solid ${C.textMuted}33` }}
          />
          <button type="button" disabled={busy} onClick={() => moderate("reject")} className={button} style={dangerNow}>Reject it</button>
          <button type="button" onClick={() => setRejecting(false)} className={button} style={{ color: C.textMuted }}>Cancel</button>
        </>
      ) : (
        <>
          <button type="button" disabled={busy || !review.listing_approved} onClick={() => moderate("approve")} className={button} style={primary}>Approve</button>
          <button type="button" disabled={busy} onClick={() => setRejecting(true)} className={button} style={danger}>Reject</button>
          {!review.listing_approved && (
            <span className="text-xs" style={{ color: C.textMuted }}>Approve its listing below first.</span>
          )}
        </>
      )}
      {error && <p role="alert" className="w-full text-sm text-red-400">{error}</p>}
    </>
  );
}

export default function AdminGearPage() {
  const [listings, setListings] = useState<GearListing[] | null>(null);
  const [reviews, setReviews] = useState<GearReview[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [l, r] = await Promise.all([
        adminFetch<GearListing[]>("/gear/admin/listings"),
        adminFetch<GearReview[]>("/gear/admin/reviews"),
      ]);
      setListings(l);
      setReviews(r);
      setError("");
    } catch (err) {
      setError(message(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-xl font-bold text-white">Equipment and suppliers</h2>
        <p className="mt-1 text-sm" style={{ color: C.textMuted }}>
          Anything you add shows straight away. Anything a patient sends in waits here, with its review, until you approve it.
        </p>
      </header>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {!listings && !error && <p style={{ color: C.textMuted }}>Loading...</p>}

      {listings && (
        <>
          <section>
            <h3 className="mb-3 text-base font-bold text-white">Reviews to check ({reviews.length})</h3>
            {reviews.length === 0 ? (
              <p className="text-sm" style={{ color: C.textMuted }}>No reviews are waiting.</p>
            ) : (
              <div className="grid items-start gap-4 lg:grid-cols-2">
                {reviews.map((r) => (
                  <GearReviewCard key={r.id} review={r} title={r.listing_name} footer={<ReviewActions review={r} onChanged={load} />} />
                ))}
              </div>
            )}
          </section>

          {KINDS.map((kind) => {
            const rows = listings.filter((x) => x.kind === kind);
            return (
              <section key={kind} className="overflow-hidden rounded-2xl" style={{ backgroundColor: C.bgCard, border: `1px solid ${C.textMuted}15` }}>
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <h3 className="text-base font-bold text-white">{GEAR[kind].title}</h3>
                  <AddListing kind={kind} onChanged={load} />
                </div>
                {rows.length === 0 ? (
                  <p className="px-4 pb-4 text-sm" style={{ color: C.textMuted }}>Nothing listed yet.</p>
                ) : (
                  <ul>
                    {rows.map((x) => (
                      <ListingRow key={x.id} listing={x} onChanged={load} />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
