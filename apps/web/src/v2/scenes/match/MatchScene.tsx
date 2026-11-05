"use client";
import { TourLayer } from "@/v2/tour/TourLayer";
import { useTranslations } from "@/i18n/useTranslations";
import { Link } from "@/i18n/navigation";
import { playerPath } from "@/v2/data/paths";
import { useMemo, useRef, useState, type ReactNode } from "react";

import type { MatchCombat as MatchCombatData, MatchDetail, MatchReplay } from "@/api/product";
import { MatchCombat } from "@/v2/scenes/combat/MatchCombat";
import { ReplayView } from "@/v2/scenes/combat/ReplayView";
import { useSceneEntrance } from "@/motion/v2";
import { isExcludedWeaponId, resolveGameMode, resolveMap, resolveWeapon } from "@/v2/assets/registry";
import { UnknownGlyph } from "@/v2/assets/UnknownGlyph";
import { Button, Label, Stage, StatusChip } from "@/v2/foundation/primitives";
import { fmt, formatDuration, placementBand } from "@/v2/model/player";
import styles from "@/v2/scenes/match/match.module.css";
import { useLocale } from "next-intl";

export interface MatchSceneProps {
  match: MatchDetail;
  /** account id of the searched player */
  accountId: string | null;
  playerName: string;
  backHref: string;
  weaponHref: (weaponId: string) => string;
  /** Spatial combat data: undefined = loading, null = unavailable. */
  combat?: MatchCombatData | null;
  /** 2D replay data (fetched on request): undefined = loading, null = unavailable. */
  replay?: MatchReplay | null;
  onRequestReplay?: () => void;
  /** Share actions for this match (whole-match link). */
  actions?: ReactNode;
}

const STATE_LABEL: Record<MatchDetail["state"], { tone: "live" | "zone" | "warn"; label: string }> = {
  ready: { tone: "live", label: "분석 완료" },
  partial: { tone: "zone", label: "일부 교전 기록만 분석됨" },
  pending: { tone: "zone", label: "경기 분석 중" },
  stale: { tone: "warn", label: "갱신 대기 중" },
};

const fmtDuration = formatDuration;

