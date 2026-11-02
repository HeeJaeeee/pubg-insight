"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { playerPath } from "@/v2/data/paths";

import type { CombatEvent, MatchCombat as MatchCombatData } from "@/api/product";
import { resolveDamageCauser } from "@/v2/assets/registry";
import { fmt } from "@/v2/model/player";
import { CombatMap, MapLegend, type MapLine, type MapMarker, type MapRoute } from "@/v2/scenes/combat/CombatMap";
import styles from "@/v2/scenes/combat/combat.module.css";
import { MAX_INTERPOLATION_GAP } from "@/v2/scenes/combat/mapViewport";

type Layer = "route" | "kills" | "deaths" | "team" | "all";
const LAYERS: { key: Layer; label: string }[] = [
  { key: "route", label: "이동 경로·착지" },
  { key: "kills", label: "내 킬·기절" },
  { key: "deaths", label: "사망 위치" },
  { key: "team", label: "팀원" },
  { key: "all", label: "전체 교전" },
];

export const clock = (s: number | null | undefined) => {
  if (s == null) return "—";
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
};

const eventId = (e: CombatEvent, i: number) => `${e.kind}-${i}`;

function describe(e: CombatEvent): string {
  const causer = resolveDamageCauser(e.damage_causer).name;
  const who = e.attacker_name || causer;
  const act = e.kind === "knock" ? "기절" : "처치";
  return `${clock(e.elapsed_seconds)} ${who} → ${e.victim_name} ${act} (${causer}${e.distance_m != null ? `, ${fmt.int(e.distance_m)}m` : ""}${e.is_headshot ? ", 헤드샷" : ""})`;
}

/**
 * Match combat: official map with layers (my route + landing, my kills/knocks with lines from my
 * position to the victim, where I and my team died, optionally every fight), a kill feed that
 * highlights on the map, and the fight summary.
 */
