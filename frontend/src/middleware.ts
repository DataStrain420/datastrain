import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, hasPreviewAccess, previewSecret } from "@/lib/preview-access";

/**
 * Early-access gate.
 * Set PREVIEW_SECRET (a long random value; PREVIEW_PASSWORD still works as a
 * fallback) to turn it on. When set, all pages need a per-person access
 * cookie. Remove both env vars to turn the gate off.
 *
 * While the gate is on, "/" is public: visitors without the cookie see the
 * landing page (/welcome) with its early-access sign-up and a link to the
 * password screen. Every other page still needs the password.
 *
 * Access is only ever an approved early-access member's own email + personal
 * password (see lib/preview-access.ts); there is no shared password.
 */

export async function middleware(request: NextRequest) {
  // If the gate isn't configured, allow all traffic
  const secret = previewSecret();
  if (!secret) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  const hasAccess = await hasPreviewAccess(
    secret,
    request.cookies.get(ACCESS_COOKIE)?.value,
  );

  // Public landing page: "/" shows it to anyone without access, at the same URL
  if (pathname === "/" && !hasAccess) {
    return NextResponse.rewrite(new URL("/welcome", request.url));
  }
  if (pathname === "/welcome" || pathname.startsWith("/landing/")) {
    return NextResponse.next();
  }

  // Password reset links from email open here, often on a device that
  // hasn't been past the gate. The one-time token in the link is the check,
  // and a redirect through /preview-login would drop it.
  if (pathname === "/reset-password") {
    return NextResponse.next();
  }

  // Allow the preview login page itself
  if (request.nextUrl.pathname === "/preview-login") {
    return NextResponse.next();
  }

  // Allow the preview login API route
  if (request.nextUrl.pathname === "/api/preview-login") {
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

  // Redirect to preview login
  const loginUrl = new URL("/preview-login", request.url);
  loginUrl.searchParams.set("redirect", request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
