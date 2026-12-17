"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { brand } from "@/lib/brand";

const C = brand;

/**
 * Where a signed-in account lands while it waits for the owner to switch it
 * on in /admin/early-access. Public in middleware, like /login.
 */
export default function AccessPendingPage() {
  const { user, loading, hasAccess, checkAccess, logout } = useAuth();
  const [checking, setChecking] = useState(false);
  const [stillWaiting, setStillWaiting] = useState(false);

  // Already switched on (e.g. approved since they last looked): go in.
  useEffect(() => {
    if (hasAccess) window.location.href = "/";
  }, [hasAccess]);

  async function check() {
    setChecking(true);
    setStillWaiting(false);
    const ok = await checkAccess();
    setChecking(false);
    if (!ok) setStillWaiting(true);
  }

  async function signOut() {
    await logout();
    window.location.href = "/";
  }

  return (
    <div
      className="flex min-h-screen items-center justify-center px-4"
      style={{ backgroundColor: C.bgDeep }}
    >
      <div
        className="w-full max-w-md rounded-2xl p-8 text-center"
        style={{ backgroundColor: C.bgCard }}
      >
        <div className="mb-6 flex items-center justify-center">
          <Image src="/brand/logomark.svg" alt="DataStrain" width={40} height={43} />
        </div>

        {loading ? null : !user ? (
          <>
            <h1 className="text-xl font-bold text-white">You&apos;re signed out</h1>
            <p className="mt-3 text-sm" style={{ color: C.textMuted }}>
              Sign in to see whether your account has been switched on.
            </p>
            <Link
              href="/login"
              className="mt-6 inline-block rounded-lg px-5 py-2.5 text-sm font-bold"
              style={{ backgroundColor: C.primary, color: C.bgDeep }}
            >
              Sign in
            </Link>
          </>
        ) : (
          <>
            <h1 className="text-xl font-bold text-white">You&apos;re on the list</h1>
            <p className="mt-3 text-sm" style={{ color: C.textMuted }}>
              Thanks for creating your account, {user.username}. DataStrain is in early access and
              we&apos;re letting people in a few at a time. We&apos;ll switch on{" "}
              <span className="text-white">{user.email}</span> as soon as there&apos;s room.
            </p>
            {stillWaiting && (
              <p className="mt-4 text-sm" style={{ color: "#fbbf24" }}>
                Not yet. Please check back later.
              </p>
            )}
            <div className="mt-6 flex flex-col items-center gap-3">
              <button
                onClick={check}
                disabled={checking}
                className="rounded-lg px-5 py-2.5 text-sm font-bold disabled:opacity-50"
                style={{ backgroundColor: C.primary, color: C.bgDeep }}
              >
                {checking ? "Checking..." : "Check again"}
              </button>
              <button
                onClick={signOut}
                className="text-xs underline"
                style={{ color: C.textMuted }}
              >
                Sign out
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
