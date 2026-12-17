import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  ACCESS_MAX_AGE_S,
  previewSecret,
  signInviteCookie,
} from "@/lib/preview-access";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1";

/**
 * Lets an approved person past the preview gate with their email + the
 * personal password the owner gave them on approval, checked by the
 * backend's /early-access/verify. There is no shared password: every
 * cookie is tied to one approved email, and revoking that email's pass
 * stops new sign-ins with it.
 */
export async function POST(request: NextRequest) {
  const secret = previewSecret();
  if (!secret) {
    return NextResponse.json({ error: "Preview gate is off" }, { status: 400 });
  }
  const body = await request.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!password || !email) {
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
  const cookieValue = await signInviteCookie(secret, email);

  const response = NextResponse.json({ success: true, kind: "invite" });
  response.cookies.set(ACCESS_COOKIE, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_MAX_AGE_S,
  });
  return response;
}
