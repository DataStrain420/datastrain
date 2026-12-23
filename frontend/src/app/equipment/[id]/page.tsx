import type { Metadata } from "next";
import GearDetailPage from "@/components/GearDetailPage";

export const metadata: Metadata = { title: "Equipment" };

export default function Page() {
  return <GearDetailPage kind="equipment" />;
}
