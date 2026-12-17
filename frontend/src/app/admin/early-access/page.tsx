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
}

interface Approved {
  email: string;
  password: string;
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

function inviteMessage(a: Approved): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://www.datastrain.co.uk";
  return [
    "You're in! Thanks for signing up for DataStrain early access.",
    "",
    `1. Go to ${origin}/preview-login`,
    `2. Enter your email (${a.email}) and this access password: ${a.password}`,
    "3. Create your DataStrain account.",
  ].join("\n");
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
  const [approved, setApproved] = useState<Approved | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [copied, setCopied] = useState<"message" | "password" | null>(null);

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

  async function approve(email: string, password?: string) {
    setBusy(email);
    setActionError(null);
    try {
      const res = await adminFetch<Approved>("/early-access/approve", {
        method: "POST",
        body: JSON.stringify({ email, password: password || null }),
      });
      setApproved(res);
      setCopied(null);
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
    if (!window.confirm(`Stop ${email}'s access password from working?`)) return;
    setBusy(email);
    setActionError(null);
    try {
      await adminFetch("/early-access/revoke", { method: "POST", body: JSON.stringify({ email }) });
      if (approved?.email === email) setApproved(null);
      await load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Revoke failed");
    } finally {
      setBusy(null);
    }
  }

  async function deny(email: string) {
    if (!window.confirm(`Deny ${email}? They won't be sent anything and won't get a password. You can approve them later.`)) return;
    setBusy(email);
    setActionError(null);
    try {
      await adminFetch("/early-access/deny", { method: "POST", body: JSON.stringify({ email }) });
      if (approved?.email === email) setApproved(null);
      await load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Deny failed");
    } finally {
      setBusy(null);
    }
  }

  async function invite(e: FormEvent) {
    e.preventDefault();
    if (await approve(newEmail.trim(), newPassword.trim() || undefined)) {
      setNewEmail("");
      setNewPassword("");
    }
  }

  async function copy(text: string, what: "message" | "password") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied(null);
    }
  }

  const pending = rows.filter((r) => r.access === null);
  const shown = filter === "pending" ? pending : rows;

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-xl font-bold text-white">Early access</h2>
        <p className="mt-1 text-sm" style={{ color: brand.textMuted }}>
          Pending requests wait here for you to approve or deny. Approving gives the person their
          own access password: they use it with their email on the access screen, then create an
          account. Denying sends them nothing.
        </p>
      </header>

      {approved && (
        <section
          className="space-y-3 rounded-2xl p-5"
          style={{ backgroundColor: `${brand.primary}14`, border: `1px solid ${brand.primary}66` }}
        >
          <p className="text-sm font-semibold text-white">
            {approved.email} is approved. Send them this password now: it won&apos;t be shown again.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code
              className="rounded-lg px-3 py-2 text-lg font-bold tracking-wider"
              style={{ backgroundColor: brand.bgDeep, color: brand.primary }}
            >
              {approved.password}
            </code>
            <button
              onClick={() => copy(approved.password, "password")}
              className="rounded-lg px-3 py-2 text-xs font-bold"
              style={{ backgroundColor: brand.bgCard, color: brand.textMuted, border: `1px solid ${brand.textMuted}33` }}
            >
              {copied === "password" ? "Copied" : "Copy password"}
            </button>
            <button
              onClick={() => copy(inviteMessage(approved), "message")}
              className="rounded-lg px-3 py-2 text-xs font-bold"
              style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
            >
              {copied === "message" ? "Copied" : "Copy invite message"}
            </button>
            <a
              href={`mailto:${approved.email}?subject=${encodeURIComponent("Your DataStrain early access")}&body=${encodeURIComponent(inviteMessage(approved))}`}
              className="rounded-lg px-3 py-2 text-xs font-bold"
              style={{ backgroundColor: brand.bgCard, color: brand.textMuted, border: `1px solid ${brand.textMuted}33` }}
            >
              Open in email
            </a>
            <button
              onClick={() => setApproved(null)}
              className="ml-auto text-xs underline"
              style={{ color: brand.textMuted }}
            >
              Done
            </button>
          </div>
          <pre
            className="whitespace-pre-wrap rounded-lg p-3 text-xs"
            style={{ backgroundColor: brand.bgDeep, color: brand.textMuted }}
          >
            {inviteMessage(approved)}
          </pre>
        </section>
      )}

      {actionError && <p className="text-sm text-red-400">{actionError}</p>}

      <form
        onSubmit={invite}
        className="flex flex-wrap items-end gap-2 rounded-2xl p-4"
        style={{ backgroundColor: brand.bgCard, border: `1px solid ${brand.textMuted}15` }}
      >
        <div className="min-w-[200px] flex-1">
          <label className="mb-1 block text-xs font-semibold" style={{ color: brand.textMuted }}>
            Invite someone who hasn&apos;t signed up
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
        <div className="min-w-[180px] flex-1">
          <label className="mb-1 block text-xs font-semibold" style={{ color: brand.textMuted }}>
            Password (leave blank to generate)
          </label>
          <input
            type="text"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Auto-generate"
            minLength={8}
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
              onApprove={(pw) => approve(r.email, pw)}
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
  onApprove: (password?: string) => void;
  onRevoke: () => void;
  onDeny: () => void;
}) {
  const [custom, setCustom] = useState(false);
  const [password, setPassword] = useState("");
  const badge =
    row.access === "approved"
      ? { text: row.last_used_at ? "Approved · logged in" : "Approved", color: brand.primary }
      : row.access === "revoked"
        ? { text: "Revoked", color: "#f87171" }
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
          Signed up {formatDate(row.created_at)}
          {row.source ? ` · ${row.source}` : ""}
          {row.last_used_at ? ` · last in ${formatDate(row.last_used_at)}` : ""}
        </p>
      </div>
      <span
        className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
        style={{ backgroundColor: `${badge.color}22`, color: badge.color }}
      >
        {badge.text}
      </span>
      {custom && (
        <input
          type="text"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password, 8+ characters"
          className="w-48 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
          style={inputStyle}
          autoFocus
        />
      )}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => onApprove(custom ? password : undefined)}
          disabled={busy || (custom && password.trim().length < 8)}
          className="rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-50"
          style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
        >
          {row.access === "approved" ? "New password" : "Approve"}
        </button>
        <button
          onClick={() => setCustom((c) => !c)}
          className="rounded-lg px-3 py-1.5 text-xs font-semibold"
          style={{ color: brand.textMuted, border: `1px solid ${brand.textMuted}33` }}
        >
          {custom ? "Generate one" : "Choose password"}
        </button>
        {row.access === "approved" && (
          <button
            onClick={onRevoke}
            disabled={busy}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
            style={{ color: "#f87171", border: "1px solid #f8717155" }}
          >
            Revoke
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
