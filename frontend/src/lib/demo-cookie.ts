/**
 * The cookie that puts a browser in the business demo and gets it past the
 * early-access gate: "<expires ms>.<HMAC>". Pages read it to know they're in
 * the demo, so it isn't httpOnly. It opens nothing on the live site's API.
 */
import { hmac, safeEqual } from "./preview-access";

export const DEMO_COOKIE = "ds_demo";

export async function signDemoCookie(secret: string, expiresMs: number): Promise<string> {
  // With the gate off there is no secret, and nothing to get past.
  return `${expiresMs}.${secret ? await hmac(secret, `demo.${expiresMs}`) : "open"}`;
}

export async function isDemoCookie(secret: string, value: string | undefined): Promise<boolean> {
  const expires = Number(value?.split(".")[0]);
  if (!value || !Number.isFinite(expires) || expires <= Date.now()) return false;
  return safeEqual(value, await signDemoCookie(secret, expires));
}
