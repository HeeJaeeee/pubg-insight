"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";

import { useAuthSession } from "@/api/authQuery";
import {
  comparisonsQueryOptions,
  createSavedComparison,
  deleteSavedComparison,
  filterSavedComparisonsForPlayer,
  type SavedComparison,
} from "@/api/comparison";
import type { AttachmentAnalyticsCollection, WeaponAnalyticsCollection } from "@/api/product";
import { accountQueryKeys } from "@/api/queryKeys";
import {
  applySavedComparisonToSelection,
  buildAttachmentDenseRows,
  buildWeaponDenseRows,
  resolveSavedComparisonOperands,
  toggleAttachmentComparison,
  toggleWeaponComparison,
  type AttachmentDenseRow,
  type ComparisonSelection,
  type ComparisonToggleResult,
  type WeaponDenseRow,
} from "@/api/statistics";
import { useTranslations } from "@/i18n/useTranslations";
import { resolveAttachment, resolveWeapon } from "@/v2/assets/registry";
import { fmt, type LoadoutWeapon } from "@/v2/model/player";
import styles from "@/v2/scenes/detail/detail.module.css";

const pctText = (v: number | null | undefined) => (v == null ? "—" : `${fmt.pct(v)}%`);

type Notice = "max_operands" | "metric_version_mismatch" | "restore_missing" | "restore_failed" | null;

export interface ComparisonState {
  selection: ComparisonSelection;
  weaponIds: ReadonlySet<string>;
  attachmentIds: ReadonlySet<string>;
  toggleWeapon: (rawId: string) => void;
  toggleAttachment: (rawId: string) => void;
}

/**
 * Weapon / attachment comparison (2..4 operands of one kind, attachments under one parent weapon).
 * Selection rules live in `@/api/statistics`; this hook only adapts them to the v2 tables.
 */
export function useComparison(args: {
  platform: string;
  playerName: string;
  accountId: string | null;
  weapons: WeaponAnalyticsCollection | null | undefined;
  attachmentsFor: (weaponId: string) => AttachmentAnalyticsCollection | null | undefined;
  loadoutWeapons: readonly LoadoutWeapon[];
  selectedWeapon: LoadoutWeapon | null;
  onSelectWeapon: (weaponId: string) => void;
}) {
  const { platform, playerName, accountId, weapons, attachmentsFor, loadoutWeapons, selectedWeapon, onSelectWeapon } = args;
  const [selection, setSelection] = useState<ComparisonSelection>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const weaponRows = useMemo(() => (weapons ? buildWeaponDenseRows(weapons) : []), [weapons]);
  const parentRaw = selection?.kind === "attachment" ? selection.parentWeaponItemId : (selectedWeapon?.analytics.weapon_item_id ?? null);
  const parentWeapon = loadoutWeapons.find((w) => w.analytics.weapon_item_id === parentRaw) ?? null;
  const attachmentCollection = parentWeapon ? attachmentsFor(parentWeapon.identity.id) : null;
  const attachmentRows = useMemo(() => (attachmentCollection ? buildAttachmentDenseRows(attachmentCollection) : []), [attachmentCollection]);

  const finish = useCallback((result: ComparisonToggleResult, restart: () => ComparisonSelection) => {
    if (result.ok) {
      setSelection(result.selection);
      setNotice(null);
    } else if (result.reason === "incompatible") {
      // another kind / another parent weapon: start a new comparison instead of mixing operands
      setSelection(restart());
      setNotice(null);
    } else {
      setNotice(result.reason);
    }
  }, []);

  const toggleWeapon = useCallback(
    (rawId: string) => {
      const ctx = { platform, playerName };
      finish(toggleWeaponComparison(selection, ctx, rawId, weaponRows), () => ({ kind: "weapon", ...ctx, itemIds: [rawId] }));
    },
    [finish, platform, playerName, selection, weaponRows],
  );

  const toggleAttachment = useCallback(
    (rawId: string) => {
      const parent = selectedWeapon?.analytics.weapon_item_id;
      if (!parent) return;
      const ctx = { platform, playerName, parentWeaponItemId: parent };
      finish(toggleAttachmentComparison(selection, ctx, rawId, attachmentRows), () => ({ kind: "attachment", ...ctx, itemIds: [rawId] }));
    },
    [attachmentRows, finish, platform, playerName, selectedWeapon, selection],
  );

  const clear = useCallback(() => {
    setSelection(null);
    setNotice(null);
  }, []);

  /** Re-open a saved recipe: never fabricates operands that are no longer in the analysis. */
  const apply = useCallback(
    (recipe: SavedComparison) => {
      const restored = applySavedComparisonToSelection(recipe, { platform, playerName, accountId: accountId ?? "" });
      if (!restored.ok) {
        setNotice("restore_failed");
        return;
      }
      const sel = restored.selection;
      if (sel.kind === "weapon") {
        const { available, missing } = resolveSavedComparisonOperands(
          sel.itemIds,
          weaponRows.map((r) => r.weaponItemId),
        );
        if (available.length < 2) {
          setNotice("restore_failed");
          return;
        }
        setSelection({ ...sel, itemIds: available });
        setNotice(missing.length > 0 ? "restore_missing" : null);
        return;
      }
      const parent = loadoutWeapons.find((w) => w.analytics.weapon_item_id === sel.parentWeaponItemId);
      if (!parent) {
        setNotice("restore_failed");
        return;
      }
      setSelection(sel);
      setNotice(null);
      onSelectWeapon(parent.identity.id); // loads that weapon's parts; the matrix reports parts that are gone
    },
    [accountId, loadoutWeapons, onSelectWeapon, platform, playerName, weaponRows],
  );

  const state: ComparisonState = {
    selection,
    weaponIds: new Set(selection?.kind === "weapon" ? selection.itemIds : []),
    attachmentIds: new Set(selection?.kind === "attachment" && selection.parentWeaponItemId === selectedWeapon?.analytics.weapon_item_id ? selection.itemIds : []),
    toggleWeapon,
    toggleAttachment,
  };
  return { state, notice, clear, apply, weaponRows, attachmentRows };
}

