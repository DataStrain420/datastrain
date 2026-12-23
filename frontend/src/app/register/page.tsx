"use client";

import { useAuth } from "@/lib/auth-context";
import { brand } from "@/lib/brand";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { FormEvent, Suspense, useEffect, useState } from "react";

// Only honour redirects that stay on this app, so a crafted ?redirect=https://…
// can't bounce a fresh session off to a phishing site.
function safeRedirect(value: string | null): string {
  if (!value) return "/portal/dashboard";
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  return "/portal/dashboard";
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterPageInner />
    </Suspense>
  );
}

function RegisterPageInner() {
  const { register } = useAuth();
  const params = useSearchParams();
  const redirect = safeRedirect(params.get("redirect"));
  const [username, setUsername] = useState("");
  // During early access, accounts are made from the link we email on
  // approval: /register?invite=<token>. The invite fixes the email.
  const invite = params.get("invite");
  const [inviteState, setInviteState] = useState<"none" | "checking" | "ok" | "bad">(
    invite ? "checking" : "none",
  );
  // No invite: only admins (whose emails the backend always accepts) and
  // sites with invite-only sign-up turned off can use the form.
  const [showAnyway, setShowAnyway] = useState(false);
  const [email, setEmail] = useState(params.get("email") || "");
  const [password, setPassword] = useState("");
  const [isVerified, setIsVerified] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!invite) return;
    apiFetch<{ email: string }>(`/early-access/invite/${encodeURIComponent(invite)}`)
      .then((r) => {
        setEmail(r.email);
        setInviteState("ok");
      })
      .catch(() => setInviteState("bad"));
  }, [invite]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isVerified) {
      setError("You must confirm you hold a valid UK medical cannabis prescription.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const access = await register(username, email, password, isVerified, invite);
      // New accounts wait for the owner to switch them on, unless already
      // approved (e.g. invited by email from /admin/early-access).
      window.location.href = access === false ? "/access-pending" : redirect;
    } catch (err: any) {
      setError(err.message || "Registration failed");
      setLoading(false);
    }
  }

  const inputStyle = {
    backgroundColor: brand.bgDeep,
    border: `1px solid ${brand.textMuted}33`,
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div
        className="w-full max-w-md rounded-2xl p-8"
        style={{
          backgroundColor: brand.bgCard,
          border: `1px solid ${brand.secondary}18`,
          boxShadow: `0 0 40px ${brand.secondary}08`,
        }}
      >
        <div className="mb-6 flex flex-col items-center gap-3">
          <Image
            src="/brand/logomark.svg"
            alt="DataStrain"
            width={44}
            height={48}
            className="h-12 w-auto"
          />
          <h1 className="text-2xl font-bold">Create Account</h1>
        </div>

        {inviteState === "checking" ? (
          <p className="text-center text-sm" style={{ color: brand.textMuted }}>
            Checking your invite...
          </p>
        ) : (inviteState === "bad" || inviteState === "none") && !showAnyway ? (
          <div className="space-y-4 text-center">
            <p className="text-sm" style={{ color: brand.textMuted }}>
              {inviteState === "bad"
                ? "This invite link isn't valid any more. It may have been replaced by a newer one: check your email for the latest link, or request access again."
                : "DataStrain is invite-only for now. Request access with your email and, once you're approved, we'll email you a link to create your account."}
            </p>
            <Link
              href="/"
              className="inline-block rounded-lg px-5 py-2.5 text-sm font-bold"
              style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
            >
              Request access
            </Link>
            {inviteState === "none" && (
              <button
                type="button"
                onClick={() => setShowAnyway(true)}
                className="block w-full text-xs underline"
                style={{ color: brand.textMuted }}
              >
                I&apos;m an admin
              </button>
            )}
          </div>
        ) : (
        <>
        {inviteState === "ok" && (
          <p className="mb-4 text-center text-sm" style={{ color: brand.textMuted }}>
            You&apos;ve been approved. Create your account below.
          </p>
        )}
        {error && (
          <div className="mb-4 rounded-lg bg-red-900/50 p-3 text-sm text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm" style={{ color: brand.textMuted }}>
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={3}
              className="w-full rounded-lg px-4 py-2 text-white focus:outline-none"
              style={inputStyle}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm" style={{ color: brand.textMuted }}>
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              readOnly={inviteState === "ok"}
              className="w-full rounded-lg px-4 py-2 text-white focus:outline-none read-only:opacity-70"
              style={inputStyle}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm" style={{ color: brand.textMuted }}>
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              className="w-full rounded-lg px-4 py-2 text-white focus:outline-none"
              style={inputStyle}
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={isVerified}
              onChange={(e) => setIsVerified(e.target.checked)}
              className="mt-1 h-4 w-4 rounded"
              style={{ accentColor: brand.primary }}
            />
            <span className="text-sm" style={{ color: brand.textMuted }}>
              I confirm that I hold a valid UK medical cannabis prescription and
              agree to the{" "}
              <Link href="/terms" target="_blank" className="underline" style={{ color: brand.primary }}>
                Terms of Use
              </Link>{" "}
              and{" "}
              <Link href="/privacy" target="_blank" className="underline" style={{ color: brand.primary }}>
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg py-2.5 font-semibold transition hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
          >
            {loading ? "Creating account..." : "Create Account"}
          </button>
        </form>
        </>
        )}

        <p className="mt-4 text-center text-sm" style={{ color: brand.textMuted }}>
          Already have an account?{" "}
          <Link href="/login" className="font-medium hover:underline" style={{ color: brand.primary }}>
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
