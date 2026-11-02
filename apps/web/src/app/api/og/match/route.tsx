import { resolveGameMode, resolveMap } from "@/v2/assets/registry";
import { fmt, formatDuration } from "@/v2/model/player";
import { C, Frame, Stat, asset, downloadName, fallbackCard, ogApi, ogLocale, ogPlatform, ogPlayerName, ogResponse, tr } from "@/og/render";

export const runtime = "nodejs";

const SIDE = 630;

/**
 * One match for one player: map, placement and totals. The whole-match link opens the 2D replay page.
 * Reads the stored match document only (an old header-only match is queued for analysis, exactly as
 * opening the match page does).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const api = ogApi(request);
  const locale = ogLocale(url.searchParams.get("locale"));
  const platform = ogPlatform(url.searchParams.get("platform"));
  const name = ogPlayerName(url.searchParams.get("name"));
  const matchId = url.searchParams.get("match");
  if (!platform || !name || !matchId || !/^[A-Za-z0-9-]{8,64}$/.test(matchId)) return ogResponse(fallbackCard(locale), { complete: false });

  const match = await api.GET("/api/v1/matches/{platform}/{match_id}", { params: { path: { platform, match_id: matchId } } }).then((r) => r.data).catch(() => undefined);
  const me = match?.participants?.find((p) => p.player_name.toLowerCase() === name.toLowerCase());
  if (!match || !me) return ogResponse(fallbackCard(locale, name), { complete: false });

  const map = match.map_name ? resolveMap(match.map_name) : null;
  const art = await asset(map?.stem ? `/og/maps/${map.stem}.jpg` : undefined);
  const teams = new Set((match.participants ?? []).map((p) => p.team_id ?? p.placement)).size;
  const kills = me.kills ?? (me.weapons ?? []).reduce((s, w) => s + w.kills, 0);
  const damage = me.damage_dealt ?? (me.weapons ?? []).reduce((s, w) => s + w.damage, 0);
  const subtitle = [
    map?.known ? tr(locale, map.nameKo) : null,
    match.game_mode ? tr(locale, resolveGameMode(match.game_mode).labelKo) : null,
    match.ended_at ? new Date(match.ended_at).toLocaleDateString(locale === "en" ? "en-US" : "ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const media = art ? (
    <div style={{ display: "flex", position: "relative", width: SIDE, height: SIDE }}>
      <img src={art} width={SIDE} height={SIDE} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      <div style={{ display: "flex", position: "absolute", left: 32, bottom: 32, background: C.signal, color: C.signalInk, fontSize: 24, fontWeight: 800, padding: "8px 16px", borderRadius: 4 }}>
        {tr(locale, "2D 리플레이")}
      </div>
    </div>
  ) : undefined;

  const won = me.placement === 1;
  const card = (
    <Frame title={name} subtitle={subtitle} media={media}>
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ display: "flex", alignItems: "baseline" }}>
          <div style={{ display: "flex", fontSize: 96, fontWeight: 800, color: won ? C.signal : C.ink, lineHeight: 1 }}>{me.placement == null ? "—" : `#${me.placement}`}</div>
          <div style={{ display: "flex", marginLeft: 14, fontSize: 28, fontWeight: 500, color: C.ink3 }}>{`/ ${teams}`}</div>
        </div>
        <div style={{ display: "flex", gap: 44, marginTop: 28 }}>
          <Stat label={tr(locale, "킬")} value={fmt.int(kills)} tone={C.signal} size={40} />
          <Stat label={tr(locale, "딜량")} value={fmt.int(damage)} size={40} />
          {me.time_survived != null ? <Stat label={tr(locale, "생존")} value={formatDuration(me.time_survived, locale)} size={40} /> : null}
        </div>
      </div>
    </Frame>
  );
  return ogResponse(card, { complete: match.state === "ready", download: downloadName(url, `${name}-${matchId.slice(0, 8)}`) });
}
