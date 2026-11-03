"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { playerPath } from "@/v2/data/paths";

import type { CombatEvent, MatchReplay } from "@/api/product";
import { resolveDamageCauser, resolveMap } from "@/v2/assets/registry";
import { prefersReducedMotion } from "@/motion/v2";
import combatStyles from "@/v2/scenes/combat/combat.module.css";
import { clock } from "@/v2/scenes/combat/MatchCombat";
import { MAP_VIEW, MAX_INTERPOLATION_GAP, MapTiles, MapZoomControls, boxToViewBox, useMapViewport } from "@/v2/scenes/combat/mapViewport";
import styles from "@/v2/scenes/combat/replay.module.css";

const VIEW = MAP_VIEW;
/** Visible map width (plot units) when follow mode starts from the full map. */
const FOLLOW_SIZE = 160;
const SPEEDS = [1, 4, 8, 16] as const;
/** How long a fight line / feed entry stays visible, in match seconds. */
const EVENT_WINDOW = 8;

type Pt = { t: number; x: number; y: number };

/** Position at time t by linear interpolation along a time-sorted route (null before the first sample). */
export function positionAt(route: readonly Pt[], t: number, maxGap = MAX_INTERPOLATION_GAP): { x: number; y: number } | null {
  if (route.length === 0 || t < route[0]!.t) return null;
  const last = route[route.length - 1]!;
  if (t >= last.t) return { x: last.x, y: last.y };
  let lo = 0;
  let hi = route.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (route[mid]!.t <= t) lo = mid;
    else hi = mid;
  }
  const a = route[lo]!;
  const b = route[hi]!;
  if (b.t - a.t > maxGap) return { x: a.x, y: a.y };
  const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

/**
 * Every death time of a replay player (respawn modes revive players). Payloads without `death_times`
 * (older fixtures, the home demo) only carry the last death and their routes still hold corpse samples,
 * so they are `legacy`: dead from that time on, for good.
 */
export function deathTimesOf(p: { death_times?: readonly number[] | null; death_seconds?: number | null }): { times: readonly number[]; legacy: boolean } {
  if (p.death_times) return { times: p.death_times, legacy: false };
  return { times: p.death_seconds != null ? [p.death_seconds] : [], legacy: true };
}

/**
 * Where a player is at time t and whether they are dead. A player is dead from a death until their next
 * ground sample (the respawn landing); the marker then sits where they died. Legacy rows (corpse samples in
 * the route) keep the 60 s hold across sample gaps.
 */
export function playerStateAt(
  route: readonly Pt[],
  { times: deaths, legacy }: { times: readonly number[]; legacy: boolean },
  t: number,
  deathPosition?: (deathTime: number) => { x: number; y: number } | null,
): { pos: { x: number; y: number } | null; dead: boolean } {
  let d = -1;
  for (const x of deaths) if (x <= t && x > d) d = x;
  if (legacy) return d >= 0 ? { pos: positionAt(route, d), dead: true } : { pos: positionAt(route, t), dead: false };
  if (d >= 0 && !route.some((r) => r.t > d && r.t <= t)) {
    const before = route.filter((r) => r.t <= d).pop();
    return { pos: deathPosition?.(d) ?? (before ? { x: before.x, y: before.y } : null), dead: true };
  }
  // Alive: the route holds living movement only, so a long gap is missing telemetry (the vehicle kept going)
  // and is interpolated, except across a death that falls inside the segment.
  const next = route.find((r) => r.t > t);
  const prev = route.filter((r) => r.t <= t).pop();
  if (prev && next && deaths.some((x) => x > prev.t && x <= next.t)) return { pos: { x: prev.x, y: prev.y }, dead: false };
  return { pos: positionAt(route, t, Infinity), dead: false };
}

/** Latest zone sample at or before t. */
export function zoneAt<Z extends { t: number }>(zones: readonly Z[], t: number): Z | null {
  let found: Z | null = null;
  for (const z of zones) {
    if (z.t <= t) found = z;
    else break;
  }
  return found;
}

/** Home demo playback speed (a whole match in about 90 s). */
const DEMO_SPEED = 16;

/**
 * 2D replay: every player's ground route over the official map, zone circles, and fights as
 * they happen. Starts paused (and never autoplays); the timeline is a native range input.
 *
 * `demo` (Home preview, P18 §3 amendment 2026-10-30): map only, no panning/zoom (page scroll stays
 * free), no player links; autoplays and loops while visible unless reduced motion is set, in which
 * case it shows a still frame of a live fight. Pressing pause ends the autoplay.
 */
