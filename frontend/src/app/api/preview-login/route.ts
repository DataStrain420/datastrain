import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  ACCESS_MAX_AGE_S,
  previewSecret,
  signInviteCookie,
} from "@/lib/preview-access";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1";

function clearCookie(response: NextResponse) {
  response.cookies.set(ACCESS_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}

/**
 * Lets a signed-in account past the early-access gate, if the owner has
 * switched that account on in /admin/early-access.
 *
 * The browser sends the account's own login token; the backend's
 * /early-access/me says whether that account has access. If it does, the
 * gate cookie is set (tied to the account's email); if not, it's cleared.
 * The app calls this on sign-in and every time it loads, so turning an
 * account off locks it out on its next visit. There is no shared password.
 */
export async function POST(request: NextRequest) {
  const secret = previewSecret();
  if (!secret) {
    // Gate is off: everyone is in.
    return NextResponse.json({ access: true, gate: false });
  }
  const body = await request.json().catch(() => ({}));
  const token = typeof body.token === "string" ? body.token : "";
  if (!token) {
    return clearCookie(NextResponse.json({ access: false }, { status: 401 }));
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}/early-access/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { error: "Couldn't check your access right now. Please try again in a minute." },
      { status: 503 },
    );
  }
  if (res.status === 401) {
    return clearCookie(NextResponse.json({ access: false }, { status: 401 }));
  }
  if (!res.ok) {
    return NextResponse.json(
      { error: "Couldn't check your access right now. Please try again in a minute." },
      { status: 503 },
    );
  }
  const data = (await res.json().catch(() => ({}))) as { email?: string; access?: boolean };
  if (!data.access || !data.email) {
    return clearCookie(NextResponse.json({ access: false }));
  }

  const response = NextResponse.json({ access: true, gate: true });
  response.cookies.set(ACCESS_COOKIE, await signInviteCookie(secret, data.email), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_MAX_AGE_S,
  });
  return response;
}

/** Sign-out: drop the gate cookie along with the login. */
export async function DELETE() {
  return clearCookie(NextResponse.json({ ok: true }));
}
