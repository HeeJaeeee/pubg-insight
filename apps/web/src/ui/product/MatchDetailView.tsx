import { useTranslations } from "@/i18n/useTranslations";
import Link from "next/link";
import type { MatchDetail } from "@/api/product";

import { StateNotice, weaponIdentityById } from "@/ui/index";
import styles from "@/ui/product/match-detail-view.module.css";

export interface MatchDetailError {
  code?: string;
}

export interface MatchDetailViewProps {
  match?: MatchDetail;
  playerName: string;
  isLoading?: boolean;
  error?: MatchDetailError | null;
  weaponAnalysisHref?: (weaponId: string) => string;
}

function matchTime(value: string | null | undefined): string {
  if (!value) return "경기 시간 정보 없음";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "경기 시간 정보 없음";

  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function participantFor(match: MatchDetail, playerName: string) {
  const normalized = playerName.trim().toLocaleLowerCase();
  return (match.participants ?? []).find(
    (participant) =>
      participant.player_name.trim().toLocaleLowerCase() === normalized,
  );
}

function stateNotice(match: MatchDetail) {
    const t = useTranslations();
  switch (match.state) {
    case "pending":
      return (
        <StateNotice
          state="loading"
          detail={t('경기 기록을 확인하고 있습니다.')}
        />
      );
    case "partial":
      return (
        <StateNotice
          state="partial"
          detail={t('확인된 경기 기록만 표시합니다.')}
        />
      );
    case "stale":
      return (
        <StateNotice
          state="stale"
          detail={t('마지막으로 확인된 경기 기록을 표시합니다.')}
        />
      );
    default:
      return null;
  }
}

export function MatchDetailView({
  match,
  playerName,
  isLoading = false,
  error,
  weaponAnalysisHref,
}: MatchDetailViewProps) {
    const t = useTranslations();
  if (isLoading && !match) {
    return (
      <section aria-label={t('경기 상세')} className={styles.root} aria-busy="true">
        <StateNotice
          state="loading"
          detail={t('선택한 경기의 기록을 불러오고 있습니다.')}
        />
        <div className={styles.skeletonGrid} aria-hidden="true">
          <div className={styles.skeletonBlock} style={{ minHeight: "6rem" }} />
          <div className={styles.skeletonBlock} style={{ minHeight: "10rem" }} />
          <div className={[styles.skeletonBlock, styles.skeletonBlockWide].join(" ")} style={{ minHeight: "16rem" }} />
        </div>
      </section>
    );
  }

  if (error && !match) {
    const notFound = error.code === "MATCH_NOT_FOUND";
    return (
      <section aria-label={t('경기 상세')} className={styles.root}>
        <StateNotice
          state="error"
          detail={
            notFound
              ? "경기 기록을 찾을 수 없습니다. 플레이어 화면에서 다른 경기를 선택해 주세요."
              : "경기 기록을 불러올 수 없습니다. 잠시 후 다시 시도해 주세요."
          }
        />
      </section>
    );
  }

  if (!match) {
    return null;
  }

  const participant = participantFor(match, playerName);
  const placement =
    participant?.placement != null ? String(participant.placement) + "위" : "배치 정보 없음";
  const weaponCount = participant?.weapons?.length ?? 0;

  return (
    <section
      aria-label={t('경기 상세')}
      className={styles.root}
      data-p25-role="match-detail"
    >
      <header className={styles.header}>
        <span className={styles.eyebrow}>{t('경기 상세')}</span>
        <h1 className={styles.title}>{playerName}</h1>
        <span className={styles.time}>{matchTime(match.ended_at)}</span>
      </header>

      {stateNotice(match)}

      {participant ? (
        <>
          <section
            aria-label={t('검색한 플레이어 경기 결과')}
            className={styles.playerResult}
          >
            <div>
              <span className={styles.resultLabel}>{t('배치')}</span>
              <strong className={styles.placement}>{placement}</strong>
            </div>
            <div className={styles.weaponCount}>
              확인된 사용 무기 {weaponCount}개
            </div>
          </section>

          {(participant.weapons?.length ?? 0) > 0 ? (
            <section
              aria-label={t('이 경기에서 사용한 무기')}
              className={styles.usedWeapons}
            >
              <div className={styles.usedWeaponsHeader}>
                <span>{t('사용 무기')}</span>
                <span>{participant.weapons?.length ?? 0}개 확인</span>
              </div>
              <div className={styles.usedWeaponList}>
                {(participant.weapons ?? []).map((weapon) => {

                  const identity = weaponIdentityById(weapon.weapon_item_id);
                  const name = identity?.displayName ?? "알 수 없는 무기";
                  const content = (
                    <>
                      <span className={styles.usedWeaponName}>{name}</span>
                      <span className={styles.usedWeaponMetrics}>
                        <span>{weapon.kills}{t('킬')}</span>
                        <span>
                          피해{" "}
                          {Number.isInteger(weapon.damage)
                            ? weapon.damage.toLocaleString()
                            : weapon.damage.toLocaleString(undefined, {
                                maximumFractionDigits: 1,
                              })}
                        </span>
                      </span>
                    </>
                  );

                  return weaponAnalysisHref ? (
                    <Link
                      key={weapon.weapon_item_id}
                      href={weaponAnalysisHref(weapon.weapon_item_id)}
                      className={styles.usedWeaponLink}
                      aria-label={name + " 분석 보기"}
                    >
                      {content}
                    </Link>
                  ) : (
                    <div
                      key={weapon.weapon_item_id}
                      className={styles.usedWeaponStatic}
                    >
                      {content}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <StateNotice
          state="partial"
          detail={t('검색한 플레이어의 참가 기록을 확인하지 못했습니다. 확인된 경기 정보만 표시합니다.')}
        />
      )}
    </section>
  );
}

MatchDetailView.displayName = "MatchDetailView";
