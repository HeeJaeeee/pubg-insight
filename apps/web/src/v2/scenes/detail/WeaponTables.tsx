"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useLayoutEffect, useRef } from "react";

import { UnknownGlyph } from "@/v2/assets/UnknownGlyph";
import { ATTACHMENT_SLOT_ORDER } from "@/v2/assets/registry";
import { fmt, type AttachmentChoice, type AttachmentSlotGroup, type LoadoutWeapon } from "@/v2/model/player";
import { AttachmentIcon } from "@/v2/scenes/player/LoadoutBench";
import styles from "@/v2/scenes/detail/detail.module.css";
import { SortHeader, useSort, useSorted, type SortColumn } from "@/v2/scenes/detail/sortable";

const pctText = (v: number | null | undefined) => (v == null ? "—" : `${fmt.pct(v)}%`);

const VISIBLE_ROWS = 5;

/**
 * Caps a table's scroll box at the header + first `rows` rows (measured, so it follows real row
 * heights at every viewport); longer lists scroll inside the box with a sticky header.
 */
export function useRowLimit(visibleRows = VISIBLE_ROWS) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const measure = () => {
      const head = box.querySelector("thead")?.getBoundingClientRect().height ?? 0;
      const rows = [...box.querySelectorAll("tbody tr")];
      if (rows.length <= visibleRows) {
        box.style.maxHeight = "";
        return;
      }
      const body = rows.slice(0, visibleRows).reduce((s, r) => s + r.getBoundingClientRect().height, 0);
      box.style.maxHeight = `${Math.ceil(head + body + 1)}px`;
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    const table = box.querySelector("table");
    if (table) observer.observe(table);
    return () => observer.disconnect();
  });
  return ref;
}

/** Row-level comparison picker (checkbox next to the name); `selected` holds raw item ids. */
export interface CompareToggle {
  selected: ReadonlySet<string>;
  onToggle: (rawId: string) => void;
}

/** Optional per-weapon combat columns (kill distance, headshot rate…) supplied by the caller. */
export interface WeaponExtraColumn {
  key: string;
  label: string;
  value: (weaponId: string) => number | null | undefined;
  format: (v: number | null | undefined) => string;
  firstDir?: "asc" | "desc";
}