function nameOfWeapon(rawId: string) {
  return resolveWeapon(rawId).name;
}
function nameOfAttachment(rawId: string) {
  return resolveAttachment(rawId).name;
}

export function ComparePanel({
  comparison,
  platform,
  accountId,
  validMatchCount,
}: {
  comparison: ReturnType<typeof useComparison>;
  platform: string;
  accountId: string | null;
  validMatchCount: number | undefined;
}) {
  const t = useTranslations();
  const { state, notice, clear, apply, weaponRows, attachmentRows } = comparison;
  const { selection } = state;
  const session = useAuthSession();
  const signedIn = Boolean(session.data?.session);
  const queryClient = useQueryClient();
  const saved = useQuery({ ...comparisonsQueryOptions({ enabled: signedIn }) });
  const mine = useMemo(() => filterSavedComparisonsForPlayer(saved.data?.items ?? [], platform, accountId ?? ""), [saved.data, platform, accountId]);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: accountQueryKeys.comparisons() });
  const [title, setTitle] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: createSavedComparison,
    onSuccess: () => {
      setTitle("");
      setSaveError(null);
      void invalidate();
    },
    onError: (e: Error) => setSaveError(e.message),
  });
  const remove = useMutation({ mutationFn: deleteSavedComparison, onSuccess: () => void invalidate() });

  const count = selection?.itemIds.length ?? 0;
  const canSave = signedIn && Boolean(accountId) && selection !== null && count >= 2;
  const noticeText =
    notice === "max_operands"
      ? t("비교는 최대 4개까지 고를 수 있습니다.")
      : notice === "metric_version_mismatch"
        ? t("분석 기준 버전이 달라 함께 비교할 수 없습니다.")
        : notice === "restore_missing"
          ? t("저장한 항목 중 일부가 현재 분석에 없어 남은 항목만 불러왔습니다.")
          : notice === "restore_failed"
            ? t("저장한 비교를 현재 분석에서 불러올 수 없습니다.")
            : null;

  const weaponOperands =
    selection?.kind === "weapon" ? selection.itemIds.map((id) => weaponRows.find((r) => r.weaponItemId === id)).filter((r): r is WeaponDenseRow => Boolean(r)) : [];
  const attachmentOperands =
    selection?.kind === "attachment"
      ? selection.itemIds.map((id) => attachmentRows.find((r) => r.attachmentItemId === id)).filter((r): r is AttachmentDenseRow => Boolean(r))
      : [];
  const operandCount = selection?.kind === "weapon" ? weaponOperands.length : attachmentOperands.length;
  const attachmentsLoading = selection?.kind === "attachment" && attachmentRows.length === 0;

  return (
    <section className={styles.block} aria-labelledby="v2-detail-compare">
      <div className={styles.blockHead}>
        <h2 id="v2-detail-compare" className={styles.title}>
          {t("비교")}
        </h2>
        {selection ? (
          <button type="button" className={styles.rowLink} onClick={clear}>
            {t("비교 지우기")}
          </button>
        ) : null}
      </div>
      <p className={styles.empty}>{t("무기 또는 파츠 표에서 같은 종류를 2~4개 고르면 한 표에서 비교할 수 있습니다.")}</p>
      {noticeText ? (
        <p className={styles.empty} role="status">
          {noticeText}
        </p>
      ) : null}

      {selection && count < 2 ? (
        <p className={styles.empty} role="status">
          {t("같은 종류를 한 개 더 고르면 비교표가 표시됩니다.")}
        </p>
      ) : null}

      {selection && count >= 2 ? (
        attachmentsLoading ? (
          <p className={styles.empty} aria-busy="true">
            {t("파츠 기록을 불러오는 중…")}
          </p>
        ) : operandCount !== count ? (
          <p className={styles.empty} role="status">
            {t("비교할 항목 일부가 현재 분석 데이터에서 사라졌습니다. 비교를 다시 선택하세요.")}
          </p>
        ) : (
          <div className={styles.scroll} tabIndex={0} role="region" aria-label={selection.kind === "weapon" ? t("무기 비교") : t("파츠 비교")}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">{t("지표")}</th>
                  {(selection.kind === "weapon" ? weaponOperands.map((r) => nameOfWeapon(r.weaponItemId)) : attachmentOperands.map((r) => nameOfAttachment(r.attachmentItemId))).map((n, i) => (
                    <th scope="col" key={i}>
                      {t(n)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {selection.kind === "weapon" ? (
                  <>
                    <tr>
                      <th scope="row">{t("사용 경기 / 유효 경기")}</th>
                      {weaponOperands.map((r) => (
                        <td key={r.weaponItemId}>
                          {r.usageMatchCount} / {r.validMatchCount}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">{t("사용률")}</th>
                      {weaponOperands.map((r) => (
                        <td key={r.weaponItemId}>{pctText(r.usageRate)}</td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">{t("킬")}</th>
                      {weaponOperands.map((r) => (
                        <td key={r.weaponItemId}>{fmt.int(r.kills)}</td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">{t("딜량")}</th>
                      {weaponOperands.map((r) => (
                        <td key={r.weaponItemId}>{fmt.int(r.damage)}</td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">{t("사용 시 평균 순위")}</th>
                      {weaponOperands.map((r) => (
                        <td key={r.weaponItemId}>{fmt.place(r.averagePlacementWhenUsed)}</td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">{t("사용 시 TOP 10")}</th>
                      {weaponOperands.map((r) => (
                        <td key={r.weaponItemId}>{pctText(r.top10RateWhenUsed)}</td>
                      ))}
                    </tr>
                  </>
                ) : (
                  <>
                    <tr>
                      <th scope="row">{t("장착 경기 / 무기 사용 경기")}</th>
                      {attachmentOperands.map((r) => (
                        <td key={r.attachmentItemId}>
                          {r.attachmentUsageMatchCount} / {r.weaponUsageMatchCount}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">{t("장착률")}</th>
                      {attachmentOperands.map((r) => (
                        <td key={r.attachmentItemId}>{pctText(r.attachmentUsageRate)}</td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">{t("장착 시 평균 순위")}</th>
                      {attachmentOperands.map((r) => (
                        <td key={r.attachmentItemId}>{fmt.place(r.averagePlacementWhenUsed)}</td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">{t("장착 시 TOP 10")}</th>
                      {attachmentOperands.map((r) => (
                        <td key={r.attachmentItemId}>{pctText(r.top10RateWhenUsed)}</td>
                      ))}
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        )
      ) : null}
      {selection && count >= 2 && validMatchCount != null ? <p className={styles.empty}>{t("최근 {v0}경기 기준", { v0: validMatchCount })}</p> : null}

      <h3 className={styles.blockTitle}>{t("저장한 비교")}</h3>
      {!signedIn ? (
        <p className={styles.empty}>{t("비교 구성을 계정에 저장하려면 로그인하세요.")}</p>
      ) : (
        <>
          <form
            style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!canSave || !title.trim() || !selection || !accountId) return;
              create.mutate({
                title: title.trim(),
                comparison_kind: selection.kind,
                platform,
                account_id: accountId,
                parent_weapon_item_id: selection.kind === "attachment" ? selection.parentWeaponItemId : null,
                item_ids: [...selection.itemIds],
              });
            }}
          >
            <input
              aria-label={t("비교 이름")}
              value={title}
              maxLength={80}
              placeholder={t("비교 이름")}
              onChange={(e) => setTitle(e.target.value)}
              style={{ minHeight: 40, padding: "0 12px", flex: "1 1 200px", font: "inherit", color: "inherit", background: "transparent", border: "1px solid currentColor" }}
            />
            <button type="submit" className={styles.rowLink} disabled={!canSave || !title.trim() || create.isPending}>
              {t("비교 저장")}
            </button>
          </form>
          {!canSave ? <p className={styles.empty}>{t("같은 종류의 비교 대상 2개 이상을 선택하면 저장할 수 있습니다.")}</p> : null}
          {saveError ? (
            <p className={styles.empty} role="alert">
              {saveError}
            </p>
          ) : null}
          {mine.length === 0 ? (
            <p className={styles.empty}>{t("저장된 비교가 없습니다.")}</p>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
              {mine.map((item) => (
                <li key={item.comparison_id} style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                  <strong style={{ flex: "1 1 160px" }}>{item.title}</strong>
                  <span>
                    {item.comparison_kind === "weapon" ? t("무기 비교") : t("파츠 비교")} {t("{v0}개", { v0: item.item_ids.length })}
                  </span>
                  <button type="button" className={styles.rowLink} aria-label={t("{v0} 불러오기", { v0: item.title })} onClick={() => apply(item)}>
                    {t("불러오기")}
                  </button>
                  <button
                    type="button"
                    className={styles.rowLink}
                    aria-label={t("{v0} 삭제", { v0: item.title })}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(item.comparison_id)}
                  >
                    {t("삭제")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
