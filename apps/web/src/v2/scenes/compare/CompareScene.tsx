"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import { useSceneEntrance } from "@/motion/v2";
import { resolveGameMode } from "@/v2/assets/registry";
import { UnknownGlyph } from "@/v2/assets/UnknownGlyph";
import { Button, Label, Stage } from "@/v2/foundation/primitives";
import {
  bestIndexes,
  buildCompareRows,
  buildWeaponRows,
  compareModes,
  rankOf,
  topWeapon,
  weaponChoices,
  type ComparePlayerData,
} from "@/v2/model/compare";
import { fmt } from "@/v2/model/player";
import { FavoriteChips } from "@/v2/shell/FavoriteChips";
import { PlatformSelect } from "@/v2/shell/PlatformSelect";
import styles from "@/v2/scenes/compare/compare.module.css";
import { PlatformBadge } from "@/v2/shell/PlatformBadge";

export interface CompareSceneProps {
  players: ComparePlayerData[];
  /** Per player: true while its core data is still loading. */
  loading: boolean[];
  /** Per player: true while its weapon analytics are still being collected. */
  weaponsPending?: boolean[];
  /** Per player: true when the player could not be found. */
  missing: boolean[];
  /** Per player: true when the lookup failed for another reason (service trouble), not because the player is unknown. */
  failed?: boolean[];
  /** Per player: true when only the ranked lookup failed (not "no ranked record"). */
  rankFailed?: boolean[];
  onAdd: (platform: string, playerName: string) => void;
  onRemove: (key: string) => void;
  playerHref: (platform: string, playerName: string) => string;
  /** Share actions for the current lineup. */
  actions?: ReactNode;
}

const MAX = 4;

