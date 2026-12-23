import type { Metadata } from "next";
import GearReviewForm from "@/components/GearReviewForm";

export const metadata: Metadata = { title: "Review a Supplier" };

export default function Page() {
  return <GearReviewForm kind="supplier" />;
}
