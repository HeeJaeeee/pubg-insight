import type { ReactNode } from "react";
import { headers } from "next/headers";
import { publicPageMetadata } from "@/seo";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return publicPageMetadata("/leaderboards", (await params).locale, new URLSearchParams((await headers()).get("x-pi-search") ?? ""));
}

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
