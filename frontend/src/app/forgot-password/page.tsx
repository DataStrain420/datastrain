"use client";

import { apiFetch } from "@/lib/api";
import { brand } from "@/lib/brand";
import Image from "next/image";
import Link from "next/link";
import { FormEvent, useState } from "react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch<{ detail: string }>("/users/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setSent(res.detail);
    } catch (err: any) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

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
          <h1 className="text-2xl font-bold">Forgot your password?</h1>
          {!sent && (
            <p className="text-center text-sm" style={{ color: brand.textMuted }}>
              Enter the email you signed up with and we&apos;ll send you a link to choose a new one.
            </p>
          )}
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-red-900/50 p-3 text-sm text-red-300">{error}</div>
        )}

        {sent ? (
          <div
            className="rounded-lg p-4 text-sm"
            style={{ backgroundColor: `${brand.primary}14`, color: "white" }}
          >
            {sent}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-1 block text-sm" style={{ color: brand.textMuted }}>
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                className="w-full rounded-lg px-4 py-2 text-white focus:outline-none"
                style={{ backgroundColor: brand.bgDeep, border: `1px solid ${brand.textMuted}33` }}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg py-2.5 font-semibold transition hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
            >
              {loading ? "Sending..." : "Send reset link"}
            </button>
          </form>
        )}

        <p className="mt-4 text-center text-sm" style={{ color: brand.textMuted }}>
          Remembered it?{" "}
          <Link href="/login" className="font-medium hover:underline" style={{ color: brand.primary }}>
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
