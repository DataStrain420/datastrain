import type { Metadata } from "next";
import GearListPage from "@/components/GearListPage";

export const metadata: Metadata = { title: "Equipment" };

export default function Page() {
  return <GearListPage kind="equipment" />;
}
