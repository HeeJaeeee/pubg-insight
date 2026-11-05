import { publicPageMetadata } from "@/seo";
import HomePage from "@/v2/scenes/home/HomePage";
import { HydrationBoundary } from "@tanstack/react-query";
import { publicSnapshot } from "@/seo/server-data";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return publicPageMetadata("/", (await params).locale);
}

export default async function Page() {
  return <HydrationBoundary state={await publicSnapshot("home")}><HomePage /></HydrationBoundary>;
}
