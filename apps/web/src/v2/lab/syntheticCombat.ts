/**
 * LAB ONLY — deterministic synthetic combat data for visual review of the combat map.
 * The captured lab fixtures predate the spatial telemetry endpoints (migration 0006), so these
 * shapes are generated from the fixture's real participants/weapons with a seeded PRNG.
 * Never imported by production routes (the lab is 404 unless PUBG_INSIGHT_LAB=1).
 */
import type { MatchCombat, MatchDetail, MatchReplay, PlayerCombat, PlayerMastery, RecentMatches } from "@/api/product";

function rng(seedText: string) {
  let s = 0;
  for (const ch of seedText) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const WORLD = 816_000;
const CAUSERS = ["WeapHK416_C", "WeapBerylM762_C", "WeapMini14_C", "WeapAK47_C", "WeapKar98k_C", "WeapSKS_C"];

function walk(r: () => number, start: { x: number; y: number }, steps: number) {
  const pts = [{ t: 100, ...start }];
  let { x, y } = start;
  let heading = r() * Math.PI * 2;
  for (let i = 1; i < steps; i++) {
    heading += (r() - 0.5) * 1.1;
    const d = 6_000 + r() * 14_000;
    x = Math.min(WORLD - 10_000, Math.max(10_000, x + Math.cos(heading) * d));
    y = Math.min(WORLD - 10_000, Math.max(10_000, y + Math.sin(heading) * d));
    pts.push({ t: 100 + i * 30, x, y });
  }
  return pts;
}

export function syntheticMatchCombat(match: MatchDetail, accountId: string | null): MatchCombat {
  const r = rng(match.match_id);
  const participants = match.participants ?? [];
  const me = participants.find((p) => p.account_id === accountId) ?? participants[0];
  const team = me ? participants.filter((p) => p.placement != null && p.placement === me.placement).map((p) => p.account_id) : [];
  const start = { x: 180_000 + r() * 450_000, y: 180_000 + r() * 450_000 };
  const myRoute = walk(r, start, 24 + Math.floor(r() * 20));
  const others = participants.filter((p) => p.account_id !== me?.account_id && !team.includes(p.account_id));
  const events: MatchCombat["events"] = [];
  const myKills = me?.kills ?? (me?.weapons ?? []).reduce((s, w) => s + w.kills, 0);
  for (let i = 0; i < Math.max(myKills, 2); i++) {
    const at = myRoute[Math.min(myRoute.length - 1, 4 + i * 3)]!;
    const victim = others[i % Math.max(1, others.length)];
    const dist = 800 + r() * 18_000;
    const ang = r() * Math.PI * 2;
    const vp = { x: at.x + Math.cos(ang) * dist, y: at.y + Math.sin(ang) * dist };
    const causer = CAUSERS[Math.floor(r() * CAUSERS.length)]!;
    const common = {
      attacker_account_id: me?.account_id ?? "",
      attacker_name: me?.player_name ?? "",
      attacker_position: { x: at.x, y: at.y },
      victim_account_id: victim?.account_id ?? `v${i}`,
      victim_name: victim?.player_name ?? `Enemy${i}`,
      victim_position: vp,
      damage_causer: causer,
      damage_category: "Damage_Gun",
      distance_m: Math.round(dist) / 100,
      is_suicide: false,
    };
    events.push({ ...common, kind: "knock", elapsed_seconds: at.t - 6, damage_reason: "TorsoShot", is_headshot: false });
    if (i < myKills) events.push({ ...common, kind: "kill", elapsed_seconds: at.t, damage_reason: r() > 0.7 ? "HeadShot" : "TorsoShot", is_headshot: r() > 0.7 });
  }
  const last = myRoute[myRoute.length - 1]!;
  if (me && me.placement !== 1) {
    const killer = others[others.length - 1];
    events.push({
      kind: "kill",
      elapsed_seconds: last.t + 12,
      attacker_account_id: killer?.account_id ?? "k",
      attacker_name: killer?.player_name ?? "Enemy",
      attacker_position: { x: last.x + 9_000, y: last.y - 4_000 },
      victim_account_id: me.account_id,
      victim_name: me.player_name,
      victim_position: { x: last.x, y: last.y },
      damage_causer: "WeapBerylM762_C",
      damage_reason: "TorsoShot",
      damage_category: "Damage_Gun",
      distance_m: 98.5,
      is_headshot: false,
      is_suicide: false,
    });
  }
  // background fights elsewhere on the map
  for (let i = 0; i < 40; i++) {
    const a = others[i % Math.max(1, others.length)];
    const b = others[(i + 7) % Math.max(1, others.length)];
    const x = 40_000 + r() * 730_000;
    const y = 40_000 + r() * 730_000;
    events.push({
      kind: "kill",
      elapsed_seconds: 120 + i * 35,
      attacker_account_id: a?.account_id ?? `a${i}`,
      attacker_name: a?.player_name ?? `A${i}`,
      attacker_position: { x: x + 3_000, y },
      victim_account_id: b?.account_id ?? `b${i}`,
      victim_name: b?.player_name ?? `B${i}`,
      victim_position: { x, y },
      damage_causer: CAUSERS[i % CAUSERS.length]!,
      damage_reason: "TorsoShot",
      damage_category: "Damage_Gun",
      distance_m: 30,
      is_headshot: false,
      is_suicide: false,
    });
  }
  events.sort((a, b) => (a.elapsed_seconds ?? 0) - (b.elapsed_seconds ?? 0));
  const tracks: MatchCombat["tracks"] = [
    { account_id: me?.account_id ?? "", landing: { x: start.x, y: start.y }, route: myRoute },
    ...team
      .filter((t) => t !== me?.account_id)
      .map((t, i) => ({ account_id: t, landing: { x: start.x + 4_000 * (i + 1), y: start.y }, route: walk(rng(t), { x: start.x + 4_000 * (i + 1), y: start.y }, 18) })),
  ];
  return {
    platform: match.platform,
    match_id: match.match_id,
    state: "ready",
    map_name: match.map_name ?? "Baltic_Main",
    account_id: me?.account_id ?? null,
    team_account_ids: team,
    events,
    tracks,
    damage_dealt: me?.damage_dealt ?? 312,
    damage_taken: 188,
  };
}

export function syntheticPlayerCombat(matches: RecentMatches | null | undefined, accountId: string, playerName: string): PlayerCombat {
  const r = rng(playerName);
  const maps = ["Baltic_Main", "Desert_Main", "Tiger_Main", "Neon_Main"];
  const list = (matches?.matches ?? []).slice(0, 20);
  const points = list.map((m, i) => {
    const cx = 150_000 + r() * 500_000;
    const cy = 150_000 + r() * 500_000;
    const kills = Array.from({ length: Math.floor(r() * 4) }, () => ({ x: cx + (r() - 0.5) * 120_000, y: cy + (r() - 0.5) * 120_000 }));
    return {
      match_id: m.match_id,
      map_name: m.map_name ?? maps[i % maps.length]!,
      placement: m.placement ?? null,
      landing: { x: cx, y: cy },
      kills,
      deaths: m.placement === 1 ? [] : [{ x: cx + (r() - 0.5) * 160_000, y: cy + (r() - 0.5) * 160_000 }],
    };
  });
  const kills = points.reduce((s, p) => s + p.kills.length, 0);
  return {
    platform: "steam",
    player_name: playerName,
    account_id: accountId,
    state: "ready",
    sample_size: matches?.matches?.length ?? 0,
    analyzed_match_count: points.length,
    kills,
    knocks: Math.round(kills * 1.2),
    deaths: points.filter((p) => p.deaths.length).length,
    headshot_kills: Math.round(kills * 0.22),
    headshot_kill_rate: kills ? 0.22 : null,
    average_kill_distance_m: 46.3,
    longest_kill_m: 312.4,
    average_first_kill_seconds: 402,
    average_death_seconds: 1190,
    distance_bands: [
      { label: "0–10m", min_m: 0, max_m: 10, kills: Math.round(kills * 0.18) },
      { label: "10–50m", min_m: 10, max_m: 50, kills: Math.round(kills * 0.42) },
      { label: "50–100m", min_m: 50, max_m: 100, kills: Math.round(kills * 0.22) },
      { label: "100–200m", min_m: 100, max_m: 200, kills: Math.round(kills * 0.13) },
      { label: "200m+", min_m: 200, max_m: null, kills: Math.round(kills * 0.05) },
    ],
    death_causes: [
      { category: "gun", damage_causer: "WeapBerylM762_C", count: 5 },
      { category: "gun", damage_causer: "WeapHK416_C", count: 4 },
      { category: "explosion", damage_causer: "ProjGrenade_C", count: 2 },
      { category: "bluezone", damage_causer: "BlueZoneBomb", count: 1 },
    ],
    victims: [
      { account_id: "v1", player_name: "Rival_One", count: 3 },
      { account_id: "v2", player_name: "Rival_Two", count: 2 },
    ],
    killers: [{ account_id: "k1", player_name: "Nemesis_77", count: 2 }],
    weapons: [
      { damage_causer: "WeapBerylM762_C", kills: 9, knocks: 11, headshot_kills: 2, average_kill_distance_m: 28.4, longest_kill_m: 96.1 },
      { damage_causer: "WeapMini14_C", kills: 6, knocks: 7, headshot_kills: 3, average_kill_distance_m: 88.9, longest_kill_m: 312.4 },
      { damage_causer: "WeapACE32_C", kills: 5, knocks: 6, headshot_kills: 1, average_kill_distance_m: 35.2, longest_kill_m: 121.0 },
    ],
    matches: points,
  };
}

/** LAB ONLY — synthetic mastery shaped like the PUBG API response, from the fixture's weapons. */
export function syntheticMastery(
  weapons: { weapon_item_id: string; kills: number; damage: number }[],
  accountId: string,
  playerName: string,
): PlayerMastery {
  const r = rng(`${playerName}-mastery`);
  return {
    platform: "steam",
    account_id: accountId,
    player_name: playerName,
    season_id: null,
    survival: {
      level: 214,
      tier: 3,
      xp: 51_230,
      total_matches_played: 2_318,
      stats: {
        damageDealt: { total: 412_000, average: 177.7, career_best: 2_114, last_match: 88 },
        position: { average: 21.4, career_best: 1, last_match: 25 },
        timeSurvived: { total: 2_900_000, average: 1_251, career_best: 2_010, last_match: 1_300 },
        top10: { total: 842 },
        teammatesRevived: { total: 611, average: 0.26, career_best: 5, last_match: 0 },
        healed: { total: 390_000, average: 168.3, career_best: 1_020, last_match: 120 },
        distanceTotal: { total: 9_600_000, average: 4_140, career_best: 14_000, last_match: 3_900 },
        hotDropLandings: { total: 377 },
        throwablesThrown: { total: 5_022, average: 2.2, career_best: 19, last_match: 1 },
      },
    },
    weapons: weapons
      .filter((w) => w.weapon_item_id.startsWith("Item_Weapon_"))
      .map((w) => {
        const level = Math.max(1, Math.min(100, Math.round(20 + r() * 80)));
        return {
          weapon_item_id: w.weapon_item_id,
          level,
          tier: Math.min(10, Math.ceil(level / 10)),
          xp: level * 1_300,
          kills: Math.round(level * 9 + r() * 40),
          defeats: Math.round(level * 13 + r() * 60),
          groggies: Math.round(level * 5),
          damage: Math.round(level * 1_800),
          headshots: Math.round(level * 2.1),
          longest_defeat_m: Math.round(80 + r() * 300),
          most_kills_in_game: Math.round(3 + r() * 9),
          most_damage_in_game: Math.round(500 + r() * 1_300),
        };
      })
      .sort((a, b) => b.level - a.level),
  };
}

/** LAB ONLY — synthetic 2D replay: 64 players walking toward a shrinking zone, fights from the combat mock. */
export function syntheticReplay(match: MatchDetail, accountId: string | null): MatchReplay {
  const r = rng(`${match.match_id}-replay`);
  const combat = syntheticMatchCombat(match, accountId);
  const me = combat.tracks?.[0];
  const centre = { x: 300_000 + r() * 200_000, y: 300_000 + r() * 200_000 };
  const all = match.participants ?? [];
  const mine = all.find((p) => p.account_id === me?.account_id);
  const participants = [...(mine ? [mine] : []), ...all.filter((p) => p !== mine)].slice(0, 64);
  const worst = Math.max(1, ...participants.map((p) => p.placement ?? 1));
  const duration = match.duration_seconds ?? 1_800;
  const players: MatchReplay["players"] = participants.map((p, i) => {
    const isMe = p.account_id === me?.account_id;
    const start = isMe && me?.landing ? me.landing : { x: 60_000 + r() * 690_000, y: 60_000 + r() * 690_000 };
    // worse placement → earlier death, spread over the match
    const place = p.placement ?? worst;
    const death = place === 1 ? null : Math.round(150 + (duration - 250) * (1 - (place - 1) / worst) + r() * 40);
    const end = Math.min(duration, death ?? duration);
    const route = [];
    for (let t = 100; t <= end; t += 20) {
      const f = Math.min(1, (t - 100) / Math.max(1, duration - 100));
      route.push({
        t,
        x: start.x + (centre.x - start.x) * f + Math.sin(t / 90 + i) * 6_000,
        y: start.y + (centre.y - start.y) * f + Math.cos(t / 110 + i) * 6_000,
      });
    }
    return {
      account_id: p.account_id,
      player_name: p.player_name,
      team_id: p.team_id ?? (p.placement ?? i),
      placement: p.placement ?? null,
      landing: { x: start.x, y: start.y },
      route: isMe && me?.route?.length ? me.route : route,
      death_seconds: death,
    };
  });
  const zones: MatchReplay["zones"] = [];
  for (let k = 0, radius = 400_000; k < 8; k++, radius *= 0.55) {
    zones.push({ t: 120 + k * 200, blue: centre, blue_radius: radius * 1.35, white: centre, white_radius: radius });
  }
  return {
    platform: match.platform,
    match_id: match.match_id,
    state: "ready",
    map_name: combat.map_name,
    duration_seconds: duration,
    account_id: me?.account_id ?? null,
    players,
    events: combat.events,
    zones,
  };
}