export function ReplayView({ replay, demo = false }: { replay: MatchReplay | null | undefined; demo?: boolean }) {
    const tr = useTranslations();
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(demo ? DEMO_SPEED : 8);
  const [follow, setFollow] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [reduced, setReduced] = useState(false);
  useEffect(() => setReduced(prefersReducedMotion()), []);
  const tRef = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  // demo: the visitor paused by hand, so visibility no longer starts playback
  const heldRef = useRef(false);
  // demo: loops restart at the drop, not at an empty pre-landing map
  const loopStartRef = useRef(0);
  // dragging / zooming by hand takes over from follow mode
  const stopFollow = useCallback(() => setFollow(false), []);
  const viewport = useMapViewport(undefined, stopFollow, demo);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const players = replay?.players ?? [];
  const me = replay?.account_id ?? null;
  const myTeam = players.find((p) => p.account_id === me)?.team_id ?? null;
  const map = resolveMap(replay?.map_name ?? "");
  const scale = map.worldSize ? VIEW / map.worldSize : null;
  // a victim's exact position at each death, from the kill events
  const deathPosition = useCallback(
    (accountId: string) => (at: number) => {
      const e = (replay?.events ?? []).find((k) => k.kind === "kill" && k.victim_account_id === accountId && k.elapsed_seconds === at);
      return e?.victim_position ?? null;
    },
    [replay],
  );
  const duration = useMemo(() => {
    const last = Math.max(0, ...players.flatMap((p) => (p.route ?? []).map((r) => r.t)), ...(replay?.events ?? []).map((e) => e.elapsed_seconds ?? 0));
    return Math.max(replay?.duration_seconds ?? 0, Math.ceil(last));
  }, [players, replay]);

  // demo: start at the drop (autoplay) or on the first fight involving the subject's team (still frame)
  const ready = demo && players.length > 0;
  useEffect(() => {
    if (!ready) return;
    const drop = Math.min(...players.map((p) => p.route?.[0]?.t ?? Infinity));
    loopStartRef.current = Number.isFinite(drop) ? drop : 0;
    const teamIds = new Set(players.filter((p) => myTeam != null && p.team_id === myTeam).map((p) => p.account_id));
    const fight = (replay?.events ?? []).find((e) => teamIds.has(e.attacker_account_id ?? "") || teamIds.has(e.victim_account_id ?? ""));
    setT(prefersReducedMotion() ? (fight?.elapsed_seconds ?? duration / 2) : Number.isFinite(drop) ? drop : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per loaded replay
  }, [ready]);
  useEffect(() => {
    const el = rootRef.current;
    if (!ready || !el || prefersReducedMotion() || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => {
      if (!heldRef.current) setPlaying(!!entry?.isIntersecting);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [ready]);

  // follow mode: keep the followed player centred (at the current zoom, or FOLLOW_SIZE from full view)
  const { setBox, box: currentBox } = viewport;
  useEffect(() => {
    if (!follow || !scale) return;
    const target = players.find((p) => p.account_id === (focusId ?? me));
    const pos = target ? playerStateAt(target.route ?? [], deathTimesOf(target), t, deathPosition(target.account_id)).pos : null;
    if (!pos) return;
    const size = currentBox.size < VIEW - 0.5 ? currentBox.size : FOLLOW_SIZE;
    setBox({ x: pos.x * scale - size / 2, y: pos.y * scale - size / 2, size });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-centre on time/target changes, not on our own box updates
  }, [follow, t, focusId, me, players, scale, setBox, deathPosition]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let prev = performance.now();
    let acc = 0;
    const tick = (now: number) => {
      const dt = (now - prev) / 1000;
      prev = now;
      acc += dt;
      // ~20 state updates per second keeps 100 SVG markers cheap
      if (acc >= 0.05) {
        const next = Math.min(duration, tRef.current + acc * speed);
        acc = 0;
        setT(next);
        if (next >= duration) {
          if (demo) {
            setT(loopStartRef.current);
            tRef.current = loopStartRef.current;
          } else {
            setPlaying(false);
            return;
          }
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, duration, demo]);

  if (replay === undefined) return <p className={styles.mapPending} role="status" aria-busy="true">{tr("리플레이를 불러오는 중…")}</p>;
  if (replay === null) return <p className={styles.note}>{tr("리플레이를 불러오지 못했습니다.")}</p>;
  if (replay.state === "pending" && players.every((p) => (p.route ?? []).length === 0)) {
    return <p className={styles.mapPending} role="status">{tr("이 경기의 이동 기록을 분석하는 중입니다. 잠시 뒤 자동으로 표시됩니다.")}</p>;
  }
  if (!map.art || !scale) return <p className={styles.note}>{tr("이 맵은 리플레이를 지원하지 않습니다.")}</p>;

  const s = (v: number) => v * scale;
  const zone = zoneAt(replay.zones ?? [], t);
  const recent = (replay.events ?? []).filter((e) => e.elapsed_seconds != null && e.elapsed_seconds <= t && e.elapsed_seconds > t - EVENT_WINDOW);
  const alive = players.filter((p) => !playerStateAt(p.route ?? [], deathTimesOf(p), t).dead).length;

  const followed = players.find((p) => p.account_id === (focusId ?? me));
  const followPos = followed ? playerStateAt(followed.route ?? [], deathTimesOf(followed), t, deathPosition(followed.account_id)).pos : null;
  const box = viewport.box;
  const viewBox = boxToViewBox(box);
  // Markers are sized in screen pixels (px = plot units per pixel) and grow a little as the map
  // zooms in, so the player icon and name stay readable at high magnification.
  const px = box.size / Math.max(1, viewport.widthPx);
  const u = px * 0.8; // line widths: constant on screen, equal to the old look at ~800 px wide
  const boost = Math.min(1.6, 1 + 0.25 * Math.log2(VIEW / box.size));

  return (
    <div ref={rootRef} className={styles.replay} data-demo={demo || undefined}>
      <div className={styles.stage}>
        <svg
          className={styles.map}
          data-v2-dark=""
          viewBox={viewBox}
          {...viewport.bind}
          role="application"
          aria-roledescription={tr("확대 가능한 지도")}
          aria-label={
            demo
              ? tr("2D 리플레이 시연 {v0} / {v1}, 생존 {v2}명", { v0: clock(t), v1: clock(duration), v2: alive })
              : tr("2D 리플레이 {v0} / {v1}, 생존 {v2}명. 휠, 드래그, 두 손가락으로 확대하거나 이동, 키보드 + − 0 및 방향키", { v0: clock(t), v1: clock(duration), v2: alive })
          }
          tabIndex={0}
        >
          <MapTiles stem={map.stem} base={map.art.src} box={box} widthPx={viewport.widthPx} className={styles.art} />
          {zone?.white && zone.white_radius ? (
            <circle cx={s(zone.white.x)} cy={s(zone.white.y)} r={s(zone.white_radius)} className={styles.white} strokeWidth={1.6 * u} />
          ) : null}
          {zone?.blue && zone.blue_radius ? (
            <circle cx={s(zone.blue.x)} cy={s(zone.blue.y)} r={s(zone.blue_radius)} className={styles.blue} strokeWidth={2.4 * u} />
          ) : null}
          {recent.map((e, i) => {
            if (!e.attacker_position || !e.victim_position) return null;
            const age = (t - (e.elapsed_seconds ?? t)) / EVENT_WINDOW;
            return (
              <line
                key={`l${i}`}
                x1={s(e.attacker_position.x)}
                y1={s(e.attacker_position.y)}
                x2={s(e.victim_position.x)}
                y2={s(e.victim_position.y)}
                className={styles.shot}
                data-kind={e.kind}
                strokeWidth={1.4 * u}
                opacity={1 - age}
              />
            );
          })}
          {players.map((p) => {
            const route = p.route ?? [];
            const { pos: at, dead } = playerStateAt(route, deathTimesOf(p), t, deathPosition(p.account_id));
            if (!at) return null;
            const role = p.account_id === me ? "me" : myTeam != null && p.team_id === myTeam ? "team" : "other";
            const x = s(at.x);
            const y = s(at.y);
            const mine = role === "me";
            // own and teammate markers are slightly enlarged (and grow a little with zoom); others keep their size
            const r = (mine ? 6.5 : role === "team" ? 5 : 3) * (role === "other" ? 1 : boost) * px;
            return (
              <g key={p.account_id} className={styles.player} data-role={role} data-dead={dead || undefined} data-focus={p.account_id === focusId || undefined}>
                <title>{`${p.player_name}${dead ? tr(" (사망)") : ""}`}</title>
                {dead ? (
                  <path d={`M${x - r},${y - r}L${x + r},${y + r}M${x + r},${y - r}L${x - r},${y + r}`} strokeWidth={2 * px} />
                ) : (
                  <circle cx={x} cy={y} r={r} strokeWidth={1.5 * px} />
                )}
                {role !== "other" && !dead ? (
                  <text x={x + r + 3 * px} y={y + (mine ? 4 : 3.5) * boost * px} fontSize={(mine ? 12 : 10.5) * boost * px} strokeWidth={3.5 * px}>
                    {p.player_name}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>

        <div className={styles.controls}>
          <button
            type="button"
            className={styles.play}
            onClick={() => {
              if (t >= duration) setT(0);
              heldRef.current = playing;
              setPlaying((v) => !v);
            }}
            aria-label={playing ? tr("일시정지") : tr("재생")}
          >
            {playing ? "❚❚" : "▶"}
          </button>
          <input
            type="range"
            className={styles.scrub}
            style={{ ["--p" as string]: duration > 0 ? `${(Math.round(t) / duration) * 100}%` : "0%" }}
            min={0}
            max={duration}
            step={1}
            value={Math.round(t)}
            onChange={(e) => setT(Number(e.target.value))}
            aria-label={tr("재생 위치")}
            aria-valuetext={`${clock(t)} / ${clock(duration)}`}
          />
          <span className={styles.time}>
            {clock(t)} / {clock(duration)}
          </span>
          {demo ? null : (
            <div className={styles.speeds} role="group" aria-label={tr("재생 속도")}>
              {SPEEDS.map((v) => (
                <button key={v} type="button" aria-pressed={v === speed} onClick={() => setSpeed(v)}>
                  {v}×
                </button>
              ))}
            </div>
          )}
          <button type="button" className={styles.follow} aria-pressed={follow} onClick={() => setFollow((f) => !f)} disabled={!followPos && !follow}>
            {follow ? tr("따라가기 끄기") : tr("따라가기")}
          </button>
          <MapZoomControls viewport={viewport} className={`${combatStyles.zoomControls} ${styles.zoom}`} />
        </div>
        {reduced && !demo ? <p className={styles.hint}>{tr("동작 줄이기 설정이 켜져 있어 자동 재생하지 않습니다. 재생 위치를 직접 옮겨 보세요.")}</p> : null}
      </div>

      {demo ? null : (
      <aside className={styles.side}>
        <dl className={styles.facts}>
          <div>
            <dt>{tr("생존")}</dt>
            <dd>
              {alive} / {players.length}
            </dd>
          </div>
          <div>
            <dt>{tr("자기장")}</dt>
            <dd>{zone?.blue_radius ? `${Math.round(zone.blue_radius / 100)}m` : "—"}</dd>
          </div>
        </dl>
        <label className={styles.focus}>
          <span>{tr("따라갈 플레이어")}</span>
          <select value={focusId ?? me ?? ""} onChange={(e) => setFocusId(e.target.value || null)}>
            {[...players]
              .sort((a, b) => {
                if (a.account_id === me) return -1;
                if (b.account_id === me) return 1;
                const aTeam = myTeam != null && a.team_id === myTeam;
                const bTeam = myTeam != null && b.team_id === myTeam;
                if (aTeam && !bTeam) return -1;
                if (!aTeam && bTeam) return 1;
                return a.player_name.localeCompare(b.player_name);
              })
              .map((p) => (
                <option key={p.account_id} value={p.account_id}>
                  {p.player_name}
                  {p.account_id === me ? tr(" (나)") : myTeam != null && p.team_id === myTeam ? tr(" (팀)") : ""}
                </option>
              ))}
          </select>
        </label>
        <ol className={styles.feed} aria-label={tr("최근 교전")} aria-live="off">
          {recent.length === 0 ? <li className={styles.quiet}>{tr("최근 {v0}초 동안 교전 없음", { v0: EVENT_WINDOW })}</li> : null}
          {[...recent].reverse().map((e: CombatEvent, i) => (
            <li key={i} data-mine={e.attacker_account_id === me ? "kill" : e.victim_account_id === me ? "death" : undefined}>
              <span className={styles.feedTime}>{clock(e.elapsed_seconds)}</span>
              <span>
                <b>
                  {e.attacker_name ? (
                    <Link href={playerPath(replay.platform, e.attacker_name)} className={styles.link}>
                      {e.attacker_name}
                    </Link>
                  ) : (
                    resolveDamageCauser(e.damage_causer).name
                  )}
                </b>{" "}
                {e.kind === "knock" ? "⇢" : "→"}{" "}
                <b>
                  <Link href={playerPath(replay.platform, e.victim_name)} className={styles.link}>
                    {e.victim_name}
                  </Link>
                </b>
              </span>
            </li>
          ))}
        </ol>
        <ul className={styles.legend} aria-label={tr("범례")}>
          <li>
            <i data-role="me" /> {tr("나")}</li>
          <li>
            <i data-role="team" /> {tr("팀원")}</li>
          <li>
            <i data-role="other" /> {tr("다른 플레이어")}</li>
          <li>
            <i data-zone="blue" /> {tr("자기장")}</li>
          <li>
            <i data-zone="white" /> {tr("다음 안전 구역")}</li>
        </ul>
      </aside>
      )}
    </div>
  );
}
