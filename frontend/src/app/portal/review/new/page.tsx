"use client";

import Link from "next/link";
import ReviewWizard from "@/components/ReviewWizard";
import { brand } from "@/lib/brand";
import { GEAR } from "@/lib/gear";

export default function NewReviewPage() {
  return (
    <div className="mx-auto max-w-2xl pb-24">
      <p className="mb-4 text-sm" style={{ color: brand.textMuted }}>
        Reviewing something else?{" "}
        <Link href={GEAR.equipment.reviewHref} className="font-semibold hover:underline" style={{ color: brand.secondary }}>
          Equipment
        </Link>{" "}
        or{" "}
        <Link href={GEAR.supplier.reviewHref} className="font-semibold hover:underline" style={{ color: brand.secondary }}>
          a supplier
        </Link>
      </p>
      <ReviewWizard />
    </div>
  );
}
