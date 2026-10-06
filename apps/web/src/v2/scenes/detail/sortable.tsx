"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { useTranslations } from "@/i18n/useTranslations";

import styles from "@/v2/scenes/detail/detail.module.css";

export type SortDir = "asc" | "desc";
export interface SortState {
  key: string;
  dir: SortDir;
}

export interface SortColumn<Row> {
  key: string;
  label: ReactNode;
  /** Sort value; null/undefined always sorts last in both directions. */
  value: (row: Row) => number | string | null | undefined;
  /** First-click direction: numbers default to "desc", names and placements to "asc". */
  firstDir?: SortDir;
  /** Row header column (weapon/part name). */
  rowHeader?: boolean;
}

const STORE = "v2:detail-sort:";

function read(storageKey: string): SortState | null {
  try {
    const raw = sessionStorage.getItem(STORE + storageKey);
    const parsed = raw ? (JSON.parse(raw) as SortState) : null;
    return parsed && typeof parsed.key === "string" && (parsed.dir === "asc" || parsed.dir === "desc") ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Column sort state for one table. Lives in the mounted DetailView, so it survives weapon
 * selection (URL `?weapon=` changes); mirrored to sessionStorage so it also survives a round trip
 * through a match page. Each table uses its own key, so weapon and part sorts are independent.
 */
export function useSort(storageKey: string, initial: SortState | null = null) {
  const [sort, setSort] = useState<SortState | null>(initial);
  useEffect(() => {
    const stored = read(storageKey);
    if (stored) setSort(stored);
  }, [storageKey]);

  const toggle = useCallback(
    (column: { key: string; firstDir?: SortDir }) => {
      setSort((prev) => {
        const next: SortState =
          prev?.key === column.key
            ? { key: column.key, dir: prev.dir === "desc" ? "asc" : "desc" }
            : { key: column.key, dir: column.firstDir ?? "desc" };
        try {
          sessionStorage.setItem(STORE + storageKey, JSON.stringify(next));
        } catch {
          /* storage unavailable: state still works for this page */
        }
        return next;
      });
    },
    [storageKey],
  );
  return { sort, toggle };
}

export function sortRows<Row>(rows: readonly Row[], columns: readonly SortColumn<Row>[], sort: SortState | null): Row[] {
  const column = sort ? columns.find((c) => c.key === sort.key) : undefined;
  if (!column || !sort) return [...rows];
  const sign = sort.dir === "asc" ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, v: column.value(row) }))
    .sort((a, b) => {
      const an = a.v == null || (typeof a.v === "number" && Number.isNaN(a.v));
      const bn = b.v == null || (typeof b.v === "number" && Number.isNaN(b.v));
      if (an || bn) return an === bn ? a.index - b.index : an ? 1 : -1;
      const cmp = typeof a.v === "number" && typeof b.v === "number" ? a.v - b.v : String(a.v).localeCompare(String(b.v), "ko");
      return cmp === 0 ? a.index - b.index : cmp * sign;
    })
    .map((x) => x.row);
}

/** Header row: every column is a button that sorts; `aria-sort` reports the active column. */
export function SortHeader<Row>({
  columns,
  sort,
  onSort,
}: {
  columns: readonly SortColumn<Row>[];
  sort: SortState | null;
  onSort: (column: SortColumn<Row>) => void;
}) {
  const t = useTranslations();
  return (
    <thead>
      <tr>
        {columns.map((c) => {
          const active = sort?.key === c.key;
          return (
            <th key={c.key} scope="col" aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : "none"}>
              <button type="button" className={styles.sortButton} data-active={active || undefined} onClick={() => onSort(c)}>
                {typeof c.label === "string" ? t(c.label) : c.label}
                <span className={styles.sortMark} aria-hidden="true">
                  {active ? (sort!.dir === "asc" ? "▲" : "▼") : "↕"}
                </span>
              </button>
            </th>
          );
        })}
      </tr>
    </thead>
  );
}

export function useSorted<Row>(rows: readonly Row[], columns: readonly SortColumn<Row>[], sort: SortState | null) {
  return useMemo(() => sortRows(rows, columns, sort), [rows, columns, sort]);
}
