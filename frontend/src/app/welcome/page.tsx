import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import EarlyAccessForm from "./EarlyAccessForm";

/**
 * Public landing page. While the site is in early access (PREVIEW_SECRET
 * set), middleware shows this page, at the URL they opened, to anyone who
 * is signed out or whose account isn't switched on yet. From here they
 * request access with their email (it lands in /admin/early-access) or sign
 * in. Accounts are only created from the link we email on approval.
 */

export const metadata: Metadata = {
  title: { absolute: "DataStrain | UK Medical Cannabis Strain Reviews App" },
  description:
    "Find the strain, trust the grower. The voice of quality for the UK medical cannabis market.",
};

const BG = "#222222";
const GREEN = "#8ff09a";

/** Where "Sign in" should bring them back to: the page they tried to open. */
async function signInHref(): Promise<string> {
  const path = (await headers()).get("x-ds-path") || "/";
  const safe = path.startsWith("/") && !path.startsWith("//") ? path : "/";
  return safe === "/" ? "/login" : `/login?redirect=${encodeURIComponent(safe)}`;
}

const FEATURES = [
  {
    img: "/landing/profile.jpg",
    alt: "DataStrain profile screen with rank and emblems",
    text: "Users will have their own secure profile where they can log experiences, rank up through consistent contributions, and earn emblems that reflect their credibility in the community.",
  },
  {
    img: "/landing/reviews.jpg",
    alt: "DataStrain batch review screen",
    text: "Every review goes beyond just simple ratings, allowing members to share detailed feedback on performance, look, aroma, effects and much more.",
  },
  {
    img: "/landing/effects.jpg",
    alt: "DataStrain cannabis effects explorer",
    text: "Users will be able to explore and compare strains based on reported effects, medical conditions and more, helping them find products that align with their needs.",
  },
];

function RequestAccess({
  source,
  signIn,
  className = "",
}: {
  source: string;
  signIn: string;
  className?: string;
}) {
  return (
    <div className={`flex w-full flex-col items-center gap-4 ${className}`}>
      <EarlyAccessForm source={source} />
      <p className="max-w-sm text-xs text-neutral-400">
        We&apos;re letting people in a few at a time. Request access and we&apos;ll email you a
        link to create your account once you&apos;re approved.
      </p>
      <p className="text-sm text-neutral-300">
        Already have an account?{" "}
        <Link
          href={signIn}
          className="font-semibold underline-offset-4 hover:underline"
          style={{ color: GREEN }}
        >
          Sign in &rarr;
        </Link>
      </p>
    </div>
  );
}

export default async function WelcomePage() {
  const signIn = await signInHref();
  return (
    <div className="min-h-screen" style={{ backgroundColor: BG }}>
      {/* The floating bug-report launcher is for testers inside the app. */}
      <style>{`button[aria-label="Open quick report"]{display:none}`}</style>

      {/* ── Header ─────────────────────────────────────────────────── */}
      <header className="relative mx-auto flex max-w-6xl items-center justify-center px-6 pt-6">
        <Image
          src="/brand/logo.svg"
          alt="DataStrain"
          width={608}
          height={134}
          priority
          className="h-10 w-auto"
        />
        <Link
          href={signIn}
          className="absolute right-6 hidden rounded-lg border px-4 py-2 text-sm font-semibold transition hover:bg-white/5 sm:block"
          style={{ borderColor: `${GREEN}66`, color: GREEN }}
        >
          Sign in
        </Link>
      </header>

      {/* ── Hero ───────────────────────────────────────────────────── */}
      <section className="mx-auto grid max-w-6xl items-center gap-8 px-6 pb-16 pt-6 md:grid-cols-2 md:pt-10">
        <div className="order-2 flex justify-center md:order-1">
          <Image
            src="/landing/hero-phone.jpg"
            alt="DataStrain strain card on a phone"
            width={1057}
            height={1136}
            priority
            className="h-auto w-full max-w-[560px]"
          />
        </div>

        <div className="order-1 flex flex-col items-center text-center md:order-2">
          <h1 className="text-4xl font-bold leading-tight text-white md:text-5xl">
            Find the strain,
            <br />
            trust the grower.
          </h1>
          <h2 className="mt-4 max-w-sm text-lg" style={{ color: GREEN }}>
            The voice of quality for the UK medical cannabis market.
          </h2>
          <p
            className="mt-6 rounded-md border px-6 py-2 text-sm"
            style={{ borderColor: "#5fd3d6", color: "#9be7ea" }}
          >
            Coming Soon
          </p>

          <RequestAccess source="landing-hero" signIn={signIn} className="mt-10" />
        </div>
      </section>

      {/* ── Features ───────────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-6 py-16 text-center">
        <h2 className="text-3xl font-bold text-white md:text-4xl">
          Patients deserve consistency, not surprises.
        </h2>
        <p className="mt-4 text-sm md:text-base" style={{ color: GREEN }}>
          Compare strains, track experiences, and see what real patients are saying about each batch.
        </p>

        <div className="mt-12 grid gap-12 md:grid-cols-3 md:gap-8">
          {FEATURES.map((f) => (
            <div key={f.img} className="flex flex-col items-center">
              <Image
                src={f.img}
                alt={f.alt}
                width={650}
                height={1264}
                className="h-auto w-full max-w-[300px]"
              />
              <p className="mt-6 max-w-xs text-base leading-relaxed text-neutral-100">
                {f.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Bottom CTA ─────────────────────────────────────────────── */}
      <section className="mx-auto flex max-w-3xl flex-col items-center px-6 py-20 text-center">
        <h2 className="text-3xl font-bold text-white md:text-4xl">
          Get Early Access to DataStrain
        </h2>
        <p className="mt-4" style={{ color: GREEN }}>
          Help us build a smarter cannabis community.
        </p>
        <RequestAccess source="landing-footer" signIn={signIn} className="mt-10" />
      </section>

      {/* ── Footer ─────────────────────────────────────────────────── */}
      <footer className="mx-auto max-w-4xl px-6 pb-10 text-center text-xs leading-relaxed text-neutral-400">
        <p>
          This site is for informational purposes only and does not offer medical advice. Always
          consult a medical professional for treatment advice. Information related to licensed
          medical use only. We do not promote or endorse any specific cannabis brand or product.
          Cannabis products should only be used as prescribed by a licensed specialist. Statements
          made on this website have not been evaluated by the UK Medicines and Healthcare products
          Regulatory Agency (MHRA).
        </p>
        <nav aria-label="Legal" className="mt-4 flex justify-center gap-4">
          <Link href="/privacy" className="underline hover:text-white">
            Privacy Policy
          </Link>
          <Link href="/terms" className="underline hover:text-white">
            Terms of Use
          </Link>
          <Link href="/disclaimer" className="underline hover:text-white">
            Disclaimer
          </Link>
        </nav>
        <p className="mt-4">&copy; {new Date().getFullYear()} DataStrain</p>
      </footer>
    </div>
  );
}
