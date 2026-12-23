"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { brand } from "@/lib/brand";
import { enterDemo, leaveDemo, useIsDemo } from "@/lib/demo";

const C = brand;

const TRY = [
  "Browse strains and compare one batch with the next",
  "See how growers, pharmacies and clinics appear",
  "Write a review as a patient would",
];

export default function DemoPage() {
  return (
    <Suspense fallback={null}>
      <Demo />
    </Suspense>
  );
}

function Demo() {
  const params = useSearchParams();
  const key = params.get("key") || "";
  const next = params.get("next") || "/";
  const inDemo = useIsDemo();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      await enterDemo(key);
      window.location.href = "/";
    } catch (e) {
      setError(e instanceof Error ? e.message : "The demo couldn't start. Please try again in a minute.");
      setBusy(false);
    }
  }

  async function leave() {
    setBusy(true);
    try {
      await leaveDemo();
      // Only paths on this site.
      window.location.href = next.startsWith("/") && !/^\/[/\\]/.test(next) ? next : "/";
    } catch {
      setError("Couldn't leave the demo. Please check your connection and try again.");
      setBusy(false);
    }
  }

  const primary = "w-full rounded-lg py-2.5 text-center font-semibold transition hover:opacity-90 disabled:opacity-50";

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div
        className="w-full max-w-md rounded-2xl p-8"
        style={{ backgroundColor: C.bgCard, border: `1px solid ${C.secondary}18` }}
      >
        <Image src="/brand/logomark.svg" alt="DataStrain" width={44} height={48} className="mb-5 h-12 w-auto" />

        {inDemo && !key ? (
          <>
            <h1 className="text-2xl font-bold text-white">You&rsquo;re in the demo</h1>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: C.textMuted }}>
              That page is part of the real site. Leave the demo to open it.
            </p>
            <div className="mt-6 space-y-3">
              <a
                href="/"
                className={`block ${primary}`}
                style={{ backgroundColor: C.primary, color: C.bgDeep }}
              >
                Back to the demo
              </a>
              <button
                type="button"
                onClick={leave}
                disabled={busy}
                className={`${primary} text-white`}
                style={{ border: `1px solid ${C.textMuted}55` }}
              >
                Leave the demo
              </button>
            </div>
          </>
        ) : key ? (
          <>
            <h1 className="text-2xl font-bold text-white">Try DataStrain</h1>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: C.textMuted }}>
              A working copy of the site, signed in as a patient. Every company, strain and review in it is
              made up, and nothing you do reaches the real site.
            </p>
            <ul className="mt-5 list-disc space-y-1.5 pl-5 text-sm text-white">
              {TRY.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <button
              type="button"
              onClick={start}
              disabled={busy}
              className={`mt-6 ${primary}`}
              style={{ backgroundColor: C.primary, color: C.bgDeep }}
            >
              {busy ? "Starting the demo..." : "Start the demo"}
            </button>
            <p className="mt-3 text-xs leading-relaxed" style={{ color: C.textMuted }}>
              The demo is shared and clears itself, so please don&rsquo;t enter real personal or company
              details.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-white">Business demo</h1>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: C.textMuted }}>
              You need a demo link to get in. Ask DataStrain for one.
            </p>
          </>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-lg bg-red-900/50 p-3 text-sm text-red-200">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
