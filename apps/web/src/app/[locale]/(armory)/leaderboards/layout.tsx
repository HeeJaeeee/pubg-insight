import type { ReactNode } from "react";
import { publicPageMetadata } from "@/seo";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return publicPageMetadata("/leaderboards", (await params).locale);
}

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
