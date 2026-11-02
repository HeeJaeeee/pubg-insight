"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";

import tileIndex from "@/v2/assets/map-tiles.generated.json";
import { MAP_VIEW } from "@/v2/model/mapDensity";

/** Route samples further apart than this (s) are not joined (the home demo is sampled every ~38 s; real death and respawn gaps run to minutes): the
 * player holds still, then appears at the next sample. */
export const MAX_INTERPOLATION_GAP = 60;

/** Plot space (0..MAP_VIEW on both axes); defined with the server-safe map geometry. */
export { MAP_VIEW };
/** Deepest magnification (map width / visible width). */
export const MAX_MAGNIFICATION = 24;
const MIN_SIZE = MAP_VIEW / MAX_MAGNIFICATION;
const STEP = 1.6;

/** A square window onto the map, in plot units. */
export interface MapBox {
  x: number;
  y: number;
  size: number;
}

export const FULL_BOX: MapBox = { x: 0, y: 0, size: MAP_VIEW };

export function clampBox(b: MapBox): MapBox {
  const size = Math.min(MAP_VIEW, Math.max(MIN_SIZE, b.size));
  return {
    size,
    x: Math.min(MAP_VIEW - size, Math.max(0, b.x)),
    y: Math.min(MAP_VIEW - size, Math.max(0, b.y)),
  };
}

/** Zoom by `factor` (>1 = in) keeping the plot point (px, py) under the same screen position. */
export function zoomAt(b: MapBox, factor: number, px: number, py: number): MapBox {
  const size = Math.min(MAP_VIEW, Math.max(MIN_SIZE, b.size / factor));
  const k = size / b.size;
  return clampBox({ size, x: px - (px - b.x) * k, y: py - (py - b.y) * k });
}

export const boxToViewBox = (b: MapBox) => `${b.x.toFixed(2)} ${b.y.toFixed(2)} ${b.size.toFixed(2)} ${b.size.toFixed(2)}`;

type TileMeta = { dir: string; maxZoom: number };
const TILES = (tileIndex as { tileSize: number; maps: Record<string, TileMeta> }).maps;
/** Deepest tile level fetched while the whole map is in view (1024 px wide: 16 tiles instead of 64). */
const FULL_VIEW_MAX_LEVEL = 2;
const TILE_PX = (tileIndex as { tileSize: number }).tileSize;

/** Deepest pyramid level for a map stem, or null when the map has no tiles. */
export function tileMeta(stem: string | null | undefined): TileMeta | null {
  return (stem && TILES[stem]) || null;
}

/**
 * Pyramid level whose resolution matches what the viewport shows: the level where one source
 * pixel is at most one device pixel, capped at the deepest level that exists.
 */
export function tileLevel(box: MapBox, devicePxWidth: number, maxZoom: number): number {
  const needed = (devicePxWidth * MAP_VIEW) / box.size; // full-map pixels needed for this zoom
  const z = Math.ceil(Math.log2(Math.max(1, needed / TILE_PX)));
  return Math.max(0, Math.min(maxZoom, z));
}

/** Tiles of level z intersecting the box (plot-unit rectangles). */
export function visibleTiles(box: MapBox, z: number) {
  const n = 2 ** z;
  const span = MAP_VIEW / n;
  const x0 = Math.max(0, Math.floor(box.x / span));
  const y0 = Math.max(0, Math.floor(box.y / span));
  const x1 = Math.min(n - 1, Math.floor((box.x + box.size - 1e-6) / span));
  const y1 = Math.min(n - 1, Math.floor((box.y + box.size - 1e-6) / span));
  const out: { key: string; x: number; y: number; tx: number; ty: number; span: number }[] = [];
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) out.push({ key: `${z}/${tx}_${ty}`, x: tx * span, y: ty * span, tx, ty, span });
  return out;
}

const markLoaded = (e: { currentTarget: Element }) => e.currentTarget.setAttribute("data-loaded", "");

/**
 * High-resolution official map art: the whole-map base image plus the tile level matching the
 * current zoom (and the level below it underneath, so panning never flashes the blurry base).
 */
