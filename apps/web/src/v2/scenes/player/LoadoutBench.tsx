"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useLayoutEffect, useMemo, useRef, useState } from "react";

import { V2_TIMING, useLightSweep, useObjectSwap, useReveal } from "@/motion/v2";
import type { AttachmentAnalyticsCollection } from "@/api/product";
import { UNKNOWN_WEAPON_LABEL, type AttachmentSlot } from "@/v2/assets/registry";
import { anchorsForRender, type AnchoredSlot, type SlotAnchor, type WeaponAnchors } from "@/v2/assets/slotAnchors";
import { UnknownGlyph } from "@/v2/assets/UnknownGlyph";
import { Stage } from "@/v2/foundation/primitives";
import {
  buildAttachmentSlots,
  fmt,
  type AttachmentChoice,
  type AttachmentSlotGroup,
  type LoadoutWeapon,
} from "@/v2/model/player";
import styles from "@/v2/scenes/player/loadout.module.css";

export type BenchFocus = "metrics" | "slots" | "detail" | null;

export interface LoadoutBenchProps {
  weapon: LoadoutWeapon;
  /** undefined = loading, null = unavailable. */
  attachments: AttachmentAnalyticsCollection | null | undefined;
  selectedAttachmentId: string | null;
  onSelectAttachment: (id: string | null) => void;
  compact?: boolean;
  /** Stage only: no metrics/detail readout (Home demonstration). */
  stageOnly?: boolean;
  /** Demo/tour highlight of one region. */
  focus?: BenchFocus;
}

type PlacedSlot = { group: AttachmentSlotGroup; anchor: SlotAnchor; edge: "top" | "bottom"; chipX: number };

const TOP_SLOTS = new Set<AttachmentSlot>(["muzzle", "upper"]);
const CHIP_LANES: Record<number, number[]> = { 1: [50], 2: [22, 70], 3: [14, 50, 86] };

/** Spreads chips along the top/bottom edge in anchor order so labels never overlap. */
function placeSlots(groups: AttachmentSlotGroup[], anchors: WeaponAnchors | null): PlacedSlot[] {
  if (!anchors) return [];
  const placed = groups
    .filter((g) => g.slot in anchors)
    .map((group) => ({
      group,
      anchor: anchors[group.slot as AnchoredSlot],
      edge: TOP_SLOTS.has(group.slot) ? ("top" as const) : ("bottom" as const),
      chipX: 50,
    }));
  for (const edge of ["top", "bottom"] as const) {
    const row = placed.filter((p) => p.edge === edge).sort((a, b) => a.anchor[0] - b.anchor[0]);
    const lanes = CHIP_LANES[Math.min(row.length, 3)] ?? [];
    row.forEach((p, i) => {
      p.chipX = row.length === 1 ? Math.min(Math.max(p.anchor[0], 16), 84) : (lanes[i] ?? 86);
    });
  }
  return placed;
}

/** Leader-line rows (% of the render box): where each edge's lines end and run across. */
type LeaderRows = { topEnd: number; topLane: number; bottomEnd: number; bottomLane: number };
const DEFAULT_ROWS: LeaderRows = { topEnd: 12, topLane: 16, bottomEnd: 88, bottomLane: 84 };
const LINE_GAP_PX = 4;
const LANE_GAP_PX = 12;

/**
 * Lines end just outside the chips (measured, so the part name and "N경기" never sit on a
 * line) and run across below the top chips / above the bottom chips, never above the anchors.
 */
