import { HydrationBoundary } from "@tanstack/react-query";
import { publicSnapshot } from "@/seo/server-data";
import NoticesPage from "./NoticesPage";

export default async function Page() {
  return <HydrationBoundary state={await publicSnapshot("notices")}><NoticesPage /></HydrationBoundary>;
}
