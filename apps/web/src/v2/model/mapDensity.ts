/**
 * Map distribution geometry shared by the map page and its link-preview card (server-safe: no React).
 */
import type { MapCell } from "@/api/maps";

/** Plot space: official map art spans 0..MAP_VIEW on both axes (telemetry origin top-left). */
export const MAP_VIEW = 1000;

export const STEPS = 5;

/** Log-scaled density step 1..5 (the busiest cell is 5): counts span orders of magnitude around a hot drop. */
export function densityStep(n: number, max: number): number {
  if (n <= 0 || max <= 0) return 0;
  return Math.max(1, Math.min(STEPS, Math.ceil((STEPS * Math.log1p(n)) / Math.log1p(max))));
}

/** Largest count that still falls into step `k` (the legend's threshold). */
export function stepUpperBound(k: number, max: number): number {
  return Math.min(max, Math.floor(Math.expm1((k * Math.log1p(max)) / STEPS)));
}

/** Cells that lie on the map (world size known), as plot-space squares. */
export function plotCells(cells: readonly MapCell[], cellCm: number, worldSize: number) {
  const k = (cellCm * MAP_VIEW) / worldSize;
  return cells
    .filter((c) => c.x >= 0 && c.y >= 0 && (c.x * cellCm) < worldSize && (c.y * cellCm) < worldSize)
    .map((c) => ({ x: c.x * k, y: c.y * k, size: k, n: c.n }));
}

/** Fill opacity per density step (same ramp as the map page legend). */
export const STEP_OPACITY = [0, 0.16, 0.32, 0.5, 0.72, 0.95] as const;
