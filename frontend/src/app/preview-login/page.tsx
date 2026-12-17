import { redirect } from "next/navigation";

/**
 * The old early-access password screen. Access now comes from signing in to
 * an account the owner has switched on, so old links go to sign-in.
 */
export default async function PreviewLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const r = (await searchParams).redirect;
  const safe = r && r.startsWith("/") && !r.startsWith("//") && r !== "/" ? r : null;
  redirect(safe ? `/login?redirect=${encodeURIComponent(safe)}` : "/login");
}
