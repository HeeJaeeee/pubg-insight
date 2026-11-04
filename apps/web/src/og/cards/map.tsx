import { mapKeyFromSlug, resolveDamageCauser, resolveMap } from "@/v2/assets/registry";
import { MAP_VIEW, STEP_OPACITY, densityStep, plotCells } from "@/v2/model/mapDensity";
import { fmt } from "@/v2/model/player";
import { C, Frame, Stat, asset, densityLayer, weaponImage, downloadName, fallbackCard, ogApi, ogLocale, ogResponse, tr, ogKey } from "@/og/render";

const SIDE = 630;

/** Map distribution card: landings (or deaths) aggregated from the matches this site collected. */
export async function mapCard(request: Request) {
  const url = new URL(request.url);
  const api = ogApi(request);
  const locale = ogLocale(url.searchParams.get("locale"));
  const slug = url.searchParams.get("map");
  const mapKey = slug && /^[a-z-]{1,24}$/.test(slug) ? mapKeyFromSlug(slug) : null;
  const layer = url.searchParams.get("layer") === "deaths" ? "deaths" : "landings";
  if (!mapKey) return ogResponse(fallbackCard(locale), { complete: false });

  const map = resolveMap(mapKey);
  const title = tr(locale, map.nameKo);
  const overview = await api.GET("/api/v1/maps/{map_name}", { params: { path: { map_name: mapKey } } }).then((r) => r.data).catch(() => undefined);
  const art = await asset(map.stem ? `/og/maps/${map.stem}.jpg` : undefined);
  if (!overview || !map.worldSize || !art || overview.sample.matches === 0) return ogResponse(fallbackCard(locale, title), { complete: false, key: ogKey(url) });

  const cells = plotCells(overview[layer] ?? [], overview.cell_cm, map.worldSize);
  const max = cells.reduce((m, c) => Math.max(m, c.n), 0);
  const fill = layer === "landings" ? C.signal : C.danger;
  const layerPng = densityLayer(
    cells.map((c) => ({ ...c, alpha: STEP_OPACITY[densityStep(c.n, max)] })),
    MAP_VIEW,
    SIDE,
    layer === "landings" ? [0xf2, 0xc2, 0x30] : [0xef, 0x53, 0x50],
    { rgb: [0x0b, 0x0e, 0x10], alpha: 0.35 },
  );
  const weapons = (overview.weapons ?? []).slice(0, 3).map((w) => ({ w, id: resolveDamageCauser(w.damage_causer) }));
  const icons = await Promise.all(weapons.map(({ id }) => (id.weaponId ? weaponImage(id.weaponId) : asset(id.icon?.src))));

  const media = (
    <div style={{ display: "flex", position: "relative", width: SIDE, height: SIDE }}>
      <img src={art} width={SIDE} height={SIDE} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      <img src={layerPng} width={SIDE} height={SIDE} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
    </div>
  );

  const card = (
    <Frame title={title} subtitle={tr(locale, layer === "landings" ? "착지 지점" : "사망 위치")} media={media}>
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ display: "flex", gap: 48 }}>
          <Stat label={tr(locale, "수집 경기")} value={fmt.int(overview.sample.matches)} size={36} />
          <Stat label={tr(locale, layer === "landings" ? "착지 횟수" : "사망 횟수")} value={fmt.int(overview.sample[layer])} tone={fill} size={36} />
        </div>
        {weapons.length ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 22, gap: 8 }}>
            <div style={{ display: "flex", fontSize: 20, fontWeight: 500, color: C.ink3 }}>
              {overview.kill_distance_median_m != null
                ? `${tr(locale, "킬 상위 무기")} · ${tr(locale, "킬 거리 중앙값 {v0} m", { v0: fmt.int(overview.kill_distance_median_m) })}`
                : tr(locale, "킬 상위 무기")}
            </div>
            {weapons.map(({ w, id }, i) => (
              <div key={w.damage_causer} style={{ display: "flex", alignItems: "center", background: C.steel1, borderRadius: 6, padding: "6px 14px 6px 8px" }}>
                <div style={{ display: "flex", width: 80, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 4 }}>
                  {icons[i] ? <img src={icons[i]!} width={72} height={36} style={{ objectFit: "contain" }} alt="" /> : null}
                </div>
                <div style={{ display: "flex", marginLeft: 12, flex: 1, fontSize: 22, fontWeight: 700 }}>{tr(locale, id.name)}</div>
                <div style={{ display: "flex", fontSize: 22, fontWeight: 800 }}>{tr(locale, "{v0}킬", { v0: w.kills })}</div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </Frame>
  );
  return ogResponse(card, { complete: !overview.thin, key: ogKey(url), download: downloadName(url, `${map.name}-${layer}`) });
}