export function MapTiles({ stem, base, box, widthPx, className }: { stem: string | null | undefined; base: string; box: MapBox; widthPx: number; className?: string }) {
  const meta = tileMeta(stem);
  // Images fade in on load; a server-rendered one could finish loading before hydration attaches onLoad and stay invisible, so they mount on the client only.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dpr = typeof window === "undefined" ? 1 : Math.min(3, window.devicePixelRatio || 1);
  const full = box.size >= MAP_VIEW - 0.5;
  // The whole map never needs more than 16 tiles; zoomed in, the level below stays underneath while panning.
  const z = meta ? Math.min(tileLevel(box, Math.max(1, widthPx) * dpr, meta.maxZoom), full ? FULL_VIEW_MAX_LEVEL : Infinity) : 0;
  const levels = meta && z > 0 ? (z > 1 && !full ? [z - 1, z] : [z]) : [];
  if (!mounted) return <g className={className} />;
  return (
    <g className={className}>
      <image href={base} x="0" y="0" width={MAP_VIEW} height={MAP_VIEW} preserveAspectRatio="none" className="v2-tile" onLoad={markLoaded} />
      {meta
        ? levels.flatMap((lz) =>
            visibleTiles(box, lz).map((t) => (
              <image
                key={t.key}
                href={`/assets/v2/MapTiles/${meta.dir}/${lz}/${t.tx}_${t.ty}.webp`}
                x={t.x}
                y={t.y}
                // a hair of overlap hides anti-aliasing seams between neighbouring tiles
                width={t.span + t.span * 0.004}
                height={t.span + t.span * 0.004}
                preserveAspectRatio="none"
                className="v2-tile"
                onLoad={markLoaded}
              />
            )),
          )
        : null}
    </g>
  );
}

export interface MapViewport {
  box: MapBox;
  setBox: (b: MapBox) => void;
  zoomed: boolean;
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
  /** Rendered width of the SVG in CSS px (drives the tile level). */
  widthPx: number;
  /** Spread onto the <svg>: pointer/wheel/keyboard handling + focusability. */
  bind: {
    ref: (node: SVGSVGElement | null) => void;
    tabIndex: 0;
    onKeyDown: (e: ReactKeyboardEvent<SVGSVGElement>) => void;
    onDoubleClick: (e: ReactMouseEvent<SVGSVGElement>) => void;
    style: CSSProperties;
    "data-dragging"?: true;
  };
}

/**
 * Map-service style navigation for an SVG map: wheel / double-click / pinch zoom around the
 * pointer, drag to pan, +/−/0 and arrow keys, all clamped to the map. `onUserMove` fires when the
 * user takes control (e.g. to stop "follow" in the replay).
 */