export function MatchScene({ match, accountId, playerName, backHref, weaponHref, combat, replay, onRequestReplay, actions }: MatchSceneProps) {
    const locale = useLocale();
    const t = useTranslations();
  const scope = useRef<HTMLElement>(null);
  const [replayOpen, setReplayOpen] = useState(false);
  useSceneEntrance(scope);

  const participants = match.participants ?? [];
  const me =
    participants.find((p) => p.account_id === accountId) ??
    participants.find((p) => p.player_name.toLowerCase() === playerName.toLowerCase()) ??
    null;
  // Official roster team (Task 8); falls back to same placement for matches not yet backfilled.
  const team =
    me?.team_id != null
      ? participants.filter((p) => p.team_id === me.team_id)
      : me?.placement != null
        ? participants.filter((p) => p.placement === me.placement)
        : [];
  // Official match-document totals when present; telemetry weapon sums otherwise.
  const totals = (p: (typeof participants)[number]) => ({
    kills: p.kills ?? (p.weapons ?? []).reduce((s, w) => s + w.kills, 0),
    damage: p.damage_dealt ?? (p.weapons ?? []).reduce((s, w) => s + w.damage, 0),
  });
  const myWeapons = useMemo(
    () =>
      [...(me?.weapons ?? [])]
        .filter((w) => !isExcludedWeaponId(w.weapon_item_id) && (w.kills > 0 || w.damage > 0))
        .sort((a, b) => b.damage - a.damage),
    [me],
  );
  const map = match.map_name ? resolveMap(match.map_name) : null;
  const mode = match.game_mode ? resolveGameMode(match.game_mode) : null;
  const leaderboard = useMemo(
    () =>
      participants
        .map((p) => ({ p, ...totals(p) }))
        .sort((a, b) => b.kills - a.kills || b.damage - a.damage)
        .slice(0, 10),
    [participants],
  );
  const mine = me ? totals(me) : null;
  const band = placementBand(me?.placement);
  const state = STATE_LABEL[match.state];

  return (
    <section ref={scope} className={styles.scene} aria-labelledby="v2-match-title">
      <TourLayer page="match" player={playerName.toLowerCase()} />
      <Stage dark className={styles.hero} floor={false} vignette={false} spotlight={false}>
        {map?.art ? <img className={styles.mapArt} src={map.art.src} alt="" aria-hidden="true" /> : null}
        <div className={styles.heroInner}>
          <Link href={backHref} className={styles.back} data-v2-enter data-v2-tour="match-back">
            ← {playerName}
          </Link>
          <div className={styles.placeWrap} data-v2-enter>
            <span className={styles.place} data-band={band}>
              {me?.placement == null ? "—" : `#${me.placement}`}
            </span>
            {band === "win" ? <span className={styles.dinner}>WINNER WINNER CHICKEN DINNER</span> : null}
          </div>
          <h1 id="v2-match-title" className={styles.title} data-v2-enter>
            {match.ended_at
              ? new Date(match.ended_at).toLocaleString(locale, { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })
              : t('경기')}
          </h1>
          <div className={styles.meta} data-v2-enter>
            <StatusChip tone={state.tone}>{t(state.label)}</StatusChip>
            {map?.known ? <span>{t(map.nameKo)}</span> : null}
            {mode ? <span>{t(mode.labelKo)}</span> : null}
            {match.duration_seconds != null ? <span>{fmtDuration(match.duration_seconds, locale)}</span> : null}
            <span>{t("참가자 {v0}명", { v0: participants.length })}</span>
          </div>
          {mine ? (
            <dl className={styles.stats} data-v2-enter>
              <div>
                <dt>{t('킬')}</dt>
                <dd className={styles.signal}>{mine.kills}</dd>
              </div>
              <div>
                <dt>{t('딜량')}</dt>
                <dd>{fmt.int(mine.damage)}</dd>
              </div>
              <div>
                <dt>{t('사용 무기')}</dt>
                <dd>{myWeapons.length}</dd>
              </div>
            </dl>
          ) : (
            <p className={styles.note}>{t("이 경기에서")}{" "}{playerName}{t("의 기록을 찾지 못했습니다.")}</p>
          )}
          {actions ? (
            <div className={styles.share} data-v2-enter>
              {actions}
            </div>
          ) : null}
        </div>
      </Stage>

      <div className={styles.grid}>
        <section className={styles.panel} data-wide="" aria-labelledby="v2-match-combat" data-v2-enter data-v2-tour="combat">
          <Label id="v2-match-combat">
            {t("교전 지도")}</Label>
          <MatchCombat combat={combat} accountId={me?.account_id ?? accountId} />
        </section>

        <section className={styles.panel} data-wide="" aria-labelledby="v2-match-replay" data-v2-enter data-v2-tour="replay">
          <Label id="v2-match-replay">
            {t("2D 리플레이")}</Label>
          {replayOpen ? (
            <ReplayView replay={replay} />
          ) : (
            <div className={styles.replayGate}>
              <Button
                variant="primary"
                onClick={() => {
                  setReplayOpen(true);
                  onRequestReplay?.();
                }}
              >
                {t("리플레이 보기")}</Button>
            </div>
          )}
        </section>

        <section className={styles.panel} aria-labelledby="v2-match-weapons" data-v2-enter>
          <Label id="v2-match-weapons">
            {t("이 경기에서 쓴 총")}</Label>
          {myWeapons.length === 0 ? (
            <p className={styles.note}>{t('교전 기록이 없습니다.')}</p>
          ) : (
            <ul className={styles.weapons}>
              {myWeapons.map((w) => {

                const identity = resolveWeapon(w.weapon_item_id);
                const img = identity.render ?? identity.icon ?? identity.hud;
                return (
                  <li key={w.weapon_item_id}>
                    <Link href={weaponHref(w.weapon_item_id)} className={styles.weapon}>
                      <span className={styles.weaponImg}>
                        {img ? <img src={img.src} alt="" data-v2-flip-source={identity.id} /> : <UnknownGlyph kind="weapon" size={56} />}
                      </span>
                      <span className={styles.weaponName}>{t(identity.name)}</span>
                      <span className={styles.weaponStat}>
                        <span className="v2-facts">
                          <span>{t('킬')}{' '}<b>{w.kills}</b></span>
                          <span>{t('딜량')}{' '}<b>{fmt.int(w.damage)}</b></span>
                        </span>
                      </span>
                      <span className={styles.weaponGo} aria-hidden="true">
                        →
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={styles.panel} aria-labelledby="v2-match-team" data-v2-enter>
          <Label id="v2-match-team">
            {me?.team_id != null ? t("우리 팀") : t("같은 순위 팀")}
          </Label>
          <ul className={styles.team}>
            {team.map((p) => (
              <li key={p.account_id} data-me={p.account_id === me?.account_id}>
                <span>
                  <Link href={playerPath(match.platform, p.player_name)} className={styles.link}>
                    {p.player_name}
                  </Link>
                </span>
                <span className="v2-num">
                  <span className="v2-facts">
                    <span>{t("{v0}킬", { v0: totals(p).kills })}</span>
                    <span>{t('딜량')}{' '}{fmt.int(totals(p).damage)}</span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.panel} data-wide="" aria-labelledby="v2-match-board" data-v2-enter>
          <Label id="v2-match-board">
            {t("킬 순위 TOP 10")}</Label>
          <table className={styles.board}>
            <thead>
              <tr>
                <th scope="col">{t('플레이어')}</th>
                <th scope="col">{t('순위')}</th>
                <th scope="col">{t('킬')}</th>
                <th scope="col">{t('딜량')}</th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.map(({ p, kills, damage }) => (
                <tr key={p.account_id} data-me={p.account_id === me?.account_id}>
                  <th scope="row">
                    <Link href={playerPath(match.platform, p.player_name)} className={styles.link}>
                      {p.player_name}
                    </Link>
                  </th>
                  <td>{p.placement == null ? "—" : `#${p.placement}`}</td>
                  <td>{kills}</td>
                  <td>{fmt.int(damage)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </section>
  );
}
