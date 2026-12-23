/**
 * The business demo, in the browser.
 *
 * While the demo cookie is there, every page in this browser talks to the
 * demo's own API (backend/app/services/demo_server.py) and never to the live
 * one. The demo login is stored under its own names, so someone signed in to
 * the real site is still signed in after they leave the demo.
 */
import { useSyncExternalStore } from "react";
import { DEMO_COOKIE } from "./demo-cookie";

const KEY = "ds_demo_key";
const RESTARTED = "ds_demo_restarted";

/** Fixed when the page loads. Going in or out of the demo reloads the page. */
export const IS_DEMO =
  typeof document !== "undefined" &&
  document.cookie.split("; ").some((c) => c.startsWith(`${DEMO_COOKIE}=`));

export const TOKEN_KEY = IS_DEMO ? "ds_demo_token" : "ds_token";
export const USER_KEY = IS_DEMO ? "ds_demo_user" : "ds_user";

const noop = () => () => {};

/** IS_DEMO for rendering: false in the server's HTML, then the real answer. */
export function useIsDemo(): boolean {
  return useSyncExternalStore(noop, () => IS_DEMO, () => false);
}

export function demoKey(): string {
  return localStorage.getItem(KEY) || "";
}

/** Signs this browser in to the demo. Reload afterwards to be in it. */
export async function enterDemo(key: string): Promise<void> {
  const res = await fetch("/api/demo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "The demo couldn't start. Please try again in a minute.");
  localStorage.setItem(KEY, key);
  localStorage.setItem("ds_demo_token", data.access_token);
  localStorage.setItem("ds_demo_user", JSON.stringify(data.user));
}

export async function leaveDemo(): Promise<void> {
  await fetch("/api/demo", { method: "DELETE" });
  for (const k of [KEY, "ds_demo_token", "ds_demo_user"]) localStorage.removeItem(k);
}

let restarting: Promise<boolean> | null = null;

/**
 * The demo clears itself after an hour without use, which ends its logins.
 * Start again with the same link and reload. False if that isn't possible, or
 * was only just tried.
 */
export function restartDemo(): Promise<boolean> {
  restarting ??= (async () => {
    const last = Number(sessionStorage.getItem(RESTARTED) || 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(RESTARTED, String(Date.now()));
    try {
      await enterDemo(demoKey());
    } catch {
      return false;
    }
    window.location.reload();
    return true;
  })();
  return restarting;
}
