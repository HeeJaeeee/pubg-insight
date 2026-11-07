import { maintenanceRefusal } from "@/maintenance/guard";
import { compareCard } from "@/og/cards/compare";
import { mapCard } from "@/og/cards/map";
import { matchCard } from "@/og/cards/match";
import { partsCard } from "@/og/cards/parts";

export const runtime = "nodejs";

/**
 * All link-preview cards behind one route handler: one module instance, so the render queue, the
 * loaded fonts and the Satori/resvg wasm heap are shared instead of copied per card route.
 */
const CARDS: Record<string, (request: Request) => Promise<Response>> = { parts: partsCard, map: mapCard, compare: compareCard, match: matchCard };

export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const refused = await maintenanceRefusal(request);
  if (refused) return refused;
  const card = CARDS[(await params).kind];
  return card ? card(request) : new Response("Not found", { status: 404 });
}
