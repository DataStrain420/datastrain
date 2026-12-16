import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, ACCESS_MAX_AGE_S, signInviteCookie } from "@/lib/preview-access";

const PREVIEW_PASSWORD = process.env.PREVIEW_PASSWORD || "";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1";

/**
 * Lets someone past the preview gate with either:
 *  - the shared PREVIEW_PASSWORD (email optional), or
 *  - their email + the personal password the owner gave them on approval,
 *    checked by the backend's /early-access/verify.
 */
export async function POST(request: NextRequest) {
  if (!PREVIEW_PASSWORD) {
    return NextResponse.json({ error: "Preview gate is off" }, { status: 400 });
  }
  const body = await request.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!password) {
    return NextResponse.json({ error: "Invalid password" }, { status: 401 });
  }

  let cookieValue: string;
  let kind: "master" | "invite";
  if (password === PREVIEW_PASSWORD) {
    cookieValue = PREVIEW_PASSWORD;
    kind = "master";
  } else {
    if (!email) {
      return NextResponse.json({ error: "Invalid password" }, { status: 401 });
    }
    let ok = false;
    try {
      const res = await fetch(`${API_URL}/early-access/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        cache: "no-store",
      });
      ok = res.ok;
    } catch {
      return NextResponse.json(
        { error: "Couldn't check your password right now. Please try again in a minute." },
        { status: 503 },
      );
    }
    if (!ok) {
      return NextResponse.json({ error: "Invalid password" }, { status: 401 });
    }
    cookieValue = await signInviteCookie(PREVIEW_PASSWORD, email);
    kind = "invite";
  }

  const response = NextResponse.json({ success: true, kind });
  response.cookies.set(ACCESS_COOKIE, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_MAX_AGE_S,
  });
  return response;
}
