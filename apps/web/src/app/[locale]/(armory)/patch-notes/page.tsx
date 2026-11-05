import { HydrationBoundary } from "@tanstack/react-query";
import { publicSnapshot } from "@/seo/server-data";
import PatchNotesPage from "./PatchNotesPage";

export default async function Page() {
  return <HydrationBoundary state={await publicSnapshot("patch-notes")}><PatchNotesPage /></HydrationBoundary>;
}
