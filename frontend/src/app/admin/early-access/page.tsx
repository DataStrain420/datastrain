"use client";

import { FormEvent, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { brand } from "@/lib/brand";

interface Signup {
  email: string;
  source: string | null;
  created_at: string | null;
  access: "approved" | "revoked" | "denied" | null;
  approved_at: string | null;
  last_used_at: string | null;
  has_account: boolean;
}

interface ApproveResult {
  ok: boolean;
  email: string;
  has_account: boolean;
  invite_token: string | null;
  emailed: boolean;
}

function inviteLink(token: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://www.datastrain.co.uk";
  return `${origin}/register?invite=${encodeURIComponent(token)}`;
}

function formatDate(s: string | null): string {
  if (!s) return "";
  // Backend times are naive UTC.
  const d = new Date(s.endsWith("Z") ? s : `${s}Z`);
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const inputStyle = {
  backgroundColor: brand.bgDeep,
  border: `1px solid ${brand.textMuted}33`,
};

export default function AdminEarlyAccessPage() {
  const [rows, setRows] = useState<Signup[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [result, setResult] = useState<ApproveResult | null>(null);
  const [copied, setCopied] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setRows(await adminFetch<Signup[]>("/early-access"));
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Couldn't load sign-ups");
    }
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  async function approve(email: string, send = true) {
    setBusy(email);
    setActionError(null);
    try {
      const res = await adminFetch<ApproveResult>("/early-access/approve", {
        method: "POST",
        body: JSON.stringify({ email, send_email: send }),
      });
      setResult(res);
      setCopied(false);
      await load();
      return true;
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Approve failed");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function revoke(email: string) {
    if (!window.confirm(`Turn off ${email}'s access? They'll see the landing page next time they open DataStrain.`)) return;
    setBusy(email);
    setActionError(null);
    try {
      await adminFetch("/early-access/revoke", { method: "POST", body: JSON.stringify({ email }) });
      await load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Revoke failed");
    } finally {
      setBusy(null);
    }
  }

  async function deny(email: string) {
    if (!window.confirm(`Deny ${email}? They won't be sent anything and won't get in. You can approve them later.`)) return;
    setBusy(email);
    setActionError(null);
    try {
      await adminFetch("/early-access/deny", { method: "POST", body: JSON.stringify({ email }) });
      await load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Deny failed");
    } finally {
      setBusy(null);
    }
  }

  async function invite(e: FormEvent) {
    e.preventDefault();
    if (await approve(newEmail.trim(), sendEmail)) {
      setNewEmail("");
    }
  }

  const pending = rows.filter((r) => r.access === null);
  const shown = filter === "pending" ? pending : rows;

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-xl font-bold text-white">Early access</h2>
        <p className="mt-1 text-sm" style={{ color: brand.textMuted }}>
          Access requests from the landing page wait here. Approving someone emails them a link to
          create their account (accounts can only be made from that link). You can also invite
          someone directly, or copy their link and send it yourself. Turn access off at any time:
          people without access only see the landing page. Denying sends nothing.
        </p>
      </header>

      {actionError && <p className="text-sm text-red-400">{actionError}</p>}

      {result && (
        <section
          className="space-y-3 rounded-2xl p-5"
          style={{ backgroundColor: `${brand.primary}14`, border: `1px solid ${brand.primary}66` }}
        >
          <p className="text-sm font-semibold text-white">
            {result.email} is approved.{" "}
            {result.has_account
              ? result.emailed
                ? "They already have an account, and we've emailed to say they can sign in."
                : "They already have an account and can sign in now."
              : result.emailed
                ? "We've emailed them this link to create their account. You can also send it yourself:"
                : "Send them this link to create their account:"}
          </p>
          {result.invite_token && (
            <div className="flex flex-wrap items-center gap-2">
              <code
                className="min-w-0 flex-1 break-all rounded-lg px-3 py-2 text-xs"
                style={{ backgroundColor: brand.bgDeep, color: brand.primary }}
              >
                {inviteLink(result.invite_token)}
              </code>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(inviteLink(result.invite_token!));
                    setCopied(true);
                  } catch {
                    setCopied(false);
                  }
                }}
                className="rounded-lg px-3 py-2 text-xs font-bold"
                style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
              >
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
          )}
          {result.invite_token && (
            <p className="text-xs" style={{ color: brand.textMuted }}>
              This link is shown once. &quot;Get new link&quot; on their row makes a fresh one and
              the old one stops working.
            </p>
          )}
          <button
            onClick={() => setResult(null)}
            className="text-xs underline"
            style={{ color: brand.textMuted }}
          >
            Done
          </button>
        </section>
      )}

      <form
        onSubmit={invite}
        className="flex flex-wrap items-end gap-2 rounded-2xl p-4"
        style={{ backgroundColor: brand.bgCard, border: `1px solid ${brand.textMuted}15` }}
      >
        <div className="min-w-[200px] flex-1">
          <label htmlFor="access-invite-email" className="mb-1 block text-xs font-semibold" style={{ color: brand.textMuted }}>
            Invite someone directly (they get a link to create their account)
          </label>
          <input
            id="access-invite-email"
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="their@email.com"
            className="w-full rounded-lg px-3 py-2 text-sm text-white outline-none"
            style={inputStyle}
          />
        </div>
        <label className="flex items-center gap-2 py-2 text-xs" style={{ color: brand.textMuted }}>
          <input
            type="checkbox"
            checked={sendEmail}
            onChange={(e) => setSendEmail(e.target.checked)}
            style={{ accentColor: brand.primary }}
          />
          Email them the link
        </label>
        <button
          type="submit"
          disabled={!newEmail || busy !== null}
          className="rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50"
          style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
        >
          Invite
        </button>
      </form>

      <div className="flex gap-2">
        {(["pending", "all"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className="rounded-full px-3 py-1 text-xs font-semibold"
            style={{
              backgroundColor: filter === f ? `${brand.primary}33` : brand.bgCard,
              border: `1px solid ${filter === f ? brand.primary : `${brand.textMuted}33`}`,
              color: filter === f ? brand.primary : brand.textMuted,
            }}
          >
            {f === "pending" ? `Pending (${pending.length})` : `Everyone (${rows.length})`}
          </button>
        ))}
      </div>

      {loading ? (
        <p style={{ color: brand.textMuted }}>Loading sign-ups...</p>
      ) : loadError ? (
        <p className="text-sm text-red-400">{loadError}</p>
      ) : shown.length === 0 ? (
        <p className="text-sm" style={{ color: brand.textMuted }}>
          {filter === "pending" ? "No pending requests. Everyone who signed up has been approved or denied." : "No sign-ups yet."}
        </p>
      ) : (
        <ul className="space-y-2">
          {shown.map((r) => (
            <SignupRow
              key={r.email}
              row={r}
              busy={busy === r.email}
              onApprove={() => approve(r.email)}
              onNewLink={() => approve(r.email, false)}
              onRevoke={() => revoke(r.email)}
              onDeny={() => deny(r.email)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function SignupRow({
  row,
  busy,
  onApprove,
  onRevoke,
  onDeny,
  onNewLink,
}: {
  row: Signup;
  busy: boolean;
  onApprove: () => void;
  onNewLink: () => void;
  onRevoke: () => void;
  onDeny: () => void;
}) {
  const badge =
    row.access === "approved"
      ? { text: "Access on", color: brand.primary }
      : row.access === "revoked"
        ? { text: "Access off", color: "#f87171" }
        : row.access === "denied"
          ? { text: "Denied", color: "#f87171" }
          : { text: "Pending", color: "#fbbf24" };

  return (
    <li
      className="flex flex-wrap items-center gap-3 rounded-xl px-4 py-3"
      style={{ backgroundColor: brand.bgCard, border: `1px solid ${brand.textMuted}15` }}
    >
      <div className="min-w-[200px] flex-1">
        <p className="break-all text-sm font-semibold text-white">{row.email}</p>
        <p className="text-xs" style={{ color: brand.textMuted }}>
          {row.has_account
            ? "Has an account"
            : row.access === "approved"
              ? "Invited, no account yet"
              : "No account yet"}{" "}
          · signed up {formatDate(row.created_at)}
          {row.last_used_at ? ` · last in ${formatDate(row.last_used_at)}` : ""}
        </p>
      </div>
      <span
        className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
        style={{ backgroundColor: `${badge.color}22`, color: badge.color }}
      >
        {badge.text}
      </span>
      <div className="flex flex-wrap gap-2">
        {row.access !== "approved" && (
          <button
            onClick={onApprove}
            disabled={busy}
            className="rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-50"
            style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
          >
            {row.access === null ? "Approve" : "Turn access on"}
          </button>
        )}
        {row.access === "approved" && !row.has_account && (
          <button
            onClick={onNewLink}
            disabled={busy}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
            style={{ color: brand.textMuted, border: `1px solid ${brand.textMuted}33` }}
          >
            Get new link
          </button>
        )}
        {row.access === "approved" && (
          <button
            onClick={onRevoke}
            disabled={busy}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
            style={{ color: "#f87171", border: "1px solid #f8717155" }}
          >
            Turn access off
          </button>
        )}
        {(row.access === null || row.access === "revoked") && (
          <button
            onClick={onDeny}
            disabled={busy}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
            style={{ color: "#f87171", border: "1px solid #f8717155" }}
          >
            Deny
          </button>
        )}
      </div>
    </li>
  );
}
