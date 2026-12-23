import { NextRequest, NextResponse } from "next/server";
import { DEMO_COOKIE, isDemoCookie } from "@/lib/demo-cookie";
import { ACCESS_COOKIE, hasPreviewAccess, previewSecret } from "@/lib/preview-access";

/**
 * Early-access gate.
 * Set PREVIEW_SECRET (a long random value; PREVIEW_PASSWORD still works as a
 * fallback) to turn it on. When set, all pages need an access cookie tied to
 * an account the owner has switched on in /admin/early-access. Remove both
 * env vars to turn the gate off.
 *
 * While the gate is on, anyone without the cookie sees the landing page
 * (/welcome) at whatever URL they opened, with links to sign in or create
 * an account. Signing in, creating an account and resetting a
 * password are public too, so people can get to the point where the owner
 * can switch them on. Every other page needs the cookie. There is no shared
 * password (see lib/preview-access.ts and app/api/preview-login).
 * Sign-out clears the cookie, so signed out always means the landing page.
 */

// Pages anyone can open while the gate is on.
const PUBLIC_PATHS = new Set([
  "/welcome",
  "/login",
  "/register",
  "/forgot-password",
  // Reset links from email often open on a device that hasn't been past the
  // gate; the one-time token in the link is the check.
  "/reset-password",
  "/access-pending",
  // Old links to the retired access-password screen; it forwards to /login.
  "/preview-login",
  "/api/preview-login",
  // Legal pages: anyone asked for their email (landing page, invite sign-up)
  // must be able to read these before they hand it over.
  "/privacy",
  "/terms",
  "/disclaimer",
  // The business demo: the page checks the link, then sets the demo cookie.
  "/demo",
  "/api/demo",
]);

// Real-site pages that make no sense in the demo. Signing in there would send
// a real password to the demo.
const NOT_IN_DEMO = /^\/(login|register|forgot-password|reset-password|access-pending|preview-login|welcome|admin)(\/|$)/;

export async function middleware(request: NextRequest) {
  const secret = previewSecret();
  const demoCookie = request.cookies.get(DEMO_COOKIE)?.value;
  if (demoCookie === undefined) return liveSite(request, secret);

  if (!(await isDemoCookie(secret, demoCookie))) {
    // The demo link ran out: back to the real site.
    const response = await liveSite(request, secret);
    response.cookies.delete(DEMO_COOKIE);
    return response;
  }
  const { pathname, search } = request.nextUrl;
  if (NOT_IN_DEMO.test(pathname)) {
    const url = new URL("/demo", request.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

async function liveSite(request: NextRequest, secret: string): Promise<NextResponse> {
  // If the gate isn't configured, allow all traffic
  if (!secret) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  const hasAccess = await hasPreviewAccess(
    secret,
    request.cookies.get(ACCESS_COOKIE)?.value,
  );

  if (PUBLIC_PATHS.has(pathname) || pathname.startsWith("/landing/")) {
    return NextResponse.next();
  }

  // Allow static files and Next.js internals
  if (
    request.nextUrl.pathname.startsWith("/_next") ||
    request.nextUrl.pathname.startsWith("/brand") ||
    request.nextUrl.pathname.startsWith("/images") ||
    request.nextUrl.pathname.startsWith("/favicon")
  ) {
    return NextResponse.next();
  }

  // Check for preview access cookie
  if (hasAccess) {
    return NextResponse.next();
  }

  // Signed out (or not approved yet): show the landing page, at the URL they
  // asked for, with links to sign in or create an account. The path goes
  // along so "Sign in" can bring them back here afterwards.
  const headers = new Headers(request.headers);
  headers.set("x-ds-path", pathname + request.nextUrl.search);
  return NextResponse.rewrite(new URL("/welcome", request.url), { request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
