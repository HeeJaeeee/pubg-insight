"use client";
import { useTranslations } from "@/i18n/useTranslations";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  attachmentAnalyticsQueryOptions,
  playerQueryOptions,
  recentMatchesQueryOptions,
  weaponAnalyticsQueryOptions,
} from "@/api/product";
import { useAuthSession } from "@/api/authQuery";
import {
  comparisonsQueryOptions,
  createSavedComparison,
  deleteSavedComparison,
  filterSavedComparisonsForPlayer,
  renameSavedComparison,
} from "@/api/comparison";
import { accountQueryKeys } from "@/api/queryKeys";
import {
  applySavedComparisonToSelection,
  buildAttachmentDenseRows,
  buildWeaponDenseRows,
  resolveSavedComparisonOperands,
  toggleAttachmentComparison,
  toggleWeaponComparison,
  type ComparisonSelection,
} from "@/api/statistics";
import { AppShell } from "@/ui/navigation";
import { PlayerSearchForm } from "@/ui/product";
import { DenseStatisticsView } from "@/ui/statistics";
import { SavedComparisonActions } from "@/ui/statistics/SavedComparisonActions";
import styles from "@/app/[locale]/players/[platform]/[playerName]/statistics/statistics-page.module.css";

function DenseStatisticsLoading({ playerName }: { playerName: string }) {
    const t = useTranslations();
  return (
    <section className={styles.loading} aria-labelledby="dense-loading-title">
      <header className={styles.loadingHeader}>
        <div>
          <h1 id="dense-loading-title" className={styles.loadingTitle}>{t('상세 통계')}</h1>
          <p className={styles.loadingNote}>{playerName}의 상세 통계를 준비하고 있습니다.</p>
        </div>
        <p role="status" className={styles.loadingNote}>{t('경기와 무기 정보를 불러오는 중')}</p>
      </header>
      <div className={styles.skeletonGrid} aria-hidden="true">
        <div className={styles.skeletonBlock} />
        <div className={styles.skeletonBlock} />
        <div className={[styles.skeletonBlock, styles.skeletonBlockWide].join(" ")} />
      </div>
    </section>
  );
}

