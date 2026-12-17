"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { brand } from "@/lib/brand";

const C = brand;

// Next 15 requires useSearchParams() to live under a Suspense boundary so
// pages that use it can be statically prerendered. Wrap the inner form
// component in <Suspense> at the page root.
export default function PreviewLoginPage() {
  return (
    <Suspense fallback={null}>
      <PreviewLoginInner />
    </Suspense>
  );
}

function PreviewLoginInner() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirect") || "/";
  // Only same-site paths, so ?redirect= can't bounce people off-site.
  const redirect =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//") ? rawRedirect : "/";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const res = await fetch("/api/preview-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      // Newly approved members land on sign-up with their email filled in.
      const next =
        data.kind === "invite" && redirect === "/"
          ? `/register?email=${encodeURIComponent(email.trim().toLowerCase())}`
          : redirect;
      router.push(next);
      router.refresh();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(
        res.status === 401
          ? "That email and password don't match. Please check and try again."
          : data.error || "Something went wrong. Please try again.",
      );
      setLoading(false);
    }
  }

  return (
    <div
      className="flex min-h-screen items-center justify-center px-4"
      style={{ backgroundColor: C.bgDeep }}
    >
      <div
        className="w-full max-w-sm rounded-2xl p-8 text-center"
        style={{ backgroundColor: C.bgCard }}
      >
        {/* Logo */}
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <Image
            src="/brand/logomark.svg"
            alt="DataStrain"
            width={32}
            height={34}
            className="h-8 w-auto"
          />
          <span className="text-xl font-extrabold tracking-tight">
            <span style={{ color: C.secondary }}>Data</span>
            <span style={{ color: C.primary }}>Strain</span>
          </span>
        </div>

        <h1 className="mb-2 text-lg font-bold text-white">Early Access</h1>
        <p className="mb-6 text-sm" style={{ color: C.textMuted }}>
          DataStrain is open to early-access members. Enter the email you signed up with and the
          access password we sent you.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setError(null); }}
            placeholder="Your email"
            autoComplete="email"
            className="w-full rounded-lg px-4 py-3 text-sm text-white outline-none"
            style={{
              backgroundColor: C.bgDeep,
              border: `1px solid ${error ? "#f87171" : `${C.textMuted}33`}`,
            }}
            autoFocus
          />
          <input
            type="password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); setError(null); }}
            placeholder="Enter access password"
            className="w-full rounded-lg px-4 py-3 text-sm text-white outline-none"
            style={{
              backgroundColor: C.bgDeep,
              border: `1px solid ${error ? "#f87171" : `${C.textMuted}33`}`,
            }}
            autoComplete="current-password"
          />

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={loading || !password}
            className="w-full rounded-lg py-3 text-sm font-bold transition hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: C.primary, color: C.bgDeep }}
          >
            {loading ? "Checking..." : "Enter"}
          </button>
        </form>

        <p className="mt-6 text-xs" style={{ color: `${C.textMuted}99` }}>
          No password yet?{" "}
          <Link href="/" className="underline underline-offset-2 hover:text-white">
            Sign up for early access
          </Link>{" "}
          or contact hello@datastrain.co.uk.
        </p>
      </div>
    </div>
  );
}
