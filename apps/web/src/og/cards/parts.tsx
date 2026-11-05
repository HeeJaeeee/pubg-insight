import { buildAttachmentSlots, buildLoadout, fmt } from "@/v2/model/player";
import { C, Frame, Stat, attachmentImage, weaponImage, downloadName, fallbackCard, ogApi, ogItemId, ogLocale, ogPlatform, ogPlayerName, ogResponse, tr, ogKey } from "@/og/render";

/** Player loadout card: the selected (or most used) gun and its most used part per slot. */
export async function partsCard(request: Request) {
  const url = new URL(request.url);
  const api = ogApi(request);
  const locale = ogLocale(url.searchParams.get("locale"));
  const platform = ogPlatform(url.searchParams.get("platform"));
  const name = ogPlayerName(url.searchParams.get("name"));
  const requested = ogItemId(url.searchParams.get("weapon"));
  if (!platform || !name) return ogResponse(fallbackCard(locale), { complete: false });

  const path = { platform, player_name: name };
  const res = await api.GET("/api/v1/players/{platform}/{player_name}/weapons", { params: { path } }).catch(() => null);
  const weapons = res?.data;
  // no answer (not a 404 "unknown player") is an outage, not an empty player
  const outage = !weapons && res?.response.status !== 404;
  const loadout = buildLoadout(weapons);
  const weapon = loadout.combat.find((w) => w.identity.id === requested) ?? loadout.combat[0];
  if (!weapon) return ogResponse(fallbackCard(locale, name), { complete: false, key: ogKey(url), transient: outage });

  const attachments = await api
    .GET("/api/v1/players/{platform}/{player_name}/weapons/{weapon_item_id}/attachments", { params: { path: { ...path, weapon_item_id: weapon.identity.id } } })
    .then((r) => r.data)
    .catch(() => undefined);
  const parts = buildAttachmentSlots(attachments)
    .map((slot) => slot.choices[0]!)
    .sort((a, b) => b.usageMatches - a.usageMatches)
    .slice(0, 4);

  const [image, ...icons] = await Promise.all([weaponImage(weapon.identity.id), ...parts.map((p) => attachmentImage(p.rawId, p.identity.icon?.src ?? p.identity.hud?.src))]);

  const card = (
    <Frame
      title={`${name} · ${tr(locale, weapon.identity.name)}`}
      subtitle={tr(locale, "최근 {v0}경기 중 {v1}경기 사용", { v0: weapon.sampleMatches, v1: weapon.usageMatches })}
    >
      <div style={{ display: "flex", flex: 1, gap: 40 }}>
        <div style={{ display: "flex", width: 600, alignItems: "center", justifyContent: "center" }}>
          {image ? <img src={image} width={600} height={420} style={{ objectFit: "contain" }} alt="" /> : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", gap: 48 }}>
            <Stat label={tr(locale, "사용 시 평균 순위")} value={fmt.place(weapon.averagePlacement)} tone={C.signal} size={36} />
            <Stat label="TOP 10" value={weapon.top10Rate == null ? "—" : `${fmt.pct(weapon.top10Rate)}%`} size={36} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 14, gap: 6 }}>
            {parts.map((part, i) => {
              const delta = part.averagePlacement != null && weapon.averagePlacement != null ? weapon.averagePlacement - part.averagePlacement : null;
              const shown = delta != null && Math.abs(delta) >= 0.5;
              return (
                <div key={part.rawId} style={{ display: "flex", alignItems: "center", background: C.steel1, borderRadius: 6, padding: "5px 14px 5px 6px" }}>
                  <div style={{ display: "flex", width: 44, height: 44, alignItems: "center", justifyContent: "center", background: C.steel3, borderRadius: 4 }}>
                    {icons[i] ? <img src={icons[i]!} width={38} height={38} style={{ objectFit: "contain" }} alt="" /> : null}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", marginLeft: 12, flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", fontSize: 20, fontWeight: 700, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{tr(locale, part.identity.name)}</div>
                    <div style={{ display: "flex", fontSize: 16, fontWeight: 500, color: C.ink3 }}>{tr(locale, "{v0}경기 장착", { v0: part.usageMatches })}</div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", marginLeft: 12 }}>
                    <div style={{ display: "flex", fontSize: 26, fontWeight: 800, color: C.signal }}>{fmt.place(part.averagePlacement)}</div>
                    {shown ? (
                      <div style={{ display: "flex", fontSize: 16, fontWeight: 700, color: delta! > 0 ? C.live : C.danger }}>{`${delta! > 0 ? "▲" : "▼"} ${Math.abs(delta!).toFixed(1)}`}</div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Frame>
  );
  return ogResponse(card, { complete: weapons?.state === "ready", key: ogKey(url), download: downloadName(url, `${name}-${weapon.identity.name}`) });
}