export function useMapViewport(initial: MapBox = FULL_BOX, onUserMove?: () => void, wheelNeedsModifier = false): MapViewport {
  const ref = useRef<SVGSVGElement | null>(null);
  // The <svg> can mount after the hook (maps that wait for data first): the listeners attach when it appears.
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  const bindRef = useCallback((node: SVGSVGElement | null) => {
    ref.current = node;
    setSvg(node);
  }, []);
  const [box, setBoxState] = useState<MapBox>(() => clampBox(initial));
  const boxRef = useRef(box);
  const [widthPx, setWidthPx] = useState(800);
  const [dragging, setDragging] = useState(false);
  const moveCb = useRef(onUserMove);
  useEffect(() => {
    moveCb.current = onUserMove;
  }, [onUserMove]);

  const setBox = useCallback((b: MapBox) => {
    const next = clampBox(b);
    boxRef.current = next;
    setBoxState(next);
  }, []);

  // plot coordinates of a client point
  const toPlot = useCallback((clientX: number, clientY: number) => {
    const el = ref.current;
    const b = boxRef.current;
    if (!el) return { x: b.x + b.size / 2, y: b.y + b.size / 2 };
    const r = el.getBoundingClientRect();
    // the SVG keeps a square viewBox centred in its box (xMidYMid meet)
    const side = Math.min(r.width, r.height);
    const ox = r.left + (r.width - side) / 2;
    const oy = r.top + (r.height - side) / 2;
    return { x: b.x + ((clientX - ox) / side) * b.size, y: b.y + ((clientY - oy) / side) * b.size };
  }, []);

  useEffect(() => {
    const el = svg;
    if (!el) return;
    const measure = () => setWidthPx(Math.min(el.getBoundingClientRect().width, el.getBoundingClientRect().height) || 800);
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);

    const onWheel = (e: WheelEvent) => {
      // embedded map (Home demo): a plain wheel keeps scrolling the page, Ctrl/⌘ + wheel zooms the map
      if (wheelNeedsModifier && !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const p = toPlot(e.clientX, e.clientY);
      const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0022));
      setBox(zoomAt(boxRef.current, factor, p.x, p.y));
      moveCb.current?.();
    };

    const pointers = new Map<number, { x: number; y: number }>();
    let last: { cx: number; cy: number; dist: number } | null = null;
    const summary = () => {
      const pts = [...pointers.values()];
      const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      const dist = pts.length > 1 ? Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y) : 0;
      return { cx, cy, dist };
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture?.(e.pointerId);
      last = summary();
      setDragging(true);
    };
    const onMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const now = summary();
      if (!last) {
        last = now;
        return;
      }
      const r = el.getBoundingClientRect();
      const side = Math.min(r.width, r.height) || 1;
      let b = boxRef.current;
      if (pointers.size > 1 && last.dist > 0 && now.dist > 0) {
        const p = toPlot(now.cx, now.cy);
        b = zoomAt(b, now.dist / last.dist, p.x, p.y);
      }
      const k = b.size / side;
      const moved = Math.abs(now.cx - last.cx) + Math.abs(now.cy - last.cy);
      if (moved > 0 || pointers.size > 1) {
        setBox({ ...b, x: b.x - (now.cx - last.cx) * k, y: b.y - (now.cy - last.cy) * k });
        moveCb.current?.();
      }
      last = now;
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      last = pointers.size ? summary() : null;
      if (!pointers.size) setDragging(false);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    return () => {
      ro?.disconnect();
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
    };
  }, [svg, setBox, toPlot, wheelNeedsModifier]);

  const centre = () => ({ x: boxRef.current.x + boxRef.current.size / 2, y: boxRef.current.y + boxRef.current.size / 2 });
  const zoomIn = () => {
    const c = centre();
    setBox(zoomAt(boxRef.current, STEP, c.x, c.y));
    moveCb.current?.();
  };
  const zoomOut = () => {
    const c = centre();
    setBox(zoomAt(boxRef.current, 1 / STEP, c.x, c.y));
    moveCb.current?.();
  };
  const reset = () => {
    setBox(FULL_BOX);
    moveCb.current?.();
  };
  const zoomed = box.size < MAP_VIEW - 0.5;

  return {
    box,
    setBox,
    zoomed,
    zoomIn,
    zoomOut,
    reset,
    widthPx,
    bind: {
      ref: bindRef,
      tabIndex: 0,
      onKeyDown: (e) => {
        const b = boxRef.current;
        const pan = b.size * 0.15;
        const moves: Record<string, [number, number]> = { ArrowLeft: [-pan, 0], ArrowRight: [pan, 0], ArrowUp: [0, -pan], ArrowDown: [0, pan] };
        if (e.key === "+" || e.key === "=") zoomIn();
        else if (e.key === "-" || e.key === "_") zoomOut();
        else if (e.key === "0") reset();
        else if (moves[e.key]) {
          const [dx, dy] = moves[e.key]!;
          setBox({ ...b, x: b.x + dx, y: b.y + dy });
          moveCb.current?.();
        } else return;
        e.preventDefault();
      },
      onDoubleClick: (e) => {
        const p = toPlot(e.clientX, e.clientY);
        setBox(zoomAt(boxRef.current, e.shiftKey ? 1 / 2 : 2, p.x, p.y));
        moveCb.current?.();
      },
      // full view: vertical swipes still scroll the page (pinch zooms the map); zoomed: the map owns touch
      style: { touchAction: zoomed ? "none" : "pan-y", cursor: dragging ? "grabbing" : "grab" },
      ...(dragging ? { "data-dragging": true as const } : {}),
    },
  };
}

/** +/−/전체 buttons (keyboard users also get +, −, 0 and arrows on the focused map). */
export function MapZoomControls({ viewport, className }: { viewport: MapViewport; className?: string }) {
    const t = useTranslations();
  const atMax = viewport.box.size <= MIN_SIZE + 0.5;
  return (
    <div className={className} role="group" aria-label={t('지도 확대/축소')}>
      <button type="button" onClick={viewport.zoomIn} disabled={atMax} aria-label={t('지도 확대')}>
        +
      </button>
      <button type="button" onClick={viewport.zoomOut} disabled={!viewport.zoomed} aria-label={t('지도 축소')}>
        −
      </button>
      <button type="button" onClick={viewport.reset} disabled={!viewport.zoomed} aria-label={t('전체 지도 보기')}>
        ⤢
      </button>
    </div>
  );
}
