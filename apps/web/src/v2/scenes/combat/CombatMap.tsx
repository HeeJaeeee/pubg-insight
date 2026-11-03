"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useEffect, useId, useMemo, useRef } from "react";

import { resolveMap } from "@/v2/assets/registry";
import styles from "@/v2/scenes/combat/combat.module.css";
import { FULL_BOX, MAP_VIEW, MapTiles, MapZoomControls, boxToViewBox, useMapViewport, type MapBox } from "@/v2/scenes/combat/mapViewport";

/** Plot space: the official map art spans 0..VIEW on both axes (telemetry origin is top-left). */
const VIEW = MAP_VIEW;

export interface WorldPoint {
  x: number;
  y: number;
}

export type MarkerVariant = "kill" | "knock" | "death" | "landing" | "teamDeath" | "other";

export interface MapMarker {
  id: string;
  at: WorldPoint;
  variant: MarkerVariant;
  label: string;
}

export interface MapLine {
  id: string;
  from: WorldPoint;
  to: WorldPoint;
  variant: "kill" | "knock" | "death";
}

export interface MapRoute {
  id: string;
  points: WorldPoint[];
  variant: "me" | "team";
}

export interface CombatMapProps {
  mapName: string | null | undefined;
  routes?: MapRoute[];
  markers?: MapMarker[];
  lines?: MapLine[];
  /** Aggregated points drawn as a density layer (player heatmap). */
  heat?: { at: WorldPoint; variant: "kill" | "death" | "landing" }[];
  highlightId?: string | null;
  /** Accessible summary of what the map shows. */
  label: string;
  /** Start zoomed on the plotted activity (true) or on the full map. */
  focus?: boolean;
}

function bboxOf(points: { x: number; y: number }[]) {
  if (points.length === 0) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x0, y0, x1, y1 };
}

/** Square box around the activity with padding, never smaller than 16% of the map. */
function focusBox(points: { x: number; y: number }[]): MapBox {
  const b = bboxOf(points);
  if (!b) return FULL_BOX;
  const size = Math.min(VIEW, Math.max(160, b.x1 - b.x0, b.y1 - b.y0) * 1.35);
  const cx = (b.x0 + b.x1) / 2;
  const cy = (b.y0 + b.y1) / 2;
  const x = Math.min(VIEW - size, Math.max(0, cx - size / 2));
  const y = Math.min(VIEW - size, Math.max(0, cy - size / 2));
  return { x, y, size };
}

/**
 * Official minimap art with SVG layers in telemetry coordinates. Positions are only drawn when
 * the map's world size is known (PUBG docs); otherwise the map says so instead of guessing.
 */
