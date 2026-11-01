"use client";
import { useId, useMemo, useState } from "react";

import type { MapCell, MapOverview } from "@/api/maps";
import { useTranslations } from "@/i18n/useTranslations";
import { resolveDamageCauser, resolveMap } from "@/v2/assets/registry";
import { fmt } from "@/v2/model/player";
import { MAP_VIEW, MapTiles, MapZoomControls, boxToViewBox, useMapViewport } from "@/v2/scenes/combat/mapViewport";
import styles from "@/v2/scenes/maps/maps.module.css";

const STEPS = 5;

export type MapLayer = "landings" | "deaths";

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

function day(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : "";
}

/** Home map strip destination: where players land and die on one map, from the matches this site collected. */
export function MapScene({ mapKey, overview }: { mapKey: string; overview: MapOverview | null | undefined }) {
  const t = useTranslations();
  const map = resolveMap(mapKey);
  const [layer, setLayer] = useState<MapLayer>("landings");
  const clipId = useId();
  const viewport = useMapViewport();
  const scale = map.worldSize ? MAP_VIEW / map.worldSize : null;

  const cells = useMemo(() => {
    if (!overview || !map.worldSize) return [];
    return plotCells((layer === "landings" ? overview.landings : overview.deaths) ?? [], overview.cell_cm, map.worldSize);
  }, [overview, layer, map.worldSize]);
  const max = cells.reduce((m, c) => Math.max(m, c.n), 0);
  const layerLabel = layer === "landings" ? t("착지 지점") : t("사망 위치");

  return (
    <section className={styles.page} aria-labelledby="v2-map-title">
      <header className={styles.head}>
        <h1 id="v2-map-title" className={styles.title}>
          {t(map.nameKo)}
        </h1>
        <p className={styles.sub}>{t("착지/사망 및 무기 통계")}</p>
      </header>

      {overview === undefined ? (
        <p className={styles.note} aria-busy="true">
          {t("지도 데이터를 불러오는 중…")}
        </p>
      ) : overview === null ? (
        <p className={styles.note}>{t("지도 데이터를 불러오지 못했습니다. 잠시 뒤 다시 시도하세요.")}</p>
      ) : !map.art || !scale ? (
        <p className={styles.note}>{t("이 맵은 지도 보기를 지원하지 않습니다.")}</p>
      ) : (
        <div className={styles.body}>
          <figure className={styles.stage}>
            <svg
              className={styles.map}
              viewBox={boxToViewBox(viewport.box)}
              role="application"
              aria-roledescription={t("확대 가능한 지도")}
              aria-label={t("{v0}: {v1}. 휠, 드래그, 두 손가락으로 확대하거나 이동, 키보드 + − 0 및 방향키", { v0: t(map.nameKo), v1: layerLabel })}
              preserveAspectRatio="xMidYMid meet"
              {...viewport.bind}
            >
              <defs>
                <clipPath id={clipId}>
                  <rect x="0" y="0" width={MAP_VIEW} height={MAP_VIEW} />
                </clipPath>
              </defs>
              <MapTiles stem={map.stem} base={map.art.src} box={viewport.box} widthPx={viewport.widthPx} className={styles.art} />
              <g key={layer} clipPath={`url(#${clipId})`} data-layer={layer} className={styles.cells}>
                {cells.map((c) => (
                  <rect key={`${c.x}:${c.y}`} x={c.x} y={c.y} width={c.size} height={c.size} className={styles.cell} data-step={densityStep(c.n, max)}>
                    <title>{`${layerLabel} ${fmt.int(c.n)}`}</title>
                  </rect>
                ))}
              </g>
            </svg>
            <figcaption className={styles.tools}>
              <span className={styles.layers} role="group" aria-label={t("지도 레이어")}>
                {(["landings", "deaths"] as const).map((l) => (
                  <button key={l} type="button" aria-pressed={layer === l} data-layer={l} onClick={() => setLayer(l)}>
                    {l === "landings" ? t("착지 지점") : t("사망 위치")}
                  </button>
                ))}
              </span>
              <MapZoomControls viewport={viewport} className={styles.zoom} />
            </figcaption>
          </figure>

          <aside className={styles.side}>
            <p className={styles.basis}>
              {overview.sample.matches === 0
                ? t("아직 수집된 경기가 없습니다.")
                : t("이 사이트가 수집한 {v0}경기 기준 ({v1} ~ {v2})", { v0: fmt.int(overview.sample.matches), v1: day(overview.sample.first_at), v2: day(overview.sample.last_at) })}
            </p>
            {overview.thin && overview.sample.matches > 0 ? <p className={styles.thin}>{t("표본 부족: 수집된 경기가 적어 참고용입니다.")}</p> : null}

            {max > 0 ? (
              <ol className={styles.legend} aria-label={t("칸당 횟수")} data-layer={layer}>
                {Array.from({ length: STEPS }, (_, i) => i + 1).map((k) => (
                  <li key={k}>
                    <span className={styles.swatch} data-step={k} aria-hidden="true" />
                    <span className="v2-num">{k === 1 ? `1–${stepUpperBound(k, max)}` : `≤ ${stepUpperBound(k, max)}`}</span>
                  </li>
                ))}
              </ol>
            ) : overview.sample.matches > 0 ? (
              <p className={styles.note}>{t("표시할 위치 데이터가 없습니다.")}</p>
            ) : null}
            <p className={styles.cellNote}>{t("한 칸은 100 m × 100 m 입니다.")}</p>

            {overview.kill_distance_median_m != null ? (
              <p className={styles.distance}>
                <span>{t("킬 거리 중앙값 {v0} m", { v0: fmt.int(overview.kill_distance_median_m) })}</span>
                <span>{t("상위 10% {v1} m", { v1: fmt.int(overview.kill_distance_p90_m ?? overview.kill_distance_median_m) })}</span>
              </p>
            ) : null}

            {(overview.weapons ?? []).length > 0 ? (
              <table className={styles.weapons}>
                <caption>{t("킬 상위 무기")}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t("무기")}</th>
                    <th scope="col">{t("킬")}</th>
                    <th scope="col">{t("헤드샷")}</th>
                    <th scope="col">{t("중앙 거리")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(overview.weapons ?? []).map((w) => {
                    const id = resolveDamageCauser(w.damage_causer);
                    return (
                      <tr key={w.damage_causer}>
                        <th scope="row">
                          <span className={styles.weaponName}>
                            {id.icon ? <img src={id.icon.src} alt="" width={40} height={20} loading="lazy" decoding="async" /> : null}
                            <span>{t(id.name)}</span>
                          </span>
                        </th>
                        <td className="v2-num">{fmt.int(w.kills)}</td>
                        <td className="v2-num">{w.kills > 0 ? `${Math.round((w.headshot_kills / w.kills) * 100)}%` : "—"}</td>
                        <td className="v2-num">{w.median_distance_m == null ? "—" : `${fmt.int(w.median_distance_m)} m`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : null}
          </aside>
        </div>
      )}
    </section>
  );
}
