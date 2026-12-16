import { NextRequest, NextResponse } from "next/server";

/**
 * Preview password gate.
 * Set PREVIEW_PASSWORD in .env.local to enable.
 * When set, all pages require a password cookie to access.
 * Remove the env var (or set to empty) to disable the gate.
 *
 * While the gate is on, "/" is public: visitors without the cookie see the
 * landing page (/welcome) with its early-access sign-up and a link to the
 * password screen. Every other page still needs the password.
 */

const PREVIEW_PASSWORD = process.env.PREVIEW_PASSWORD || "";
const COOKIE_NAME = "ds_preview_access";

export function middleware(request: NextRequest) {
  // If no preview password is set, allow all traffic
  if (!PREVIEW_PASSWORD) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  const hasAccess = request.cookies.get(COOKIE_NAME)?.value === PREVIEW_PASSWORD;

  // Public landing page: "/" shows it to anyone without access, at the same URL
  if (pathname === "/" && !hasAccess) {
    return NextResponse.rewrite(new URL("/welcome", request.url));
  }
  if (pathname === "/welcome" || pathname.startsWith("/landing/")) {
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