export function CombatMap({ mapName, routes = [], markers = [], lines = [], heat = [], highlightId, label, focus = true }: CombatMapProps) {
    const t = useTranslations();
  const map = resolveMap(mapName ?? "");
  const clipId = useId();
  const scale = map.worldSize ? VIEW / map.worldSize : null;
  const to = (p: WorldPoint) => ({ x: p.x * (scale ?? 0), y: p.y * (scale ?? 0) });

  const plotted = useMemo(() => {
    if (!scale) return [];
    return [
      ...routes.flatMap((r) => r.points.map(to)),
      ...markers.map((m) => to(m.at)),
      ...lines.flatMap((l) => [to(l.from), to(l.to)]),
      ...heat.map((h) => to(h.at)),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes, markers, lines, heat, scale]);
  const focused = useMemo(() => focusBox(plotted), [plotted]);
  const viewport = useMapViewport(focus ? focused : FULL_BOX);
  // a new data set (another match / filter) starts on its activity again
  // (compared by value: callers rebuild their layer arrays on every render)
  const focusKey = boxToViewBox(focused);
  const lastFocus = useRef(focusKey);
  const { setBox } = viewport;
  useEffect(() => {
    if (lastFocus.current === focusKey) return;
    lastFocus.current = focusKey;
    setBox(focus ? focused : FULL_BOX);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by focusKey
  }, [focusKey, focus, setBox]);
  const viewBox = boxToViewBox(viewport.box);
  // Strokes/markers keep a constant on-screen size (0.8 px per unit == the old look at ~800 px wide), so a narrow phone map is not shrunk.
  const unit = (viewport.box.size / Math.max(1, viewport.widthPx)) * 0.8;
  const onActivity = Math.abs(viewport.box.size - focused.size) < 0.5 && Math.abs(viewport.box.x - focused.x) < 0.5 && Math.abs(viewport.box.y - focused.y) < 0.5;

  if (!map.known || !map.art) {
    return <p className={styles.mapEmpty}>{t('이 맵은 지도 보기를 지원하지 않습니다.')}</p>;
  }

  return (
    <figure className={styles.mapFigure}>
      <div className={styles.mapToolbar}>
        <span className={styles.mapName}>{t(map.nameKo)}</span>
        <span className={styles.mapTools}>
          {scale && plotted.length > 0 ? (
            <button type="button" className={styles.mapZoom} aria-pressed={onActivity} onClick={() => viewport.setBox(focused)}>
              {t("교전 지역")}</button>
          ) : null}
          <MapZoomControls viewport={viewport} className={styles.zoomControls} />
        </span>
      </div>
      <svg
        className={styles.map}
        data-v2-dark=""
        viewBox={viewBox}
        role="application"
        aria-label={t("{v0}. 휠, 드래그, 두 손가락으로 확대하거나 이동, 키보드 + − 0 및 방향키", { v0: label })}
        aria-roledescription={t('확대 가능한 지도')}
        preserveAspectRatio="xMidYMid meet"
        {...viewport.bind}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x="0" y="0" width={VIEW} height={VIEW} />
          </clipPath>
        </defs>
        <MapTiles stem={map.stem} base={map.art.src} box={viewport.box} widthPx={viewport.widthPx} className={styles.mapArt} />
        {scale ? (
          <g clipPath={`url(#${clipId})`} style={{ ["--u" as string]: unit }}>
            {heat.map((h, i) => {
              const p = to(h.at);
              return <circle key={`h${i}`} cx={p.x} cy={p.y} r={9 * unit} className={styles.heat} data-variant={h.variant} />;
            })}
            {routes.map((r) => (
              <polyline
                key={r.id}
                points={r.points.map((p) => `${to(p).x.toFixed(1)},${to(p).y.toFixed(1)}`).join(" ")}
                className={styles.route}
                data-variant={r.variant}
                strokeWidth={(r.variant === "me" ? 2.7 : 1.8) * unit}
              />
            ))}
            {lines.map((l) => {
              const a = to(l.from);
              const b = to(l.to);
              return (
                <line
                  key={l.id}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  className={styles.line}
                  data-variant={l.variant}
                  data-hot={highlightId === l.id || undefined}
                  strokeWidth={(highlightId === l.id ? 2.7 : 1.4) * unit}
                />
              );
            })}
            {markers.map((m) => {
              const p = to(m.at);
              const hot = highlightId === m.id;
              const r = (hot ? 10 : 6.8) * unit;
              return (
                <g key={m.id} className={styles.marker} data-variant={m.variant} data-hot={hot || undefined}>
                  <title>{t(m.label)}</title>
                  {m.variant === "death" || m.variant === "teamDeath" ? (
                    <path
                      d={`M${p.x - r},${p.y - r}L${p.x + r},${p.y + r}M${p.x + r},${p.y - r}L${p.x - r},${p.y + r}`}
                      strokeWidth={2.6 * unit}
                    />
                  ) : m.variant === "landing" ? (
                    <path d={`M${p.x},${p.y - r * 1.4}L${p.x + r},${p.y + r * 0.6}L${p.x - r},${p.y + r * 0.6}Z`} strokeWidth={1.2 * unit} />
                  ) : (
                    <circle cx={p.x} cy={p.y} r={r} strokeWidth={1.4 * unit} />
                  )}
                </g>
              );
            })}
          </g>
        ) : null}
      </svg>
      {!scale ? <figcaption className={styles.mapEmpty}>{t('이 맵은 위치 표시를 지원하지 않습니다.')}</figcaption> : null}
    </figure>
  );
}

export function MapLegend({ items }: { items: { variant: MarkerVariant | "me" | "team"; label: string }[] }) {
    const t = useTranslations();
  return (
    <ul className={styles.legend} aria-label={t('지도 범례')}>
      {items.map((i) => (
        <li key={i.variant}>
          <i data-variant={i.variant} aria-hidden="true" />
          {t(i.label)}
        </li>
      ))}
    </ul>
  );
}
