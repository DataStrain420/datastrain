import { NextRequest, NextResponse } from "next/server";
import { DEMO_COOKIE, signDemoCookie } from "@/lib/demo-cookie";
import { previewSecret } from "@/lib/preview-access";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1";

// The first visitor in a while waits for the demo to start.
export const maxDuration = 60;

/** Opens the demo for a valid demo link: checks the link with the backend,
 * then sets the demo cookie and hands back the demo account's login. */
export async function POST(request: NextRequest) {
  const { key } = await request.json().catch(() => ({ key: "" }));
  let res: Response;
  try {
    res = await fetch(`${API_URL}/demo/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: String(key || "") }),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "The demo couldn't start. Please try again in a minute." }, { status: 503 });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error =
      res.status === 403 && typeof data.detail === "string"
        ? data.detail
        : "The demo couldn't start. Please try again in a minute.";
    return NextResponse.json({ error }, { status: res.status });
  }

  const expiresMs = data.expires * 1000;
  const response = NextResponse.json({ access_token: data.access_token, user: data.user });
  response.cookies.set(DEMO_COOKIE, await signDemoCookie(previewSecret(), expiresMs), {
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(expiresMs),
  });
  return response;
}

/** Leaves the demo. */
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(DEMO_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}
