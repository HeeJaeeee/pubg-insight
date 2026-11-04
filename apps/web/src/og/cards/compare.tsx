import type { RecentMatches, WeaponAnalyticsCollection } from "@/api/product";
import { bestIndexes, parseCompareTokens, topWeapon, type CompareRow } from "@/v2/model/compare";
import { fmt } from "@/v2/model/player";
import { C, Frame, weaponImage, downloadName, fallbackCard, ogApi, ogLocale, ogPlayerName, ogResponse, tr, ogKey } from "@/og/render";

const mean = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** Up to 4 players side by side over their recent matches (stored headers only, no season/ranked lookups). */
export async function compareCard(request: Request) {
  const url = new URL(request.url);
  const api = ogApi(request);
  const locale = ogLocale(url.searchParams.get("locale"));
  const targets = parseCompareTokens(url.searchParams.getAll("p")).filter((t) => ogPlayerName(t.playerName));
  const title = tr(locale, "플레이어 비교");
  if (targets.length < 2) return ogResponse(fallbackCard(locale, title), { complete: false, key: ogKey(url) });

  const players = await Promise.all(
    targets.map(async ({ platform, playerName }) => {
      const path = { params: { path: { platform, player_name: playerName } } };
      const [matches, weapons] = await Promise.all([
        api.GET("/api/v1/players/{platform}/{player_name}/matches", path).then((r) => r.data as RecentMatches | undefined).catch(() => undefined),
        api.GET("/api/v1/players/{platform}/{player_name}/weapons", path).then((r) => r.data as WeaponAnalyticsCollection | undefined).catch(() => undefined),
      ]);
      const played = (matches?.matches ?? []).filter((m) => m.placement != null);
      const weapon = topWeapon({ key: playerName, platform, playerName, season: null, ranked: null, matches, weapons, mastery: null });
      return { name: matches?.player_name ?? playerName, played, weapon, ready: matches?.state === "ready" };
    }),
  );
  if (players.filter((p) => p.played.length > 0).length < 2) return ogResponse(fallbackCard(locale, title), { complete: false, key: ogKey(url) });

  const rows: CompareRow[] = [
    { key: "place", group: "", label: "평균 순위", better: "low", values: players.map((p) => mean(p.played.map((m) => m.placement))), format: (v) => (v == null ? "—" : `#${v.toFixed(1)}`) },
    { key: "kills", group: "", label: "평균 킬", better: "high", values: players.map((p) => mean(p.played.map((m) => m.kills))), format: (v) => (v == null ? "—" : v.toFixed(2)) },
    { key: "dmg", group: "", label: "평균 딜량", better: "high", values: players.map((p) => mean(p.played.map((m) => m.damage_dealt))), format: fmt.int },
    {
      key: "top10",
      group: "",
      label: "TOP 10",
      better: "high",
      values: players.map((p) => (p.played.length ? p.played.filter((m) => m.placement! <= 10).length / p.played.length : null)),
      format: (v) => (v == null ? "—" : `${fmt.pct(v)}%`),
    },
  ];
  const icons = await Promise.all(players.map((p) => weaponImage(p.weapon?.identity.id)));
  const sample = Math.max(...players.map((p) => p.played.length));
  const colWidth = Math.floor((1200 - 112 - 240) / players.length);

  const card = (
    <Frame title={title} subtitle={tr(locale, "최근 {v0}경기 기준", { v0: sample })}>
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ display: "flex", alignItems: "flex-end", paddingBottom: 10, borderBottom: `1px solid ${C.edge}` }}>
          <div style={{ display: "flex", width: 240 }} />
          {players.map((p, i) => (
            <div key={p.name} style={{ display: "flex", flexDirection: "column", width: colWidth, paddingRight: 12 }}>
              <div style={{ display: "flex", fontSize: 28, fontWeight: 800, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{p.name}</div>
              <div style={{ display: "flex", alignItems: "center", height: 44, marginTop: 2, color: C.ink3, fontSize: 18, fontWeight: 500 }}>
                {icons[i] ? <img src={icons[i]!} width={96} height={44} style={{ objectFit: "contain", marginRight: 6 }} alt="" /> : null}
                {p.weapon ? tr(locale, p.weapon.identity.name) : "—"}
              </div>
            </div>
          ))}
        </div>
        {rows.map((row) => {
          const best = bestIndexes(row);
          return (
            <div key={row.key} style={{ display: "flex", alignItems: "center", height: 54, borderBottom: `1px solid ${C.edge}` }}>
              <div style={{ display: "flex", width: 240, fontSize: 22, fontWeight: 500, color: C.ink2 }}>{tr(locale, row.label)}</div>
              {row.values.map((v, i) => (
                <div key={i} style={{ display: "flex", width: colWidth, fontSize: 32, fontWeight: 800, color: best.includes(i) ? C.signal : C.ink }}>
                  {row.format(v)}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </Frame>
  );
  return ogResponse(card, { complete: players.every((p) => p.ready), key: ogKey(url), download: downloadName(url, `compare-${players.map((p) => p.name).join("-")}`) });
}
