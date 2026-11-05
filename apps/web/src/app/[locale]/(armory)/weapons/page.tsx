import { HydrationBoundary } from "@tanstack/react-query";
import { publicSnapshot } from "@/seo/server-data";
import WeaponsPage from "./WeaponsPage";

export default async function Page() {
  return <HydrationBoundary state={await publicSnapshot("weapons")}><WeaponsPage /></HydrationBoundary>;
}