export function CompareScene({
  players,
  loading,
  weaponsPending = [],
  missing,
  failed = [],
  rankFailed = [],
  onAdd,
  onRemove,
  playerHref,
  actions,
}: CompareSceneProps) {
  const t = useTranslations();
  const locale = useLocale();
  const scope = useRef<HTMLElement>(null);
  useSceneEntrance(scope);
  const modes = useMemo(() => compareModes(players), [players]);
  const [mode, setMode] = useState<string>("squad-fpp");
  useEffect(() => {
    if (modes.length && !modes.includes(mode)) setMode(modes[0]!);
  }, [modes, mode]);
  const choices = useMemo(() => weaponChoices(players), [players]);
  const [weaponKey, setWeaponKey] = useState<string | null>(null);
  useEffect(() => {
    if (!choices.some((c) => c.key === weaponKey))
      setWeaponKey(choices[0]?.key ?? null);
  }, [choices, weaponKey]);
  const rows = useMemo(
    () => buildCompareRows(players, mode, locale),
    [players, mode, locale],
  );
  const weaponRows = useMemo(
    () =>
      weaponKey && players.length >= 2
        ? buildWeaponRows(players, weaponKey)
        : [],
    [players, weaponKey],
  );
  const [platform, setPlatform] = useState("steam");
  const [name, setName] = useState("");
  const id = useId();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || players.length >= MAX) return;
    onAdd(platform, name.trim());
    setName("");
  }

  function renderTable(tableRows: typeof rows, caption: string) {
    let lastGroup = "";
    return (
      <table className={styles.table}>
        <caption className="v2-sr-only">{caption}</caption>
        {/* fixed layout takes widths from here, so the label column matches the player cards above */}
        <colgroup>
          <col style={{ width: 180 }} />
          {players.map((p) => (
            <col key={p.key} />
          ))}
        </colgroup>
        <thead className="v2-sr-only">
          <tr>
            <th scope="col">{t("항목")}</th>
            {players.map((p) => (
              <th key={p.key} scope="col">
                {p.playerName}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tableRows.flatMap((row) => {
            const best = new Set(bestIndexes(row));
            const out = [];
            if (row.group !== lastGroup) {
              lastGroup = row.group;
              out.push(
                <tr key={`g-${row.group}`} className={styles.group}>
                  <th scope="colgroup" colSpan={players.length + 1}>
                    {t(row.group)}
                  </th>
                </tr>,
              );
            }
            const max = Math.max(0, ...row.values.map((v) => v ?? 0));
            out.push(
              <tr key={row.key}>
                <th scope="row">{t(row.label)}</th>
                {row.values.map((v, i) => (
                  <td
                    key={players[i]!.key}
                    data-best={best.has(i) || undefined}
                  >
                    <span className={styles.value}>{row.format(v)}</span>
                    {row.better === "high" && v != null && max > 0 ? (
                      <span className={styles.bar} aria-hidden="true">
                        <span style={{ width: `${(v / max) * 100}%` }} />
                      </span>
                    ) : null}
                  </td>
                ))}
              </tr>,
            );
            return out;
          })}
        </tbody>
      </table>
    );
  }

  return (
    <section
      ref={scope}
      className={styles.scene}
      aria-labelledby="v2-compare-title"
    >
      <Stage
        className={styles.hero}
        floor={false}
        vignette={false}
        spotlight={false}
      >
        <div className={styles.heroInner}>
          <h1 id="v2-compare-title" className={styles.title} data-v2-enter>
            {t("플레이어 비교")}
          </h1>
          <form
            className={styles.add}
            onSubmit={submit}
            data-v2-enter
            aria-label={t("비교할 플레이어 추가")}
          >
            <span className="v2-sr-only" id={`${id}-platform-label`}>
              {t("플랫폼")}
            </span>
            <PlatformSelect
              id={`${id}-platform`}
              labelId={`${id}-platform-label`}
              value={platform}
              onChange={setPlatform}
              className={styles.platform}
            />
            <label className="v2-sr-only" htmlFor={`${id}-name`}>
              {t("PUBG 닉네임")}
            </label>
            <input
              id={`${id}-name`}
              className={styles.name}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                players.length >= MAX
                  ? t("최대 4명까지 비교할 수 있습니다")
                  : t("비교할 닉네임 추가")
              }
              disabled={players.length >= MAX}
              autoComplete="off"
              spellCheck={false}
            />
            <Button
              type="submit"
              variant="primary"
              disabled={players.length >= MAX || !name.trim()}
            >
              {t("추가")}
            </Button>
          </form>
          <FavoriteChips
            className={styles.favorites}
            onPick={(f) => onAdd(f.platform, f.playerName)}
            onUnpick={(f) => {
              const hit = players.find((p) => p.platform === f.platform && p.playerName.toLowerCase() === f.playerName.toLowerCase());
              if (hit) onRemove(hit.key);
            }}
            picked={players}
            full={players.length >= MAX}
          />
          {modes.length > 0 ? (
            <div
              className={styles.modes}
              role="group"
              aria-label={t("모드")}
              data-v2-enter
            >
              {modes.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={m === mode}
                  onClick={() => setMode(m)}
                >
                  {t(resolveGameMode(m).labelKo)}
                </button>
              ))}
            </div>
          ) : null}
          {actions ? (
            <div className={styles.share} data-v2-enter>
              {actions}
            </div>
          ) : null}
        </div>
      </Stage>

      {players.length === 0 ? (
        <p className={styles.empty}>
          {t("비교할 닉네임을 두 명 이상 추가하세요.")}
        </p>
      ) : (
        <div
          className={styles.board}
          style={{ ["--cols" as string]: players.length }}
        >
          <div className={styles.cards}>
            {players.map((p, i) => {
              const rank = rankOf(p, mode);
              const weapon = topWeapon(p);
              const img = weapon?.identity.render ?? weapon?.identity.icon;
              return (
                <article
                  key={p.key}
                  className={styles.card}
                  aria-busy={loading[i] || undefined}
                >
                  <button
                    type="button"
                    className={styles.remove}
                    onClick={() => onRemove(p.key)}
                    aria-label={t("{v0} 비교에서 빼기", { v0: p.playerName })}
                  >
                    ×
                  </button>
                  <PlatformBadge
                    platform={p.platform}
                    size={18}
                    className={styles.cardPlatform}
                  />
                  <Link
                    href={playerHref(p.platform, p.playerName)}
                    className={styles.cardName}
                  >
                    {p.playerName}
                  </Link>
                  {missing[i] ? (
                    <span className={styles.cardNote}>
                      {t("플레이어를 찾을 수 없습니다")}
                    </span>
                  ) : failed[i] ? (
                    <span className={styles.cardNote}>
                      {t("플레이어 정보를 불러오지 못했습니다")}
                    </span>
                  ) : loading[i] ? (
                    <span className={styles.cardNote}>{t("불러오는 중…")}</span>
                  ) : (
                    <>
                      <span className={styles.cardRank}>
                        {!rankFailed[i] && rank.insignia && rank.ranked ? (
                          <img
                            src={rank.insignia.src}
                            alt=""
                            width={40}
                            height={40}
                          />
                        ) : null}
                        {rankFailed[i]
                          ? t("랭크 정보를 불러오지 못했습니다")
                          : rank.ranked
                          ? t(rank.labelKo)
                          : p.ranked?.game_modes?.some(
                                (m) =>
                                  m.game_mode === mode &&
                                  m.current_rank_point != null,
                              )
                            ? t("랭크 (티어 미확인)")
                            : t("랭크 기록 없음")}
                      </span>
                      <span className={styles.cardWeapon}>
                        <span className={styles.cardWeaponImg}>
                          {img ? (
                            <img src={img.src} alt="" />
                          ) : !weapon && weaponsPending[i] ? (
                            <span className={styles.weaponSpinner} aria-hidden="true" />
                          ) : (
                            <UnknownGlyph kind="weapon" size={36} />
                          )}
                        </span>
                        <span aria-busy={(!weapon && weaponsPending[i]) || undefined}>
                          <small>{t("주무기")}</small>
                          {weapon
                            ? t(weapon.identity.name)
                            : weaponsPending[i]
                              ? t("수집 중…")
                              : "—"}
                        </span>
                      </span>
                    </>
                  )}
                </article>
              );
            })}
          </div>

          {renderTable(
            rows,
            `${t(resolveGameMode(mode).labelKo)} ${t("비교")}`,
          )}
          <section
            className={styles.weaponSection}
            aria-labelledby={`${id}-weapon`}
          >
            <h2 id={`${id}-weapon`} className={styles.weaponTitle}>
              {t("무기별 비교")}
            </h2>
            {choices.length > 0 && players.length >= 2 ? (
              <>
                <div
                  className={styles.modes}
                  role="group"
                  aria-label={t("무기 선택")}
                >
                  {choices.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      aria-pressed={c.key === weaponKey}
                      onClick={() => setWeaponKey(c.key)}
                    >
                      {t(c.identity.name)}
                    </button>
                  ))}
                </div>
                {renderTable(weaponRows, t("무기별 비교"))}
              </>
            ) : (
              <p className={styles.note}>
                {t(
                  "두 명 이상의 주무기 기록이 모이면 여기에서 비교할 수 있습니다.",
                )}
              </p>
            )}
          </section>
          <p className={styles.note}>
            {t(
              "강조 표시는 해당 항목에서 가장 좋은 값입니다. 최근 경기 항목은 각 플레이어의 최근 {v0}경기 이내 기록입니다.",
              { v0: 32 },
            )}
          </p>
        </div>
      )}
    </section>
  );
}
