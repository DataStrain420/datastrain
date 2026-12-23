import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin: Pharmacies" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