export default function PlayerStatisticsPage() {
    const t = useTranslations();
  const params = useParams<{ platform: string; playerName: string }>();
  const platform = params?.platform ?? "steam";
  const playerName = decodeURIComponent(params?.playerName ?? "");
  const queryClient = useQueryClient();
  const sessionQuery = useAuthSession();
  const isAuthenticated = Boolean(sessionQuery.data?.session);

  const [selectedWeaponId, setSelectedWeaponId] = useState<string | null>(null);
  const [comparisonSelection, setComparisonSelection] = useState<ComparisonSelection>(null);
  const [comparisonMessage, setComparisonMessage] = useState<string | null>(null);

  const playerQuery = useQuery(playerQueryOptions(platform, playerName));
  const matchesQuery = useQuery(recentMatchesQueryOptions(platform, playerName));
  const weaponsQuery = useQuery(weaponAnalyticsQueryOptions(platform, playerName));

  const activeWeaponId =
    selectedWeaponId ?? weaponsQuery.data?.weapons?.[0]?.weapon_item_id ?? null;

  const attachmentsQuery = useQuery({
    ...attachmentAnalyticsQueryOptions(platform, playerName, activeWeaponId ?? ""),
    enabled: Boolean(activeWeaponId),
  });
  const comparisonsQuery = useQuery(
    comparisonsQueryOptions({ enabled: isAuthenticated })
  );

  const accountId = playerQuery.data?.account_id ?? "";
  const savedComparisonsForPlayer = filterSavedComparisonsForPlayer(
    comparisonsQuery.data?.items ?? [],
    platform,
    accountId,
  );
  const primaryHref =
    "/players/" + encodeURIComponent(platform) + "/" + encodeURIComponent(playerName);

  const createComparisonMutation = useMutation({
    mutationFn: async (title: string) => {
      if (!comparisonSelection || comparisonSelection.itemIds.length < 2 || !accountId) {
        throw new Error("저장할 수 있는 비교 구성이 없습니다.");
      }
      return createSavedComparison({
        title,
        comparison_kind: comparisonSelection.kind,
        platform,
        account_id: accountId,
        parent_weapon_item_id:
          comparisonSelection.kind === "attachment"
            ? comparisonSelection.parentWeaponItemId
            : null,
        item_ids: [...comparisonSelection.itemIds],
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: accountQueryKeys.comparisons() });
    },
  });

  const renameComparisonMutation = useMutation({
    mutationFn: ({ comparisonId, title }: { comparisonId: string; title: string }) =>
      renameSavedComparison(comparisonId, title),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: accountQueryKeys.comparisons() });
    },
  });

  const deleteComparisonMutation = useMutation({
    mutationFn: (comparisonId: string) => deleteSavedComparison(comparisonId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: accountQueryKeys.comparisons() });
    },
  });

  const persistenceError =
    comparisonsQuery.error ??
    createComparisonMutation.error ??
    renameComparisonMutation.error ??
    deleteComparisonMutation.error;
  const persistenceErrorMessage =
    persistenceError instanceof Error ? persistenceError.message : null;
  const persistencePending =
    createComparisonMutation.isPending ||
    renameComparisonMutation.isPending ||
    deleteComparisonMutation.isPending;

  const weaponRows = weaponsQuery.data ? buildWeaponDenseRows(weaponsQuery.data) : [];
  const attachmentRows = attachmentsQuery.data
    ? buildAttachmentDenseRows(attachmentsQuery.data)
    : [];

  const comparisonFailureMessage = (
    reason: "incompatible" | "max_operands" | "metric_version_mismatch"
  ) => {
    if (reason === "max_operands") return "비교는 최대 4개까지 선택할 수 있습니다.";
    if (reason === "metric_version_mismatch") {
      return "분석 정의 버전이 다른 항목은 비교할 수 없습니다.";
    }
    return "같은 플레이어의 같은 분석 종류만 비교할 수 있습니다.";
  };

  const toggleComparison = (operandId: string) => {
    const preferAttachment = comparisonSelection?.kind === "attachment";
    const attachmentRow = attachmentRows.find(
      (row) => row.attachmentItemId === operandId
    );
    const weaponRow = weaponRows.find((row) => row.weaponItemId === operandId);

    const result =
      (preferAttachment && attachmentRow) || (!weaponRow && attachmentRow)
        ? toggleAttachmentComparison(
            comparisonSelection,
            {
              platform,
              playerName,
              parentWeaponItemId: activeWeaponId ?? attachmentRow!.weaponItemId,
            },
            operandId,
            attachmentRows
          )
        : toggleWeaponComparison(
            comparisonSelection,
            { platform, playerName },
            operandId,
            weaponRows
          );

    if (result.ok) {
      setComparisonSelection(result.selection);
      setComparisonMessage(null);
      return;
    }
    setComparisonMessage(comparisonFailureMessage(result.reason));
  };

  const selectWeapon = (weaponId: string) => {
    setSelectedWeaponId(weaponId);
    if (
      comparisonSelection?.kind === "attachment" &&
      comparisonSelection.parentWeaponItemId !== weaponId
    ) {
      setComparisonSelection(null);
      setComparisonMessage(null);
    }
  };

  const applySavedComparison = (comparisonId: string) => {
    const recipe = (comparisonsQuery.data?.items ?? []).find(
      (item) => item.comparison_id === comparisonId
    );
    if (!recipe) {
      setComparisonMessage("저장된 비교를 찾을 수 없습니다.");
      return;
    }
    const restored = applySavedComparisonToSelection(
      {
        comparison_kind: recipe.comparison_kind,
        platform: recipe.platform,
        player_name: recipe.player_name,
        account_id: recipe.account_id,
        parent_weapon_item_id: recipe.parent_weapon_item_id,
        item_ids: recipe.item_ids,
      },
      { platform, playerName, accountId }
    );
    if (!restored.ok) {
      setComparisonMessage("저장된 비교를 현재 화면에 적용할 수 없습니다.");
      return;
    }
    const liveIds =
      restored.selection.kind === "attachment"
        ? attachmentRows.map((row) => row.attachmentItemId)
        : weaponRows.map((row) => row.weaponItemId);
    const { available, missing } = resolveSavedComparisonOperands(
      restored.selection.itemIds,
      liveIds
    );
    if (available.length < 2) {
      setComparisonMessage(
        "저장된 비교 항목이 현재 분석 데이터에 없어 적용할 수 없습니다."
      );
      return;
    }
    if (restored.selection.kind === "attachment") {
      setSelectedWeaponId(restored.selection.parentWeaponItemId);
    }
    setComparisonSelection({ ...restored.selection, itemIds: available });
    setComparisonMessage(
      missing.length > 0
        ? `일부 항목(${missing.length}개)이 현재 데이터에 없어 나머지 항목만 적용했습니다.`
        : "저장된 비교를 적용했습니다."
    );
  };

  const denseReady = Boolean(
    playerQuery.data && matchesQuery.data && weaponsQuery.data
  );
  const primaryError = playerQuery.error || matchesQuery.error || weaponsQuery.error;

  return (
    <AppShell
      playerHref={primaryHref}
      playerName={playerQuery.data?.player_name ?? playerName}
      activeSection="statistics"
      search={
        <PlayerSearchForm
          defaultPlatform={platform}
          defaultPlayerName={playerName}
          isLoading={playerQuery.isLoading}
        />
      }
      utility={
        <Link className={styles.utilityLink} href={isAuthenticated ? "/account" : "/login"}>
          {isAuthenticated ? t('내 계정') : t('로그인')}
        </Link>
      }
    >
      <main id="main-content" tabIndex={-1} className={styles.main}>
        <Link href={primaryHref} className={styles.backLink}>
          {t('기본 분석으로 돌아가기')}</Link>
        {primaryError ? (
          <section className={styles.error}>
            <p role="alert">{t('상세 통계 데이터를 불러오지 못했습니다.')}</p>
            <Link href={primaryHref}>{t('기본 분석으로 돌아가기')}</Link>
          </section>
        ) : denseReady && playerQuery.data && matchesQuery.data && weaponsQuery.data ? (
          <>
            <DenseStatisticsView
              player={playerQuery.data}
              matches={matchesQuery.data.matches ?? []}
              weapons={weaponsQuery.data}
              attachments={attachmentsQuery.data}
              selectedWeaponId={activeWeaponId}
              onSelectWeapon={selectWeapon}
              comparisonSelection={comparisonSelection}
              onToggleComparison={toggleComparison}
              onClearComparison={() => {
                setComparisonSelection(null);
                setComparisonMessage(null);
              }}
              comparisonMessage={comparisonMessage}
            />

            <SavedComparisonActions
              isAuthenticated={isAuthenticated}
              selection={comparisonSelection}
              accountId={accountId}
              savedComparisons={savedComparisonsForPlayer}
              savedComparisonCount={comparisonsQuery.data?.items?.length ?? 0}
              error={persistenceErrorMessage}
              isPending={persistencePending}
              onSave={(title) => createComparisonMutation.mutate(title)}
              onRename={(comparisonId, title) =>
                renameComparisonMutation.mutate({ comparisonId, title })
              }
              onDelete={(comparisonId) => deleteComparisonMutation.mutate(comparisonId)}
              onApply={applySavedComparison}
            />
          </>
        ) : (
          <DenseStatisticsLoading playerName={playerName} />
        )}
      </main>
    </AppShell>
  );
}
