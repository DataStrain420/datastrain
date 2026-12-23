import { IS_DEMO, TOKEN_KEY, demoKey, restartDemo } from "./demo";

const LIVE_API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1";
const API_URL = IS_DEMO ? LIVE_API_URL.replace(/\/api\/v1\/?$/, "/demo/api/v1") : LIVE_API_URL;

/** FastAPI returns 422 `detail` as an array of {loc, msg, type, ...}. Flatten
 * it into a human message like "effect_duration_hours: Input should be
 * less than or equal to 24". Plain string details pass through. */
function formatApiError(err: unknown): string {
  if (!err || typeof err !== "object") return "";
  const detail = (err as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const msg = (item as { msg?: string }).msg;
          const loc = (item as { loc?: unknown[] }).loc;
          const field = Array.isArray(loc)
            ? loc.filter((p) => p !== "body").join(".")
            : "";
          return field && msg ? `${field}: ${msg}` : msg || JSON.stringify(item);
        }
        return String(item);
      })
      .join("; ");
  }
  if (detail && typeof detail === "object") {
    const msg = (detail as { msg?: string }).msg;
    return msg || JSON.stringify(detail);
  }
  return "";
}

/** In the demo, a 401 means it has cleared itself. Start it again and wait for
 * the page to reload, so no page treats it as being signed out. */
async function demoStillRunning(res: Response): Promise<void> {
  if (IS_DEMO && res.status === 401 && (await restartDemo())) await new Promise(() => {});
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token =
    typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;

  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  if (IS_DEMO) headers["X-Demo-Key"] = demoKey();

  // Don't set Content-Type for FormData (browser sets it with boundary)
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });
  } catch (err) {
    // Network error — backend is probably not running
    console.error(`[apiFetch] Network error on ${path}:`, err);
    throw new Error("Cannot connect to server. Is the backend running?");
  }

  await demoStillRunning(res);

  if (res.status === 401) {
    const error = await res.json().catch(() => ({ detail: "Unauthorized" }));
    // Only clear auth + redirect for non-login pages
    // This handles genuinely expired/invalid tokens
    if (typeof window !== "undefined") {
      const isAuthPage =
        window.location.pathname === "/login" ||
        window.location.pathname === "/register" ||
        window.location.pathname === "/forgot-password" ||
        window.location.pathname === "/reset-password";
      if (!isAuthPage) {
        // Log the 401 for debugging, but DON'T auto-redirect
        console.warn(`[apiFetch] 401 on ${path}:`, error.detail);
      }
    }
    throw new Error(error.detail || "Unauthorized");
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(formatApiError(error) || `HTTP ${res.status}`);
  }

  return res.json();
}

/**
 * Same auth + error handling as apiFetch, but also exposes response
 * headers. Used by paginated list endpoints that surface X-Total-Count
 * so the client can render "Page N of M" controls.
 */
export async function apiFetchWithMeta<T>(
  path: string,
  options: RequestInit = {}
): Promise<{ data: T; total: number | null }> {
  const token =
    typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;

  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (IS_DEMO) headers["X-Demo-Key"] = demoKey();
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...options, headers });
  } catch (err) {
    console.error(`[apiFetchWithMeta] Network error on ${path}:`, err);
    throw new Error("Cannot connect to server. Is the backend running?");
  }

  await demoStillRunning(res);

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(formatApiError(error) || `HTTP ${res.status}`);
  }

  const totalHeader = res.headers.get("X-Total-Count");
  const total = totalHeader ? parseInt(totalHeader, 10) : null;
  const data = (await res.json()) as T;
  return { data, total: Number.isFinite(total as number) ? total : null };
}

export const BACKEND_ORIGIN = API_URL.replace(/\/api\/v1\/?$/, "");

/** Uploaded files (review photos, avatars) are stored as "/uploads/..." paths
 * on the backend. Turn those into a full URL on the API host so they load
 * from the site's own domain. Absolute URLs and the site's own static paths
 * (like /images/...) pass through unchanged. */
export function mediaUrl(url: string): string;
export function mediaUrl(url: string | null | undefined): string | null;
export function mediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("/uploads/")) return `${BACKEND_ORIGIN}${url}`;
  return url;
}
