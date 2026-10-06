"use client";
import { useTranslations } from "@/i18n/useTranslations";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  AttachmentAnalyticsCollection,
  PlayerSummary,
  RecentMatch,
  WeaponAnalyticsCollection,
} from "@/api/product";
import {
  AttachmentRail,
  MetricProvenanceStrip,
  PlayerIdentityHeader,
  StateNotice,
  WeaponVisualStage,
  weaponById,
  weaponIdentityById,
  richWeaponAssetById,
  attachmentById,
} from "@/ui/index";
import { ImageContinuityTransition } from "@/motion";
import { RecentMatchRail } from "@/ui/product/RecentMatchRail";
import { RecentPerformanceOverview } from "@/ui/product/RecentPerformanceOverview";
import styles from "@/ui/product/player-vertical-slice.module.css";

export interface PlayerVerticalSliceProps {
  player?: PlayerSummary;
  matches?: readonly RecentMatch[];
  matchesLoading?: boolean;
  showMatchRegion?: boolean;
  weapons?: WeaponAnalyticsCollection;
  attachments?: AttachmentAnalyticsCollection;
  attachmentsLoading?: boolean;
  attachmentsError?: boolean;
  error?: {
    code: string;
    message: string;
    details?: {
      retry_after?: number;
      [key: string]: unknown;
    };
  } | null;
  platform?: string;
  playerName?: string;
  statisticsHref?: string;
  analysisReturnHref?: string;
  selectedWeaponId?: string;
  selectedAttachmentId?: string;
  onSelectWeapon?: (weaponId: string) => void;
  onSelectAttachment?: (attachmentId: string) => void;
  matchHref?: (matchId: string) => string;
  onRefresh?: () => void;
  actions?: React.ReactNode;
  overview?: React.ReactNode;
}