function measureRows(box: HTMLElement, placed: PlacedSlot[]): LeaderRows {
  const h = box.clientHeight;
  if (!h) return DEFAULT_ROWS;
  const chips = Array.from(box.querySelectorAll<HTMLElement>("[data-chip-edge]"));
  const top = chips.filter((c) => c.dataset.chipEdge === "top");
  const bottom = chips.filter((c) => c.dataset.chipEdge === "bottom");
  const pct = (px: number) => (px / h) * 100;
  const rows = { ...DEFAULT_ROWS };
  if (top.length) {
    const edge = Math.max(...top.map((c) => c.offsetTop + c.offsetHeight));
    const lowestAnchor = Math.min(...placed.filter((p) => p.edge === "top").map((p) => p.anchor[1]));
    rows.topEnd = pct(edge + LINE_GAP_PX);
    rows.topLane = Math.min(pct(edge + LANE_GAP_PX), lowestAnchor - 3);
    rows.topEnd = Math.min(rows.topEnd, rows.topLane);
  }
  if (bottom.length) {
    const edge = Math.min(...bottom.map((c) => c.offsetTop));
    const highestAnchor = Math.max(...placed.filter((p) => p.edge === "bottom").map((p) => p.anchor[1]));
    rows.bottomEnd = pct(edge - LINE_GAP_PX);
    rows.bottomLane = Math.max(pct(edge - LANE_GAP_PX), highestAnchor + 3);
    rows.bottomEnd = Math.max(rows.bottomEnd, rows.bottomLane);
  }
  return rows;
}

/** Drops the weapon-class compatibility suffix for compact chip captions. */
function shortName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, "");
}

export function AttachmentIcon({ choice, size = 44 }: { choice: AttachmentChoice; size?: number }) {
  const img = choice.identity.icon ?? choice.identity.hud;
  if (!img) {
    return (
      <span className={styles.attIconUnknown} style={{ width: size, height: size }}>
        <UnknownGlyph kind={choice.identity.slot} size={size} />
      </span>
    );
  }
  return <img className={styles.attIcon} src={img.src} alt="" width={size} height={size} decoding="async" />;
}

function ChoiceButton({
  choice,
  selected,
  onSelect,
}: {
  choice: AttachmentChoice;
  selected: boolean;
  onSelect: () => void;
}) {
    const t = useTranslations();
  return (
    <button
      type="button"
      className={styles.choice}
      data-v2-tour="part"
      aria-pressed={selected}
      onClick={onSelect}
      title={t(choice.identity.name)}
      data-unknown={!choice.identity.known}
    >
      <AttachmentIcon choice={choice} size={36} />
      <span className="v2-sr-only">
        {t(choice.identity.slotLabel)} {t("{v0} {v1}경기 장착", { v0: t(choice.identity.name), v1: choice.usageMatches })}</span>
    </button>
  );
}

function Metric({ label, value, unit, tone }: { label: string; value: string; unit?: string; tone?: "signal" }) {
    const t = useTranslations();
  return (
    <div className={styles.metric} data-tone={tone}>
      <dt>{t(label)}</dt>
      <dd>
        <span className="v2-num">{value}</span>
        {unit ? <small>{/[A-Za-z]/.test(t(unit)) ? " " : ""}{t(unit)}</small> : null}
      </dd>
    </div>
  );
}

