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

  async function approve(email: string) {
    setBusy(email);
    setActionError(null);
    try {
      await adminFetch("/early-access/approve", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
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
    if (await approve(newEmail.trim())) {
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
          Everyone who creates a DataStrain account (or joined the old email list) appears here.
          Approve an account to let it into the site; turn it off again at any time. People who
          aren&apos;t approved only see the landing page. Nobody is sent anything either way.
        </p>
      </header>

      {actionError && <p className="text-sm text-red-400">{actionError}</p>}

      <form
        onSubmit={invite}
        className="flex flex-wrap items-end gap-2 rounded-2xl p-4"
        style={{ backgroundColor: brand.bgCard, border: `1px solid ${brand.textMuted}15` }}
      >
        <div className="min-w-[200px] flex-1">
          <label className="mb-1 block text-xs font-semibold" style={{ color: brand.textMuted }}>
            Approve an email ahead of time (they get in once they create an account with it)
          </label>
          <input
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="their@email.com"
            className="w-full rounded-lg px-3 py-2 text-sm text-white outline-none"
            style={inputStyle}
          />
        </div>
        <button
          type="submit"
          disabled={!newEmail || busy !== null}
          className="rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50"
          style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
        >
          Approve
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
}: {
  row: Signup;
  busy: boolean;
  onApprove: () => void;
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
          {row.has_account ? "Account" : "No account yet"} · signed up {formatDate(row.created_at)}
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
