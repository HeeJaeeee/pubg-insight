import { publicPageMetadata } from "@/seo";
import HomePage from "@/v2/scenes/home/HomePage";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return publicPageMetadata("/", (await params).locale);
}

export default HomePage;
