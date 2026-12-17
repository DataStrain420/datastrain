"use client";

import { apiFetch } from "@/lib/api";
import { brand } from "@/lib/brand";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordInner />
    </Suspense>
  );
}

function ResetPasswordInner() {
  const token = useSearchParams().get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Your new password needs at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ detail: string }>("/users/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      setDone(res.detail);
    } catch (err: any) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const inputStyle = { backgroundColor: brand.bgDeep, border: `1px solid ${brand.textMuted}33` };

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
          <Image src="/brand/logomark.svg" alt="DataStrain" width={44} height={48} className="h-12 w-auto" />
          <h1 className="text-2xl font-bold">Choose a new password</h1>
        </div>

        {!token ? (
          <p className="text-center text-sm" style={{ color: brand.textMuted }}>
            This page needs the link from your reset email.{" "}
            <Link href="/forgot-password" className="font-medium hover:underline" style={{ color: brand.primary }}>
              Request a new link
            </Link>
          </p>
        ) : done ? (
          <div className="space-y-4">
            <div className="rounded-lg p-4 text-sm text-white" style={{ backgroundColor: `${brand.primary}14` }}>
              {done}
            </div>
            <Link
              href="/login"
              className="block w-full rounded-lg py-2.5 text-center font-semibold transition hover:opacity-90"
              style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
            >
              Sign in
            </Link>
          </div>
        ) : (
          <>
            {error && (
              <div className="mb-4 rounded-lg bg-red-900/50 p-3 text-sm text-red-300">
                {error}
                {error.includes("expired") && (
                  <>
                    {" "}
                    <Link href="/forgot-password" className="font-medium underline">
                      Request a new link
                    </Link>
                  </>
                )}
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="password" className="mb-1 block text-sm" style={{ color: brand.textMuted }}>
                  New password
                </label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="w-full rounded-lg px-4 py-2 text-white focus:outline-none"
                  style={inputStyle}
                />
                <p className="mt-1 text-xs" style={{ color: brand.textMuted }}>
                  At least 8 characters.
                </p>
              </div>
              <div>
                <label htmlFor="confirm" className="mb-1 block text-sm" style={{ color: brand.textMuted }}>
                  Confirm new password
                </label>
                <input
                  id="confirm"
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  autoComplete="new-password"
                  className="w-full rounded-lg px-4 py-2 text-white focus:outline-none"
                  style={inputStyle}
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg py-2.5 font-semibold transition hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
              >
                {loading ? "Saving..." : "Set new password"}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
