"use client";

import { useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { brand } from "@/lib/brand";

const C = brand;

interface DemoLink {
  url: string;
  expires: number;
}

export default function AdminDemoPage() {
  const [days, setDays] = useState(30);
  const [link, setLink] = useState<DemoLink | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      setLink(await adminFetch<DemoLink>("/demo/link", { method: "POST", body: JSON.stringify({ days }) }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't make a link");
    }
    setBusy(false);
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      setError("Couldn't copy. Select the link and copy it yourself.");
    }
  }

  const field = { backgroundColor: C.bgDeep, border: `1px solid ${C.textMuted}55` };

  return (
    <div className="max-w-2xl">
      <h2 className="text-2xl font-bold text-white">Business demo</h2>
      <p className="mt-2 text-sm leading-relaxed" style={{ color: C.textMuted }}>
        A working copy of the site for showing to businesses. It has its own invented companies, strains and
        reviews, and can&rsquo;t read or change the real site&rsquo;s data. It clears itself after an hour
        without use.
      </p>

      <div className="mt-6 rounded-2xl p-5" style={{ backgroundColor: C.bgCard }}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm text-white">
            Link works for
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="ml-3 rounded-lg px-3 py-2 text-sm text-white"
              style={field}
            >
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
            </select>
          </label>
          <button
            type="button"
            onClick={create}
            disabled={busy}
            className="rounded-lg px-4 py-2 text-sm font-semibold transition hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: C.primary, color: C.bgDeep }}
          >
            {busy ? "Making link..." : "Make a demo link"}
          </button>
        </div>

        {link && (
          <div className="mt-5">
            <label htmlFor="demo-link" className="mb-1 block text-sm text-white">
              Works until{" "}
              {new Date(link.expires * 1000).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </label>
            <input
              id="demo-link"
              readOnly
              value={link.url}
              onFocus={(e) => e.target.select()}
              className="w-full rounded-lg px-3 py-2 text-sm text-white"
              style={field}
            />
            <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold" style={{ color: C.secondary }}>
              <button type="button" onClick={copy} className="hover:underline">
                {copied ? "Copied" : "Copy link"}
              </button>
              <a href={link.url} className="hover:underline">
                Open the demo here
              </a>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-300">
            {error}
          </p>
        )}
      </div>

      <p className="mt-4 text-sm leading-relaxed" style={{ color: C.textMuted }}>
        Anyone with the link can open the demo until it ends, and a link can&rsquo;t be switched off early.
        Opening the demo here puts your whole browser in it until you choose Leave demo. You stay signed in to
        the real site.
      </p>
    </div>
  );
}
