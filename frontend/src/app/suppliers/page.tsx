import type { Metadata } from "next";
import GearListPage from "@/components/GearListPage";

export const metadata: Metadata = { title: "Suppliers" };

export default function Page() {
  return <GearListPage kind="supplier" />;
}
