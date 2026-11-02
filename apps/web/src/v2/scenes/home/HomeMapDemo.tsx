"use client";
import { useQuery } from "@tanstack/react-query";
import { useId, useMemo, useState, type CSSProperties } from "react";

import { mapOverviewQueryOptions } from "@/api/maps";
import { useTranslations } from "@/i18n/useTranslations";
import { resolveMap } from "@/v2/assets/registry";
import { STEP_OPACITY, densityStep, plotCells } from "@/v2/model/mapDensity";
import { FULL_BOX, MAP_VIEW, MapTiles } from "@/v2/scenes/combat/mapViewport";
import styles from "@/v2/scenes/home/home.module.css";

const MAP_KEY = "Baltic_Main"; // lobby Erangel (the key the /maps API expects)
type Layer = "landings" | "deaths";

/** Stable 0..1 noise per cell (no Math.random in render: SSR-safe, identical on every replay). */
const noise = (i: number, salt: number) => {
  let h = Math.imul(i * 8 + salt, 2654435761); // fold the salt in first, then avalanche (murmur3 fmix32)
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/**
 * Home preview slide 3: where players land / die on Erangel. Each cell flickers through random opacities
 * (own delay and duration) before settling on its real density step, replayed on every layer switch.
 */
export function HomeMapDemo() {
  const t = useTranslations();
  const clipId = useId();
  const [layer, setLayer] = useState<Layer>("landings");
  const map = resolveMap(MAP_KEY);
  const overview = useQuery(mapOverviewQueryOptions(MAP_KEY));
  const data = overview.data;

  const cells = useMemo(() => {
    if (!data || !map.worldSize) return [];
    const list = plotCells((layer === "landings" ? data.landings : data.deaths) ?? [], data.cell_cm, map.worldSize);
    const max = list.reduce((m, c) => Math.max(m, c.n), 0);
    return list.map((c, i) => ({ ...c, a: STEP_OPACITY[densityStep(c.n, max)] ?? 0, i }));
  }, [data, layer, map.worldSize]);

  const label = layer === "landings" ? t("착지 지점") : t("사망 위치");
  return (
    <div className={`${styles.demo} ${styles.replayDemo}`}>
      <div className={styles.demoHead}>
        <div>
          <span className={styles.demoName}>{t("맵 분석")}</span>
          <span className={styles.mapDemoSub}>{t("에란겔")}</span>
        </div>
      </div>
      <div className={styles.mapDemoStage} aria-busy={data ? undefined : true}>
        <svg viewBox={`0 0 ${MAP_VIEW} ${MAP_VIEW}`} role="img" aria-label={`${t("에란겔")}: ${label}`} className={styles.mapDemoSvg}>
          <defs>
            <clipPath id={clipId}>
              <rect width={MAP_VIEW} height={MAP_VIEW} />
            </clipPath>
          </defs>
          {map.art ? <MapTiles stem={map.stem} base={map.art.src} box={FULL_BOX} widthPx={560} /> : null}
          <g key={layer} clipPath={`url(#${clipId})`} data-layer={layer} className={styles.mapDemoCells}>
            {cells.map((c) => (
              <rect
                key={`${c.x}:${c.y}`}
                x={c.x}
                y={c.y}
                width={c.size}
                height={c.size}
                style={
                  {
                    "--a": c.a,
                    "--f1": (noise(c.i, 1) * 0.9).toFixed(2),
                    "--f2": (noise(c.i, 2) * 0.9).toFixed(2),
                    "--f3": (noise(c.i, 3) * 0.9).toFixed(2),
                    "--d": `${Math.round(noise(c.i, 4) * 900)}ms`,
                    "--t": `${Math.round(1500 + noise(c.i, 5) * 1100)}ms`,
                  } as CSSProperties
                }
              />
            ))}
          </g>
        </svg>
        {overview.isError ? <p className={styles.mapDemoNote} role="alert">{t("지도 데이터를 불러오지 못했습니다. 잠시 뒤 다시 시도하세요.")}</p> : null}
      </div>
      <span className={styles.mapDemoLayers} role="group" aria-label={t("지도 레이어")}>
        {(["landings", "deaths"] as const).map((l) => (
          <button key={l} type="button" aria-pressed={layer === l} onClick={() => setLayer(l)}>
            {l === "landings" ? t("착지 지점") : t("사망 위치")}
          </button>
        ))}
      </span>
    </div>
  );
}