export function WeaponTable({
  weapons,
  selectedId,
  onSelect,
  extra = [],
  compare,
}: {
  weapons: readonly LoadoutWeapon[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  extra?: readonly WeaponExtraColumn[];
  compare?: CompareToggle;
}) {
    const t = useTranslations();
  const { sort, toggle } = useSort("weapons");
  const columns: SortColumn<LoadoutWeapon>[] = [
    { key: "name", label: t("무기"), value: (w) => w.identity.name, firstDir: "asc", rowHeader: true },
    { key: "class", label: t("분류"), value: (w) => w.identity.classLabel, firstDir: "asc" },
    { key: "use", label: t("사용 경기"), value: (w) => w.usageMatches },
    { key: "attacks", label: t("공격 횟수"), value: (w) => w.attackCount },
    { key: "hits", label: t("명중 횟수"), value: (w) => w.hitCount },
    { key: "kills", label: t("킬"), value: (w) => w.kills },
    { key: "damage", label: t("딜량"), value: (w) => w.damage },
    { key: "dpu", label: t("경기당 딜량"), value: (w) => w.damagePerUse },
    ...extra.map<SortColumn<LoadoutWeapon>>((c) => ({ key: c.key, label: c.label, value: (w) => c.value(w.identity.id), firstDir: c.firstDir })),
    { key: "place", label: t("사용 시 평균 순위"), value: (w) => w.averagePlacement, firstDir: "asc" },
    { key: "top10", label: t("사용 시 TOP 10"), value: (w) => w.top10Rate },
  ];
  const rows = useSorted(weapons, columns, sort);
  const box = useRowLimit();

  return (
    <div ref={box} className={styles.scroll} data-limited="" tabIndex={0} role="region" aria-label={t("무기 {v0}개 목록", { v0: rows.length })}>
      <table className={styles.table} data-selectable="">
        <SortHeader columns={columns} sort={sort} onSort={toggle} />
        <tbody>
          {rows.map((w) => {

            const img = w.identity.render ?? w.identity.icon ?? w.identity.hud;
            const isSelected = w.identity.id === selectedId;
            return (
              <tr key={w.identity.id} aria-selected={isSelected}>
                <th scope="row">
                  {compare ? (
                    <input
                      type="checkbox"
                      className={styles.compareCheck}
                      checked={compare.selected.has(w.analytics.weapon_item_id)}
                      onChange={() => compare.onToggle(w.analytics.weapon_item_id)}
                      aria-label={t("{v0} 비교에 추가", { v0: t(w.identity.name) })}
                    />
                  ) : null}
                  <button type="button" className={styles.weaponCell} onClick={() => onSelect(w.identity.id)} aria-pressed={isSelected}>
                    <span className={styles.thumb}>
                      {img ? <img src={img.src} alt="" loading="lazy" /> : <UnknownGlyph kind="weapon" size={28} />}
                    </span>
                    {t(w.identity.name)}
                  </button>
                </th>
                <td>{t(w.identity.classLabel ?? "—") ?? "—"}</td>
                <td>{t("{v0}경기", { v0: w.usageMatches })}</td>
                <td>{fmt.int(w.attackCount)}</td>
                <td>{fmt.int(w.hitCount)}</td>
                <td>{fmt.int(w.kills)}</td>
                <td>{fmt.int(w.damage)}</td>
                <td>{fmt.int(w.damagePerUse)}</td>
                {extra.map((c) => (
                  <td key={c.key}>{c.format(c.value(w.identity.id))}</td>
                ))}
                <td>{fmt.place(w.averagePlacement)}</td>
                <td>{pctText(w.top10Rate)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type PartRow = AttachmentChoice & { slotLabel: string; slotRank: number };

const PART_COLUMNS: SortColumn<PartRow>[] = [
  { key: "slot", label: "슬롯", value: (r) => r.slotRank, firstDir: "asc" },
  { key: "name", label: "파츠", value: (r) => r.identity.name, firstDir: "asc", rowHeader: true },
  { key: "use", label: "장착 경기", value: (r) => r.usageMatches },
  { key: "rate", label: "장착률", value: (r) => r.usageRate },
  { key: "place", label: "장착 시 평균 순위", value: (r) => r.averagePlacement, firstDir: "asc" },
  { key: "top10", label: "장착 시 TOP 10", value: (r) => r.top10Rate },
];

/**
 * Parts table. Unsorted (or sorted by slot) it stays grouped by slot; any other column sorts all
 * parts flat and labels the slot on every row. While a newly selected weapon's parts load, the
 * block keeps its previous height so nothing below jumps and the scroll position holds.
 */
export function PartTable({ slots, loading, empty, compare }: { slots: AttachmentSlotGroup[]; loading: boolean; empty: boolean; compare?: CompareToggle }) {
    const t = useTranslations();
  const { sort, toggle } = useSort("parts");
  const partBox = useRowLimit();
  const box = useRef<HTMLDivElement>(null);
  const lastHeight = useRef(0);
  useLayoutEffect(() => {
    if (!loading && box.current) lastHeight.current = box.current.offsetHeight;
  });

  const flat: PartRow[] = slots.flatMap((g) =>
    g.choices.map((c) => ({ ...c, slotLabel: g.label, slotRank: ATTACHMENT_SLOT_ORDER.indexOf(g.slot) })),
  );
  const grouped = !sort || sort.key === "slot";
  const ordered = useSorted(flat, PART_COLUMNS, grouped && sort ? { key: "slot", dir: sort.dir } : grouped ? null : sort);
  // grouped + slot sort: keep the within-slot "most used first" order, only flip slot order
  const rows = grouped && sort?.dir === "desc" ? [...slots].reverse().flatMap((g) => flat.filter((r) => r.slotLabel === g.label)) : grouped ? flat : ordered;

  return (
    <div
      ref={box}
      style={{ minWidth: 0, ...(loading && lastHeight.current ? { minHeight: lastHeight.current } : null) }}
      aria-busy={loading || undefined}
    >
      {loading && flat.length === 0 ? (
        <p className={styles.empty}>{t('파츠 기록을 불러오는 중…')}</p>
      ) : empty ? (
        <p className={styles.empty}>{t('파츠 장착 기록이 없습니다.')}</p>
      ) : (
        <div ref={partBox} className={styles.scroll} data-limited="" tabIndex={0} role="region" aria-label={t("파츠 {v0}개 목록", { v0: rows.length })}>
          <table className={styles.table}>
            <SortHeader columns={PART_COLUMNS} sort={sort} onSort={toggle} />
            <tbody>
              {rows.map((c, i) => (
                <tr key={c.identity.id}>
                  <td>{!grouped || i === 0 || rows[i - 1]!.slotLabel !== c.slotLabel ? t(c.slotLabel) : ""}</td>
                  <th scope="row">
                    {compare ? (
                      <input
                        type="checkbox"
                        className={styles.compareCheck}
                        checked={compare.selected.has(c.rawId)}
                        onChange={() => compare.onToggle(c.rawId)}
                        aria-label={t("{v0} 비교에 추가", { v0: t(c.identity.name) })}
                      />
                    ) : null}
                    <span className={styles.weaponCell} data-static="">
                      <span className={styles.thumb} data-kind="part">
                        <AttachmentIcon choice={c} size={28} />
                      </span>
                      {t(c.identity.name)}
                    </span>
                  </th>
                  <td>
                    {c.usageMatches} / {c.weaponMatches}
                  </td>
                  <td>{pctText(c.usageRate)}</td>
                  <td>{fmt.place(c.averagePlacement)}</td>
                  <td>{pctText(c.top10Rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
