"use client";

import { useState } from "react";
import { brand } from "@/lib/brand";
import { leaveDemo, useIsDemo } from "@/lib/demo";

/** Stays at the top of every page in the business demo. */
export default function DemoBar() {
  const isDemo = useIsDemo();
  const [failed, setFailed] = useState(false);
  if (!isDemo) return null;

  async function leave() {
    try {
      await leaveDemo();
      window.location.href = "/";
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      {/* The navbar sticks below the bar (see Navbar). */}
      <style>{":root{--demo-bar:2.25rem}"}</style>
      <div
        role="region"
        aria-label="Demo"
        className="sticky top-0 z-[55] flex h-9 items-center justify-center gap-4 px-4 text-sm font-medium"
        style={{ backgroundColor: brand.primary, color: brand.bgDeep }}
      >
        <span className="truncate">
          {failed ? "Couldn't leave the demo. Try again." : "Demo: everything here is made up"}
          {!failed && <span className="hidden sm:inline">, and nothing you do reaches the real site</span>}
        </span>
        <button type="button" onClick={leave} className="shrink-0 font-bold underline underline-offset-2">
          Leave demo
        </button>
      </div>
    </>
  );
}
