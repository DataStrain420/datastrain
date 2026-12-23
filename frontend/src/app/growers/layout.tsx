import type { Metadata } from "next";

export const metadata: Metadata = { title: "Growers" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
