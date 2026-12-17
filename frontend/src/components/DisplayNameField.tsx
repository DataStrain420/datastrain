"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { brand } from "@/lib/brand";

const C = brand;

interface NameProfile {
  username: string;
  is_admin?: boolean;
  /** When the user may next change their name; null/absent = they can now. */
  username_change_available_at?: string | null;
}

function formatDate(iso: string): string {
  // Backend datetimes are naive UTC.
  const d = new Date(iso.endsWith("Z") ? iso : iso + "Z");
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function tidy(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

// Same rule as the backend (users.py _USERNAME_RE), checked before the
// "are you sure" box so people aren't asked to confirm a name that can't work.
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _.\-]*$/;

/**
 * "Display name" field for the Edit Profile forms. Saves on its own (via
 * PUT /users/me/username) because a name change is limited to once every
 * 30 days, so it asks for confirmation rather than riding along with Save.
 */
export default function DisplayNameField<P extends NameProfile>({
  profile,
  onChanged,
}: {
  profile: P;
  onChanged: (updated: P) => void;
}) {
  const { refreshUser } = useAuth();
  const [newName, setNewName] = useState(profile.username);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => setNewName(profile.username), [profile.username]);

  async function handleChange() {
    const name = tidy(newName);
    if (name === profile.username) return;
    if (!NAME_RE.test(name)) {
      setError("Use letters, numbers, spaces, dots, dashes or underscores, starting with a letter or number.");
      return;
    }
    // Is it free? Ask before confirming, so a taken name doesn't cost a
    // confirmation (the server still checks again when saving).
    try {
      const taken = await apiFetch<{ available: boolean }>(
        `/users/username-available?name=${encodeURIComponent(name)}`
      );
      if (!taken.available) {
        setError("That name is already taken.");
        return;
      }
    } catch {
      // Older backend without the check: carry on, the save still checks.
    }
    const limitNote = profile.is_admin
      ? ""
      : "\n\nYou can only change your name once every 30 days.";
    if (!window.confirm(`Change your name to "${name}"?${limitNote}`)) return;
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const updated = await apiFetch<P>("/users/me/username", {
        method: "PUT",
        body: JSON.stringify({ username: name }),
      });
      onChanged(updated);
      setSaved(true);
      // Keep the header and menus (which read the stored user) in step.
      await refreshUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't change your name.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <label className="mb-1 block text-xs font-medium" style={{ color: C.textMuted }}>
        Display name
      </label>
      {profile.username_change_available_at && !saved ? (
        <p className="text-xs" style={{ color: C.textMuted }}>
          <span className="font-semibold text-white">{profile.username}</span>. You changed your
          name recently. You can change it again on{" "}
          {formatDate(profile.username_change_available_at)}.
        </p>
      ) : (
        <>
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setError("");
                setSaved(false);
              }}
              minLength={3}
              maxLength={30}
              className="w-full rounded-lg px-3 py-2 text-sm text-white focus:outline-none"
              style={{ backgroundColor: C.bgDeep, border: `1px solid ${C.textMuted}33` }}
            />
            <button
              type="button"
              onClick={handleChange}
              disabled={saving || tidy(newName).length < 3 || tidy(newName) === profile.username}
              className="shrink-0 rounded-lg px-3 py-2 text-sm font-semibold transition hover:opacity-90 disabled:opacity-40"
              style={{ backgroundColor: C.primary, color: C.bgDeep }}
            >
              {saving ? "Saving..." : "Change"}
            </button>
          </div>
          {saved ? (
            <p className="mt-1 text-xs" style={{ color: C.primary }}>
              Name changed.
            </p>
          ) : (
            <p className="mt-1 text-xs" style={{ color: C.textMuted }}>
              {profile.is_admin
                ? "As an admin you can change this at any time."
                : "You can change your name once every 30 days."}
            </p>
          )}
        </>
      )}
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  );
}