export function MatchCombat({ combat, accountId }: { combat: MatchCombatData | null | undefined; accountId: string | null }) {
    const tr = useTranslations();
  const [layers, setLayers] = useState<Record<Layer, boolean>>({ route: true, kills: true, deaths: true, team: true, all: false });
  const [feedScope, setFeedScope] = useState<"mine" | "all">("mine");
  const [hot, setHot] = useState<string | null>(null);

  const me = accountId ?? combat?.account_id ?? null;
  const team = useMemo(() => new Set(combat?.team_account_ids ?? []), [combat]);
  const events = combat?.events ?? [];
  const involvesMe = (e: CombatEvent) => Boolean(me) && (e.attacker_account_id === me || e.victim_account_id === me);

  const { routes, markers, lines } = useMemo(() => {
    const routes: MapRoute[] = [];
    const markers: MapMarker[] = [];
    const lines: MapLine[] = [];
    for (const t of combat?.tracks ?? []) {
      const isMe = t.account_id === me;
      const isTeam = !isMe && team.has(t.account_id);
      if ((isMe && layers.route) || (isTeam && layers.team)) {
        // one line per life: a long gap in the samples (death and respawn flight) is not a path
        const pieces: NonNullable<typeof t.route>[] = [];
        for (const pt of t.route ?? []) {
          const cur = pieces[pieces.length - 1];
          if (cur && pt.t - cur[cur.length - 1]!.t <= MAX_INTERPOLATION_GAP) cur.push(pt);
          else pieces.push([pt]);
        }
        pieces.forEach((points, k) => {
          if (points.length > 1) routes.push({ id: `r-${t.account_id}-${k}`, points, variant: isMe ? "me" : "team" });
        });
      }
      if (isMe && layers.route && t.landing) markers.push({ id: `land-${t.account_id}`, at: t.landing, variant: "landing", label: tr("착지 지점") });
    }
    events.forEach((e, i) => {
      const id = eventId(e, i);
      const mine = e.attacker_account_id === me && e.victim_account_id !== me;
      const myDeath = e.kind === "kill" && e.victim_account_id === me;
      const teamDeath = e.kind === "kill" && !myDeath && team.has(e.victim_account_id);
      const v = e.victim_position;
      const a = e.attacker_position;
      if (mine && layers.kills && v) {
        markers.push({ id, at: v, variant: e.kind === "knock" ? "knock" : "kill", label: describe(e) });
        if (a) lines.push({ id, from: a, to: v, variant: e.kind === "knock" ? "knock" : "kill" });
      } else if (myDeath && layers.deaths && v) {
        markers.push({ id, at: v, variant: "death", label: describe(e) });
        if (a) lines.push({ id, from: a, to: v, variant: "death" });
      } else if (teamDeath && layers.team && v) {
        markers.push({ id, at: v, variant: "teamDeath", label: describe(e) });
      } else if (layers.all && e.kind === "kill" && v) {
        markers.push({ id, at: v, variant: "other", label: describe(e) });
      }
    });
    return { routes, markers, lines };
  }, [combat, events, layers, me, team]);

  if (combat === undefined) return <p className={styles.pending} role="status" aria-busy="true">{tr('교전 기록을 불러오는 중…')}</p>;
  if (combat === null) return <p className={styles.pending}>{tr('교전 지도를 불러오지 못했습니다.')}</p>;
  if (combat.state === "pending" && events.length === 0) {
    return <p className={styles.pending}>{tr('이 경기의 위치 기록을 분석하는 중입니다. 잠시 뒤 자동으로 표시됩니다.')}</p>;
  }

  const myKills = events.filter((e) => e.kind === "kill" && e.attacker_account_id === me && e.victim_account_id !== me && !e.is_suicide);
  const myKnocks = events.filter((e) => e.kind === "knock" && e.attacker_account_id === me);
  const headshots = myKills.filter((e) => e.is_headshot).length;
  const longest = Math.max(0, ...myKills.map((e) => e.distance_m ?? 0));
  const death = events.find((e) => e.kind === "kill" && e.victim_account_id === me);
  const feed = feedScope === "mine" ? events.map((e, i) => [e, i] as const).filter(([e]) => involvesMe(e) || team.has(e.victim_account_id)) : events.map((e, i) => [e, i] as const);

  return (
    <div className={styles.combat}>
      <div className={styles.combatSide}>
        <div className={styles.layers} role="group" aria-label={tr('지도 레이어')}>
          {LAYERS.map((l) => (
            <button key={l.key} type="button" aria-pressed={layers[l.key]} onClick={() => setLayers((s) => ({ ...s, [l.key]: !s[l.key] }))}>
              {tr(l.label)}
            </button>
          ))}
        </div>
        <CombatMap
          mapName={combat.map_name}
          routes={routes}
          markers={markers}
          lines={lines}
          highlightId={hot}
          label={tr("교전 지도: 킬 {v0}, 기절 {v1}{v2}", { v0: myKills.length, v1: myKnocks.length, v2: death ? tr(", {v0} 사망", { v0: clock(death.elapsed_seconds) }) : "" })}
        />
        <MapLegend
          items={[
            { variant: "me", label: tr("내 이동 경로") },
            { variant: "landing", label: tr("착지") },
            { variant: "kill", label: tr("킬") },
            { variant: "knock", label: tr("기절") },
            { variant: "death", label: tr("내 사망") },
            { variant: "teamDeath", label: tr("팀원 사망") },
            ...(layers.all ? [{ variant: "other" as const, label: tr("다른 교전") }] : []),
          ]}
        />
      </div>

      <div className={styles.combatSide}>
        <dl className={styles.facts}>
          <div>
            <dt>{tr('킬 / 기절')}</dt>
            <dd>
              {myKills.length} / {myKnocks.length}
            </dd>
          </div>
          <div>
            <dt>{tr('헤드샷 킬')}</dt>
            <dd>{headshots}</dd>
          </div>
          <div>
            <dt>{tr('최장 킬')}</dt>
            <dd>{myKills.length ? `${fmt.int(longest)}m` : "—"}</dd>
          </div>
          <div>
            <dt>{tr('가한 피해')}</dt>
            <dd>{fmt.int(combat.damage_dealt)}</dd>
          </div>
          <div>
            <dt>{tr('받은 피해')}</dt>
            <dd>{fmt.int(combat.damage_taken)}</dd>
          </div>
          <div>
            <dt>{tr('사망')}</dt>
            <dd>{death ? clock(death.elapsed_seconds) : tr('생존')}</dd>
          </div>
        </dl>

        <div className={styles.layers} role="group" aria-label={tr('킬 피드 범위')}>
          <button type="button" aria-pressed={feedScope === "mine"} onClick={() => setFeedScope("mine")}>
            {tr("나·팀 교전")}</button>
          <button type="button" aria-pressed={feedScope === "all"} onClick={() => setFeedScope("all")}>
            {tr("전체 킬 피드")}{" "}{events.length}
          </button>
        </div>
        {feed.length === 0 ? (
          <p className={styles.mapEmpty}>{tr('교전 기록이 없습니다.')}</p>
        ) : (
          <ol className={styles.feed} aria-label={tr('킬 피드')}>
            {feed.map(([e, i]) => {
              const id = eventId(e, i);
              const causer = resolveDamageCauser(e.damage_causer);
              const mine = e.attacker_account_id === me ? "true" : e.victim_account_id === me ? "death" : undefined;
              return (
                <li key={id} data-mine={mine}>
                  <button
                    type="button"
                    aria-pressed={hot === id}
                    onClick={() => setHot((h) => (h === id ? null : id))}
                    onPointerEnter={() => setHot(id)}
                    aria-label={describe(e)}
                  >
                    <span className={styles.feedTime}>{clock(e.elapsed_seconds)}</span>
                    <span className={styles.feedText}>
                      <b>
                        {e.attacker_name ? (
                          <Link href={playerPath(combat!.platform, e.attacker_name)} className={styles.link}>
                            {e.attacker_name}
                          </Link>
                        ) : (
                          causer.name
                        )}
                      </b>{" "}
                      {e.kind === "knock" ? "⇢" : "→"}{" "}
                      <b>
                        <Link href={playerPath(combat!.platform, e.victim_name)} className={styles.link}>
                          {e.victim_name}
                        </Link>
                      </b>{" "}
                      <small>{tr(causer.name)}</small>
                    </span>
                    <span className={styles.feedMeta}>
                      {e.kind === "knock" ? (
                        <span className={styles.tag} data-kind="knock">
                          {tr("기절")}</span>
                      ) : null}
                      {e.is_headshot ? (
                        <span className={styles.tag} data-kind="hs">
                          HS
                        </span>
                      ) : null}
                      {e.distance_m != null ? `${fmt.int(e.distance_m)}m` : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