export function LoadoutBench({
  weapon,
  attachments,
  selectedAttachmentId,
  onSelectAttachment,
  compact = false,
  stageOnly = false,
  focus = null,
}: LoadoutBenchProps) {
    const t = useTranslations();
  const renderRef = useRef<HTMLDivElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  const identity = weapon.identity;
  const render = identity.render;
  const image = render ?? identity.icon ?? identity.hud;
  const groups = useMemo(() => buildAttachmentSlots(attachments ?? null), [attachments]);
  const anchors = render ? anchorsForRender(render.src) : null;
  const placed = useMemo(() => placeSlots(groups, anchors), [groups, anchors]);
  const placedSlots = new Set(placed.map((p) => p.group.slot));
  const boxRef = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<LeaderRows>(DEFAULT_ROWS);
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box || placed.length === 0) return;
    const update = () => setRows(measureRows(box, placed));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    box.querySelectorAll("[data-chip-edge]").forEach((c) => observer.observe(c));
    return () => observer.disconnect();
  }, [placed, compact]);
  const bay = groups.filter((g) => !placedSlots.has(g.slot));
  const selected = groups.flatMap((g) => g.choices).find((c) => c.identity.id === selectedAttachmentId) ?? null;
  const toggle = (id: string) => onSelectAttachment(id === selectedAttachmentId ? null : id);

  useObjectSwap(renderRef, identity.id);
  useLightSweep(bandRef, identity.id, V2_TIMING.weaponSwap);
  useReveal(detailRef, selected?.identity.id ?? null);

  return (
    <div className={styles.bench} data-compact={compact} data-stage-only={stageOnly} data-focus={focus ?? undefined}>
      <Stage className={styles.stage} scanlines>
        <div ref={boxRef} className={styles.renderBox}>
          <div ref={renderRef} className={styles.renderInner}>
            {image ? (
              <img
                key={image.src}
                className={styles.render}
                src={image.src}
                alt={t(identity.name)}
                width={render ? 1600 : image.width ?? undefined}
                height={render ? 1096 : image.height ?? undefined}
                data-kind={render ? "render" : "icon"}
                decoding="async"
              />
            ) : (
              <div className={styles.unknownObject}>
                <UnknownGlyph kind="weapon" size={160} />
                <span>{UNKNOWN_WEAPON_LABEL}</span>
                <small>{t('이미지가 준비되지 않은 아이템입니다')}</small>
              </div>
            )}
          </div>

          {render ? (
            <div
              className={styles.sweepMask}
              style={{ WebkitMaskImage: `url("${render.src}")`, maskImage: `url("${render.src}")` }}
              aria-hidden="true"
            >
              <div ref={bandRef} className={styles.sweepBand} />
            </div>
          ) : null}

          {placed.length > 0 ? (
            <svg key={`leaders-${identity.id}`} className={`${styles.leaders} ${styles.partsIn}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {placed.map((p) => {
                const lane = p.edge === "top" ? rows.topLane : rows.bottomLane;
                const end = p.edge === "top" ? rows.topEnd : rows.bottomEnd;
                const active = p.group.choices.some((c) => c.identity.id === selectedAttachmentId);
                return (
                  <polyline
                    key={p.group.slot}
                    points={`${p.anchor[0]},${p.anchor[1]} ${p.anchor[0]},${lane} ${p.chipX},${lane} ${p.chipX},${end}`}
                    data-active={active}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
            </svg>
          ) : null}
          {placed.map((p) => (
            <span
              key={`dot-${identity.id}-${p.group.slot}`}
              className={`${styles.anchor} ${styles.partsIn}`}
              style={{ left: `${p.anchor[0]}%`, top: `${p.anchor[1]}%` }}
              data-active={p.group.choices.some((c) => c.identity.id === selectedAttachmentId)}
              aria-hidden="true"
            />
          ))}
          {placed.map((p) => {

            const top = p.group.choices[0]!;
            return (
              <div key={`chip-${identity.id}-${p.group.slot}`} className={`${styles.chip} ${styles.partsIn}`} data-edge={p.edge} data-chip-edge={p.edge} style={{ left: `${p.chipX}%` }}>
                <span className={styles.chipSlot}>{t(p.group.label)}</span>
                <div className={styles.chipChoices}>
                  {p.group.choices.slice(0, compact ? 3 : 4).map((c) => (
                    <ChoiceButton
                      key={c.identity.id}
                      choice={c}
                      selected={c.identity.id === selectedAttachmentId}
                      onSelect={() => toggle(c.identity.id)}
                    />
                  ))}
                </div>
                <span className={styles.chipTop}>
                  {shortName(t(top.identity.name))} <em>{t("{v0}경기", { v0: top.usageMatches })}</em>
                </span>
              </div>
            );
          })}
        </div>

        {bay.length > 0 ? (
          <div key={`bay-${identity.id}`} className={`${styles.bay} ${styles.partsIn}`} aria-label={t('장착 위치를 표시할 수 없는 파츠')}>
            {bay.map((g) => (
              <div key={g.slot} className={styles.baySlot}>
                <span className={styles.chipSlot}>{t(g.label)}</span>
                <div className={styles.chipChoices}>
                  {g.choices.slice(0, 4).map((c) => (
                    <ChoiceButton
                      key={c.identity.id}
                      choice={c}
                      selected={c.identity.id === selectedAttachmentId}
                      onSelect={() => toggle(c.identity.id)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {/* the weapon alone looks finished: say on the stage itself that the parts are still being analysed */}
        {attachments === undefined ? (
          <div key={`busy-${identity.id}`} className={styles.stageStatus} role="status" aria-live="polite">
            <span className={styles.stageSpinner} aria-hidden="true" />
            <span>{t("파츠 분석 중…")}</span>
            <span className={styles.ghostChips} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
        ) : attachments === null || groups.length === 0 ? (
          <p key={`none-${identity.id}`} className={`${styles.stageStatus} ${styles.partsIn}`} data-quiet="">
            {attachments === null ? t("이 무기의 파츠 기록을 지금 불러올 수 없습니다.") : t("이 무기의 파츠 장착 기록이 없습니다.")}
          </p>
        ) : null}
      </Stage>

      <aside className={styles.readout} aria-label={t('선택한 무기 기록')} hidden={stageOnly}>
        <dl className={styles.metrics}>
          <Metric label={t('사용 경기')} value={fmt.int(weapon.usageMatches)} unit={t('경기')} />
          <Metric label={t('공격 횟수')} value={fmt.int(weapon.attackCount)} unit={weapon.attackCount != null ? t("회") : undefined} />
          <Metric label={t('명중 횟수')} value={fmt.int(weapon.hitCount)} unit={weapon.hitCount != null ? t("회") : undefined} />
          <Metric label={t('킬')} value={fmt.int(weapon.kills)} tone="signal" />
          <Metric label={t('딜량')} value={fmt.int(weapon.damage)} />
          <Metric label={t('사용 시 평균 순위')} value={fmt.place(weapon.averagePlacement)} />
        </dl>
        <div ref={detailRef} className={styles.detail} data-empty={!selected} aria-live="polite" data-v2-tour="part-panel">
          {selected ? (
            <AttachmentDetail choice={selected} weapon={weapon} />
          ) : attachments === undefined ? (
            <p className={styles.hint}>{t('파츠 기록을 불러오는 중…')}</p>
          ) : attachments === null ? (
            <p className={styles.hint}>{t('이 무기의 파츠 기록을 지금 불러올 수 없습니다.')}</p>
          ) : groups.length === 0 ? (
            <p className={styles.hint}>{t('이 무기의 파츠 장착 기록이 없습니다.')}</p>
          ) : (
            <p className={styles.hint}>{t('파츠를 누르면 장착 시 순위를 볼 수 있습니다.')}</p>
          )}
        </div>
      </aside>

      {/* narrow screens: chips live below the stage */}
      {groups.length > 0 ? (
        <div key={`rail-${identity.id}`} className={`${styles.rail} ${styles.partsIn}`}>
          {groups.map((g) => (
            <div key={g.slot} className={styles.baySlot}>
              <span className={styles.chipSlot}>{t(g.label)}</span>
              <div className={styles.chipChoices}>
                {g.choices.slice(0, 4).map((c) => (
                  <ChoiceButton
                    key={c.identity.id}
                    choice={c}
                    selected={c.identity.id === selectedAttachmentId}
                    onSelect={() => toggle(c.identity.id)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function AttachmentDetail({ choice, weapon }: { choice: AttachmentChoice; weapon: LoadoutWeapon }) {
    const t = useTranslations();
  const delta =
    choice.averagePlacement != null && weapon.averagePlacement != null
      ? weapon.averagePlacement - choice.averagePlacement
      : null;
  return (
    <div className={styles.detailBody}>
      <div className={styles.detailHead}>
        <AttachmentIcon choice={choice} size={56} />
        <div>
          <span className={styles.chipSlot}>{t(choice.identity.slotLabel)}</span>
          <p className={styles.detailName}>{t(choice.identity.name)}</p>
        </div>
      </div>
      <dl className={styles.detailStats}>
        <Metric label={t('장착 경기')} value={fmt.int(choice.usageMatches)} unit={t('경기')} />
        <Metric label={t('장착률')} value={fmt.pct(choice.usageRate)} unit="%" />
        <Metric label={t('장착 시 평균 순위')} value={fmt.place(choice.averagePlacement)} tone="signal" />
        <Metric label={t('장착 시 TOP 10')} value={fmt.pct(choice.top10Rate)} unit="%" />
      </dl>
      {delta != null && Math.abs(delta) >= 0.5 ? (
        <p className={styles.delta} data-direction={delta > 0 ? "up" : "down"}>
          {t(delta > 0 ? "무기 평균보다 {v0}위 높음" : "무기 평균보다 {v0}위 낮음", { v0: Math.abs(delta).toFixed(1) })}
        </p>
      ) : null}
    </div>
  );
}
