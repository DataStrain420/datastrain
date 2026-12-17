"use client";

import { useState, type ReactNode } from "react";
import { brand } from "@/lib/brand";

interface StrainShareRowProps {
  name: string;
  /** Absolute URL to share. When omitted, uses window.location.href at click time. */
  url?: string;
}

/**
 * Compact share/copy pill row. Uses the native share sheet on mobile
 * (navigator.share) and falls back to individual prefilled links on
 * desktop. MedBud does a big six-button row here — we keep it tighter.
 */
export default function StrainShareRow({ name, url }: StrainShareRowProps) {
  const [copied, setCopied] = useState(false);

  function currentUrl(): string {
    if (url) return url;
    if (typeof window === "undefined") return "";
    return window.location.href;
  }

  const shareUrl = () => currentUrl();
  const shareText = () => `${name} on DataStrain`;

  async function handleCopy() {
    const link = shareUrl();
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked (older browsers, insecure context) — silent no-op.
    }
  }

  async function handleNativeShare() {
    if (typeof navigator === "undefined" || !("share" in navigator)) return;
    try {
      await navigator.share({ title: shareText(), url: shareUrl() });
    } catch {
      // User cancelled or share failed — no-op.
    }
  }

  const links: { key: string; label: string; color: string; href: () => string; icon: ReactNode }[] = [
    {
      key: "x",
      label: "Share on X",
      color: "#FFFFFF",
      href: () => `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText())}&url=${encodeURIComponent(shareUrl())}`,
      icon: <XLogo />,
    },
    {
      key: "reddit",
      label: "Share on Reddit",
      color: "#FF4500",
      href: () => `https://reddit.com/submit?url=${encodeURIComponent(shareUrl())}&title=${encodeURIComponent(shareText())}`,
      icon: <RedditLogo />,
    },
    {
      key: "whatsapp",
      label: "Share on WhatsApp",
      color: "#25D366",
      href: () => `https://wa.me/?text=${encodeURIComponent(`${shareText()} ${shareUrl()}`)}`,
      icon: <WhatsAppLogo />,
    },
    {
      key: "email",
      label: "Share by email",
      color: brand.textMuted,
      href: () => `mailto:?subject=${encodeURIComponent(shareText())}&body=${encodeURIComponent(`Thought you might find this interesting:\n\n${shareUrl()}`)}`,
      icon: <MailIcon />,
    },
  ];

  const pillStyle = {
    backgroundColor: brand.bgDeep,
    border: `1px solid ${brand.textMuted}22`,
  };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
      <span className="mr-1" style={{ color: brand.textMuted }}>
        Share:
      </span>
      {links.map((l) => (
        <a
          key={l.key}
          href={l.href()}
          target="_blank"
          rel="noopener noreferrer"
          className="group inline-flex h-8 w-8 items-center justify-center rounded-full transition hover:-translate-y-px hover:brightness-125"
          style={{ ...pillStyle, color: l.color }}
          aria-label={l.label}
          title={l.label}
        >
          {l.icon}
        </a>
      ))}
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 transition hover:brightness-125"
        style={{ ...pillStyle, color: copied ? brand.primary : brand.textMuted }}
        title="Copy link"
        aria-label="Copy link"
      >
        {copied ? <CheckIcon /> : <LinkIcon />}
        <span>{copied ? "Copied!" : "Copy link"}</span>
      </button>
      {/* Native share sheet — only rendered when the browser supports it.
          On mobile Safari/Chrome this opens iOS/Android share tray. */}
      {typeof navigator !== "undefined" && typeof (navigator as Navigator & { share?: unknown }).share === "function" && (
        <button
          type="button"
          onClick={handleNativeShare}
          className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 transition hover:brightness-110"
          style={{ backgroundColor: `${brand.primary}18`, color: brand.primary, border: `1px solid ${brand.primary}55` }}
          title="Share via device"
        >
          <ShareIcon />
          <span>More…</span>
        </button>
      )}
    </div>
  );
}

/* ── Icons ──────────────────────────────────────────────────────────────────
   Brand marks are the official logos as published by Simple Icons (CC0,
   simpleicons.org), drawn in each brand's own colour. The utility icons are
   plain 24px stroke icons that inherit the pill's text colour. */

function XLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
      <path d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z" />
    </svg>
  );
}

function RedditLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M12 0C5.373 0 0 5.373 0 12c0 3.314 1.343 6.314 3.515 8.485l-2.286 2.286C.775 23.225 1.097 24 1.738 24H12c6.627 0 12-5.373 12-12S18.627 0 12 0Zm4.388 3.199c1.104 0 1.999.895 1.999 1.999 0 1.105-.895 2-1.999 2-.946 0-1.739-.657-1.947-1.539v.002c-1.147.162-2.032 1.15-2.032 2.341v.007c1.776.067 3.4.567 4.686 1.363.473-.363 1.064-.58 1.707-.58 1.547 0 2.802 1.254 2.802 2.802 0 1.117-.655 2.081-1.601 2.531-.088 3.256-3.637 5.876-7.997 5.876-4.361 0-7.905-2.617-7.998-5.87-.954-.447-1.614-1.415-1.614-2.538 0-1.548 1.255-2.802 2.803-2.802.645 0 1.239.218 1.712.585 1.275-.79 2.881-1.291 4.64-1.365v-.01c0-1.663 1.263-3.034 2.88-3.207.188-.911.993-1.595 1.959-1.595Zm-8.085 8.376c-.784 0-1.459.78-1.506 1.797-.047 1.016.64 1.429 1.426 1.429.786 0 1.371-.369 1.418-1.385.047-1.017-.553-1.841-1.338-1.841Zm7.406 0c-.786 0-1.385.824-1.338 1.841.047 1.017.634 1.385 1.418 1.385.785 0 1.473-.413 1.426-1.429-.046-1.017-.721-1.797-1.506-1.797Zm-3.703 4.013c-.974 0-1.907.048-2.77.135-.147.015-.241.168-.183.305.483 1.154 1.622 1.964 2.953 1.964 1.33 0 2.47-.81 2.953-1.964.057-.137-.037-.29-.184-.305-.863-.087-1.795-.135-2.769-.135Z" />
    </svg>
  );
}

function WhatsAppLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

const strokeProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function MailIcon() {
  return (
    <svg {...strokeProps} className="h-4 w-4">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 7-10 6L2 7" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg {...strokeProps} className="h-3.5 w-3.5">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg {...strokeProps} className="h-3.5 w-3.5">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg {...strokeProps} className="h-3.5 w-3.5">
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <path d="m16 6-4-4-4 4" />
      <path d="M12 2v13" />
    </svg>
  );
}