export function PlayerVerticalSlice({
  player,
  matches = [],
  matchesLoading = false,
  showMatchRegion = false,
  weapons,
  attachments,
  attachmentsLoading = false,
  attachmentsError = false,
  error,
  platform,
  playerName,
  statisticsHref,
  analysisReturnHref,
  selectedWeaponId,
  selectedAttachmentId,
  onSelectWeapon,
  onSelectAttachment,
  matchHref,
  onRefresh,
  actions,
  overview,
}: PlayerVerticalSliceProps) {
    const t = useTranslations();
  const router = useRouter();

  if (error && !player) {
    const isNotFound = error.code === "PLAYER_NOT_FOUND";
    const isRateLimited = error.code === "RATE_LIMITED";
    const retryAfter = error.details?.retry_after;

    return (
      <section
        role="alert"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-4)",
          padding: "var(--space-6)",
          background: "var(--color-surface)",
          border: "1px solid var(--color-divider)",
          borderRadius: "var(--radius-md)",
          maxWidth: "600px",
          margin: "var(--space-8) auto",
          textAlign: "center",
        }}
      >
        <h2 style={{ fontSize: "1.25rem", margin: 0, color: "var(--color-text)" }}>
          {isNotFound
            ? t('플레이어를 찾을 수 없습니다')
            : isRateLimited
            ? "요청 한도 초과"
            : "오류가 발생했습니다"}
        </h2>
        <p style={{ color: "var(--color-text-muted)", margin: 0, fontSize: "0.875rem" }}>
          {error.message}
        </p>
        {isRateLimited && retryAfter != null ? (
          <p style={{ color: "var(--color-text-muted)", margin: 0, fontSize: "0.8125rem" }}>
            {retryAfter}초 후 다시 시도해 주세요.
          </p>
        ) : null}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: "var(--space-3)",
            marginTop: "var(--space-2)",
          }}
        >
          {isNotFound ? (
            <button
              type="button"
              onClick={() => router.push("/")}
              style={{
                padding: "var(--space-2) var(--space-4)",
                background: "var(--color-accent)",
                color: "var(--color-accent-contrast)",
                border: "none",
                borderRadius: "var(--radius-sm)",
                cursor: "pointer",
                fontSize: "0.875rem",
                fontWeight: 600,
              }}
            >
              다시 검색
            </button>
          ) : onRefresh ? (
            <button
              type="button"
              onClick={onRefresh}
              style={{
                padding: "var(--space-2) var(--space-4)",
                background: "var(--color-accent)",
                color: "var(--color-accent-contrast)",
                border: "none",
                borderRadius: "var(--radius-sm)",
                cursor: "pointer",
                fontSize: "0.875rem",
                fontWeight: 600,
              }}
            >
              다시 시도
            </button>
          ) : null}
        </div>
      </section>
    );
  }

  if (!player) {
    return (
      <section
        aria-label={t('플레이어 분석 준비 중')}
        aria-busy="true"
        className={styles.playerLoading}
      >
        <header className={styles.loadingHeader}>
          <div className={styles.loadingHeaderSkeleton}>
            <div className={styles.skeletonBlock} style={{ width: "min(16rem, 60%)", minHeight: "2.5rem" }} />
            <div className={styles.skeletonBlock} style={{ width: "min(24rem, 80%)", minHeight: "1.25rem" }} />
          </div>
          <p role="status" className={styles.loadingNote}>
            플레이어 전적과 무기 분석을 준비하고 있습니다.
          </p>
        </header>
        <div className={styles.skeletonGrid} aria-hidden="true">
          <div className={styles.skeletonBlock} style={{ minHeight: "9rem" }} />
          <div className={styles.skeletonBlock} style={{ minHeight: "9rem" }} />
          <div className={[styles.skeletonBlock, styles.skeletonBlockWide].join(" ")} style={{ minHeight: "20rem" }} />
        </div>
      </section>
    );
  }

  const activeWeaponId =
    selectedWeaponId ?? weapons?.weapons?.[0]?.weapon_item_id ?? "";
  const selectedWeapon = weapons?.weapons?.find(
    (w) => w.weapon_item_id === activeWeaponId
  );
  const registry = activeWeaponId ? weaponById(activeWeaponId) : undefined;
  const identity = activeWeaponId ? weaponIdentityById(activeWeaponId) : undefined;
  const weaponDisplayName = identity?.displayName ?? "알 수 없는 무기";
  const weaponClass = registry?.weaponClass ?? (identity ? "기타" : "정보 없음");
  const activeAttachmentId =
    selectedAttachmentId ?? attachments?.attachments?.[0]?.attachment_item_id;
  const selectedAttachment = attachments?.attachments?.find(
    (a) => a.attachment_item_id === activeAttachmentId
  );
  const selectedAttachmentReg = selectedAttachment
    ? attachmentById(selectedAttachment.attachment_item_id)
    : undefined;

  const attachmentOptions = (attachments?.attachments ?? []).map((a) => {
    const reg = attachmentById(a.attachment_item_id);
    return {
      id: a.attachment_item_id,
      label: reg?.displayName ?? "알 수 없는 파츠",
      slot: reg?.slot,
      selected: a.attachment_item_id === activeAttachmentId,
    };
  });

  const prov = weapons?.provenance ?? {
    sample_size: player.discovered_match_count,
    valid_match_count: player.ready_match_count,
    partial_match_count: player.partial_match_count,
    window_start: null,
    window_end: null,
    updated_at: player.updated_at,
    parser_version: "1.0.0",
    metric_definition_version: "1.0.0",
  };

  return (
    <div
      data-p18-role="object-flow"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-6)",
        maxWidth: "1280px",
        margin: "0 auto",
        width: "100%",
        minWidth: 0,
        boxSizing: "border-box",
      }}
    >
      {error ? (
        <div
          role="alert"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "var(--space-3)",
            padding: "var(--space-3) var(--space-4)",
            background: "var(--color-surface)",
            border: "1px solid var(--color-danger)",
            borderRadius: "var(--radius-md)",
            color: "var(--color-text)",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
            <div style={{ fontWeight: 600, fontSize: "0.875rem" }}>
              {error.message}
            </div>
          </div>
          {onRefresh ? (
            <button
              type="button"
              onClick={onRefresh}
              style={{
                padding: "var(--space-2) var(--space-4)",
                background: "var(--color-surface)",
                border: "1px solid var(--color-divider)",
                borderRadius: "var(--radius-sm)",
                color: "var(--color-text)",
                cursor: "pointer",
                fontSize: "0.8125rem",
                fontWeight: 600,
                whiteSpace: "nowrap",
              }}
            >
              다시 시도
            </button>
          ) : null}
        </div>
      ) : null}

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: "var(--space-4)",
          width: "100%",
          minWidth: 0,
          boxSizing: "border-box",
        }}
      >
        <PlayerIdentityHeader
          playerName={player.player_name}
          platform={player.platform}
          contextLabel={`최근 ${player.discovered_match_count}경기 기준`}
        />
        {actions ? <div style={{ alignSelf: "center", minWidth: 0 }}>{actions}</div> : null}
      </div>

      {player.state === "pending" && (
        <StateNotice
          state="loading"
          detail={t('최근 경기 분석을 준비하고 있습니다.')}
        />
      )}
      {player.state === "stale" && (
        <StateNotice
          state="stale"
          detail={t('최신 기록을 확인하지 못해 마지막 분석 결과를 표시합니다.')}
        />
      )}
      {player.state === "partial" && (
        <StateNotice
          state="partial"
          detail={`일부 경기 기록을 제외하고 분석했습니다. ${player.ready_match_count}/${player.discovered_match_count}경기 반영`}
        />
      )}

      {overview ? <div>{overview}</div> : null}

      {(weapons?.weapons?.length ?? 0) > 0 || statisticsHref ? (
        <nav
          aria-label={t('플레이어 분석 바로가기')}
          data-p24-role="player-next-actions"
          className={styles.nextActions}
        >
          {(weapons?.weapons?.length ?? 0) > 0 ? (
            <a href="#weapons" className={styles.nextAction}>
              무기 인사이트 보기
            </a>
          ) : null}
          {statisticsHref ? (
            <Link href={statisticsHref} className={styles.nextAction}>
              상세 통계 보기
            </Link>
          ) : null}
        </nav>
      ) : null}

      {showMatchRegion || matches.length > 0 ? (
        <section
          id="matches"
          aria-label={t('최근 경기')}
          data-p18-role="match-context"
          className={styles.matchRegion}
        >
          {matches.length > 0 ? (
            <>
              <RecentPerformanceOverview matches={matches} />
              <RecentMatchRail
                matches={matches}
                matchHref={matchHref}
              />
            </>
          ) : matchesLoading ? (
            <p role="status" style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "0.8125rem" }}>
              최근 경기 데이터를 불러오는 중입니다.
            </p>
          ) : (
            <p style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "0.8125rem" }}>
              {t('최근 경기 기록이 없습니다.')}</p>
          )}
        </section>
      ) : null}

      {weapons?.weapons && weapons.weapons.length > 0 ? (
        <section
          id="weapons"
          aria-label={t('무기 인사이트')}
          data-p18-role="weapon-stage-flow"
          className={styles.weaponSection}
        >
          {analysisReturnHref ? (
            <div className={styles.analysisContext}>
              <span className={styles.analysisContextLabel}>
                이 경기에서 확인된 무기 분석
              </span>
              <Link href={analysisReturnHref} className={styles.analysisReturnLink}>
                경기로 돌아가기
              </Link>
            </div>
          ) : null}

          <div
            role="toolbar"
            aria-label={t('무기 선택')}
            data-p18-role="weapon-selector"
            className={styles.weaponSelector}
          >
            {weapons.weapons.map((w) => {
              const isSelected = w.weapon_item_id === activeWeaponId;
              const itemIdentity = weaponIdentityById(w.weapon_item_id);
              const name = itemIdentity?.displayName ?? "알 수 없는 무기";
              const selectorAsset = richWeaponAssetById(w.weapon_item_id) ?? itemIdentity?.assetPath;
              return (
                <button
                  key={w.weapon_item_id}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${name} 선택`}
                  data-p18-role="weapon-selector-option"
                  data-selected={isSelected ? "true" : "false"}
                  className={styles.weaponSelectorOption}
                  onClick={() => onSelectWeapon?.(w.weapon_item_id)}
                >
                  {selectorAsset ? (
                    <img
                      data-motion-continuity-source={`weapon:${w.weapon_item_id}`}
                      src={selectorAsset}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      decoding="async"
                      className={styles.weaponSelectorImage}
                    />
                  ) : null}
                  <span className={styles.weaponSelectorName}>{name}</span>
                </button>
              );
            })}
          </div>

          {selectedWeapon ? (
            <WeaponVisualStage
              weaponId={selectedWeapon.weapon_item_id}
              weaponName={weaponDisplayName}
              weaponClass={weaponClass}
              matchCountLabel={
                selectedWeapon.valid_match_count != null && selectedWeapon.usage_match_count != null
                  ? `${selectedWeapon.usage_match_count} / ${selectedWeapon.valid_match_count}`
                  : undefined
              }
              usageRateLabel={
                selectedWeapon.usage_rate != null
                  ? `${(selectedWeapon.usage_rate * 100).toFixed(1)}%`
                  : "-"
              }
              killsLabel={`${selectedWeapon.kills}`}
              damageLabel={
                selectedWeapon.damage % 1 !== 0
                  ? selectedWeapon.damage.toLocaleString(undefined, {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    })
                  : selectedWeapon.damage.toLocaleString()
              }
              placementLabel={
                selectedWeapon.average_placement_when_used != null
                  ? `평균 ${selectedWeapon.average_placement_when_used.toFixed(1)}위`
                  : undefined
              }
              top10RateLabel={
                selectedWeapon.top10_rate_when_used != null
                  ? selectedWeapon.top10_rate_when_used === 1
                    ? "100%"
                    : `${(selectedWeapon.top10_rate_when_used * 100).toFixed(1)}%`
                  : undefined
              }
              preferRichVisual
              visual={
                !identity ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      height: "100%",
                      color: "var(--color-text-muted)",
                      fontSize: "0.875rem",
                      fontFamily: "var(--font-mono)",
                    }}
                  >
                    이미지 정보 없음
                  </div>
                ) : !identity.assetPath && !richWeaponAssetById(selectedWeapon.weapon_item_id) ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      height: "100%",
                      color: "var(--color-text-muted)",
                      fontSize: "0.875rem",
                    }}
                  >
                    {identity.displayName} 이미지 준비 중
                  </div>
                ) : undefined
              }
            >
              {attachmentsLoading && !attachments ? (
                <StateNotice
                  state="loading"
                  detail={t('파츠 분석을 불러오는 중입니다.')}
                />
              ) : null}
              {!attachmentsLoading && attachments?.state === "pending" ? (
                <StateNotice
                  state="loading"
                  detail={t('파츠 분석을 준비하고 있습니다.')}
                />
              ) : null}
              {attachments?.state === "partial" ? (
                <StateNotice
                  state="partial"
                  detail={t('일부 경기의 파츠 기록만 반영했습니다.')}
                />
              ) : null}
              {attachments?.state === "stale" ? (
                <StateNotice
                  state="stale"
                  detail={t('마지막으로 확인된 파츠 분석 결과를 표시합니다.')}
                />
              ) : null}
              {attachmentsError && !attachments ? (
                <StateNotice
                  state="error"
                  detail={t('파츠 분석을 불러오지 못했습니다. 무기 분석은 계속 확인할 수 있습니다.')}
                />
              ) : null}
              {!attachmentsLoading && !attachmentsError && attachments?.state !== "pending" ? (
                attachmentOptions.length > 0 ? (
                <div className={styles.attachmentStack}>
                  <AttachmentRail
                    label={`${weaponDisplayName} 장착 파츠`}
                    options={attachmentOptions}
                    onSelect={onSelectAttachment}
                  />
                  {selectedAttachment ? (
                    <div
                      data-testid="selected-attachment-analytics"
                      data-object="selected-attachment"
                      data-p18-role="attachment-evidence"
                      className={[
                        styles.attachmentEvidence,
                        selectedAttachmentReg?.assetPath
                          ? ""
                          : styles.attachmentEvidenceNoImage,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {selectedAttachmentReg?.assetPath ? (
                        <ImageContinuityTransition
                          transitionKey={selectedAttachment.attachment_item_id}
                          sourceKey={`attachment:${selectedAttachment.attachment_item_id}`}
                          target="attachment-evidence-image"
                          className={styles.attachmentEvidenceVisual}
                        >
                          <img
                            data-p18-role="selected-attachment-image"
                            className={styles.selectedAttachmentImage}
                            src={selectedAttachmentReg.assetPath}
                            alt={`${selectedAttachmentReg.displayName} 공식 파츠 렌더`}
                            loading="lazy"
                            decoding="async"
                          />
                        </ImageContinuityTransition>
                      ) : null}
                      <div className={styles.attachmentEvidenceHeader}>
                        <div className={styles.attachmentIdentity}>
                          <span className={`t-label ${styles.attachmentIdentityLabel}`}>
                            선택 파츠 분석
                          </span>
                          <strong>
                            {selectedAttachmentReg
                              ? selectedAttachmentReg.displayName
                              : "알 수 없는 파츠"}
                          </strong>
                        </div>
                        {selectedAttachmentReg?.slot ? (
                          <span className={`t-micro ${styles.attachmentSlot}`}>
                            슬롯: {selectedAttachmentReg.slot}
                          </span>
                        ) : null}
                      </div>

                      <dl
                        className={styles.attachmentMetrics}
                        aria-label={t('선택 파츠 세부 지표')}
                      >
                        <div>
                          <dt className="t-label">{t('장착 경기')}</dt>
                          <dd className="t-numeric" style={{ margin: "var(--space-1) 0 0", fontSize: "1.125rem", fontWeight: 700 }}>
                            {selectedAttachment.attachment_usage_match_count} / {selectedAttachment.weapon_usage_match_count}
                          </dd>
                        </div>
                        <div>
                          <dt className="t-label">{t('장착률')}</dt>
                          <dd className="t-numeric" style={{ margin: "var(--space-1) 0 0", fontSize: "1.125rem", fontWeight: 700 }}>
                            {selectedAttachment.attachment_usage_rate != null
                              ? `${(selectedAttachment.attachment_usage_rate * 100).toFixed(1)}%`
                              : "-"}
                          </dd>
                        </div>
                        <div>
                          <dt className="t-label">{t('배치')}</dt>
                          <dd className="t-numeric" style={{ margin: "var(--space-1) 0 0", fontSize: "1.125rem", fontWeight: 700 }}>
                            {selectedAttachment.average_placement_when_used != null
                              ? `평균 ${selectedAttachment.average_placement_when_used.toFixed(1)}위`
                              : "-"}
                          </dd>
                        </div>
                        <div>
                          <dt className="t-label">Top 10</dt>
                          <dd className="t-numeric" style={{ margin: "var(--space-1) 0 0", fontSize: "1.125rem", fontWeight: 700 }}>
                            {selectedAttachment.top10_rate_when_used != null
                              ? selectedAttachment.top10_rate_when_used === 1
                                ? "100%"
                                : `${(selectedAttachment.top10_rate_when_used * 100).toFixed(1)}%`
                              : "-"}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div
                  style={{
                    padding: "var(--space-3)",
                    color: "var(--color-text-muted)",
                    fontSize: "0.875rem",
                  }}
                >
                  {attachments?.state === "partial" || attachments?.state === "stale"
                    ? "현재 확인 가능한 파츠 기록이 없습니다."
                    : "장착된 파츠 기록이 없습니다."}
                </div>
                )
              ) : null}
              <MetricProvenanceStrip
                sampleSize={prov.sample_size}
                validMatchCount={prov.valid_match_count}
                partialMatchCount={prov.partial_match_count}
                windowLabel={t('최근 32경기')}
                updatedLabel={prov.updated_at.slice(0, 16).replace("T", " ")}
                parserVersion={prov.parser_version}
                metricDefinitionVersion={prov.metric_definition_version}
              />
            </WeaponVisualStage>
          ) : null}
        </section>
      ) : player.state === "pending" ? (
        <div
          style={{
            padding: "var(--space-6)",
            background: "var(--color-surface)",
            border: "1px solid var(--color-divider)",
            borderRadius: "var(--radius-md)",
            textAlign: "center",
            color: "var(--color-text-muted)",
            fontSize: "0.875rem",
          }}
        >
          무기 전적 데이터를 수집/분석하고 있습니다...
        </div>
      ) : (
        <div
          style={{
            padding: "var(--space-6)",
            background: "var(--color-surface)",
            border: "1px solid var(--color-divider)",
            borderRadius: "var(--radius-md)",
            textAlign: "center",
            color: "var(--color-text-muted)",
            fontSize: "0.875rem",
          }}
        >
          기록된 무기 데이터가 없습니다.
        </div>
      )}
    </div>
  );
}

PlayerVerticalSlice.displayName = "PlayerVerticalSlice";
