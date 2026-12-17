"use client";

import { brand } from "@/lib/brand";
import { typeColor } from "@/components/StrainTypeIcon";

interface StrainImagePlaceholderProps {
  /** Strain name — used for the monogram and to vary the pattern per strain. */
  name: string;
  /** sativa / indica / hybrid — sets the accent colour. Optional. */
  type?: string | null;
  /** "full" for the card photo slot, "thumb" for small square thumbnails. */
  size?: "full" | "thumb";
  className?: string;
}

/** Up to two letters from the strain name, e.g. "Pink Kush" → "PK",
 *  "Gelato" → "GE", "T22:1" → "T2". */
export function strainInitials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** Small stable hash so each strain gets its own pattern angle/offset. */
function hash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/**
 * Shown wherever a strain has no photo yet (or its photo fails to load).
 * A tinted monogram tile in the strain-type colour, so cards without photos
 * are still distinguishable instead of all showing the same stock image.
 */
export default function StrainImagePlaceholder({
  name,
  type,
  size = "full",
  className = "",
}: StrainImagePlaceholderProps) {
  const accent = type ? typeColor(type) : brand.primary;
  const initials = strainInitials(name);
  const h = hash(name);
  const angle = (h % 120) - 60; // -60°..60°
  const glowX = 25 + (h % 50); // 25%..75%
  const isThumb = size === "thumb";

  return (
    <div
      role="img"
      aria-label={`${name}: no photo yet`}
      className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden ${className}`}
      style={{
        backgroundColor: brand.bgDeep,
        backgroundImage: [
          `radial-gradient(circle at ${glowX}% 35%, ${accent}38 0%, transparent 65%)`,
          `repeating-linear-gradient(${angle}deg, ${accent}0d 0 2px, transparent 2px ${isThumb ? 8 : 14}px)`,
        ].join(", "),
      }}
    >
      {!isThumb && <LeafOutline color={accent} />}
      <span
        className={`relative font-black tracking-wider ${isThumb ? "text-lg" : "text-5xl"}`}
        style={{ color: accent, textShadow: `0 0 24px ${accent}55` }}
      >
        {initials}
      </span>
      {!isThumb && (
        <span
          className="relative mt-2 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest"
          style={{ color: brand.textMuted, borderColor: `${brand.textMuted}33`, backgroundColor: `${brand.bgDeep}cc` }}
        >
          Photo coming soon
        </span>
      )}
    </div>
  );
}

/** Faint seven-point leaf outline behind the monogram. */
function LeafOutline({ color }: { color: string }) {
  // Leaflets fanned from the stem base; lengths taper towards the outside.
  const leaflets = [
    { a: 0, l: 70 },
    { a: -28, l: 60 },
    { a: 28, l: 60 },
    { a: -56, l: 46 },
    { a: 56, l: 46 },
    { a: -84, l: 30 },
    { a: 84, l: 30 },
  ];
  return (
    <svg
      viewBox="-80 -80 160 160"
      className="pointer-events-none absolute h-44 w-44"
      aria-hidden="true"
      style={{ opacity: 0.14 }}
    >
      <g transform="translate(0 30)" fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round">
        {leaflets.map(({ a, l }) => (
          <path
            key={a}
            transform={`rotate(${a})`}
            d={`M0 0 C ${l * 0.22} ${-l * 0.3}, ${l * 0.16} ${-l * 0.75}, 0 ${-l} C ${-l * 0.16} ${-l * 0.75}, ${-l * 0.22} ${-l * 0.3}, 0 0 Z`}
          />
        ))}
        <path d="M0 0 L0 40" />
      </g>
    </svg>
  );
}
