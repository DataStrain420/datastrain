"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api";

const GREEN = "#8ff09a";

export default function EarlyAccessForm({
  source,
  className = "",
}: {
  source: string;
  className?: string;
}) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    try {
      await apiFetch("/early-access", {
        method: "POST",
        body: JSON.stringify({ email, source }),
      });
      setStatus("done");
    } catch {
      setStatus("error");
    }
  }

  if (status === "done") {
    return (
      <p className={`text-base font-semibold ${className}`} style={{ color: GREEN }}>
        Thanks! You&apos;re on the list. When you&apos;re approved we&apos;ll email you a link to create your account.
      </p>
    );
  }

  return (
    <form
      onSubmit={submit}
      className={`flex w-full max-w-md flex-col gap-3 sm:flex-row sm:flex-wrap ${className}`}
    >
      <label className="relative flex-1">
        <span className="sr-only">Email</span>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
        >
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </svg>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status === "error") setStatus("idle");
          }}
          placeholder="Email*"
          className="w-full rounded-md bg-white py-2.5 pl-9 pr-3 text-sm text-neutral-900 outline-none"
        />
      </label>
      <button
        type="submit"
        disabled={status === "sending"}
        className="rounded-md px-5 py-2.5 text-sm font-semibold text-neutral-900 transition hover:opacity-90 disabled:opacity-60"
        style={{ backgroundColor: GREEN }}
      >
        {status === "sending" ? "Sending..." : "Request access"}
      </button>
      {status === "error" && (
        <p className="text-sm text-red-400 sm:basis-full">
          Something went wrong. Please check your email and try again.
        </p>
      )}
    </form>
  );
}
