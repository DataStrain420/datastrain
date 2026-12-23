import { brand } from "@/lib/brand";

/** Read-only star score out of 5, e.g. an average of 4.3. */
export default function GearStars({ score, className = "text-base" }: { score: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label={`${score} out of 5`}
      className={`relative inline-block whitespace-nowrap leading-none ${className}`}
      style={{ color: `${brand.textMuted}44` }}
    >
      ★★★★★
      <span
        className="absolute inset-y-0 left-0 overflow-hidden"
        style={{ width: `${(score / 5) * 100}%`, color: brand.primary }}
      >
        ★★★★★
      </span>
    </span>
  );
}
