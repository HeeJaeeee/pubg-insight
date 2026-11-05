import { useTranslations } from "@/i18n/useTranslations";
import { resolveWeapon } from "@/v2/assets/registry";
import { Button, Divider, Field, Label, Panel, Stage, Stat, StatusChip } from "@/v2/foundation/primitives";
import { SiteHeader } from "@/v2/shell/SiteHeader";

const SWATCHES = [
  ["void", "--v2-void"],
  ["canvas", "--v2-canvas"],
  ["steel-1", "--v2-steel-1"],
  ["steel-2", "--v2-steel-2"],
  ["steel-3", "--v2-steel-3"],
  ["ink", "--v2-ink"],
  ["ink-2", "--v2-ink-2"],
  ["ink-3", "--v2-ink-3"],
  ["signal", "--v2-signal"],
  ["win", "--v2-win"],
  ["top10", "--v2-top10"],
  ["zone", "--v2-zone"],
  ["danger", "--v2-danger"],
] as const;

export default function LabFoundation() {
    const t = useTranslations();
  const beryl = resolveWeapon("Item_Weapon_BerylM762_C");
  return (
    <>
      <SiteHeader homeHref="/lab" nav={false} />
      <main id="main-content" style={{ padding: "40px var(--v2-gutter) 80px", display: "grid", gap: 48 }}>
        <section style={{ display: "grid", gap: 16 }}>
          <Label marker>Palette</Label>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: 2 }}>
            {SWATCHES.map(([name, token]) => (
              <div key={name} style={{ display: "grid", gap: 8 }}>
                <div style={{ height: 64, background: `var(${token})`, boxShadow: "inset 0 0 0 1px var(--v2-edge)" }} />
                <span style={{ fontSize: 12, color: "var(--v2-ink-3)" }}>{name}</span>
              </div>
            ))}
          </div>
        </section>

        <section style={{ display: "grid", gap: 16 }}>
          <Label marker>Typography</Label>
          <p style={{ margin: 0, fontFamily: "var(--v2-font-display)", fontSize: 112, fontWeight: 700, lineHeight: 0.9 }}>
            3.42 <span style={{ fontSize: 28, color: "var(--v2-ink-3)" }}>K/D</span>
          </p>
          <p style={{ margin: 0, fontSize: 48, fontWeight: 800, letterSpacing: "-0.02em" }}>{t('최근 32경기, 실제로 쓴 총과 파츠.')}</p>
          <p style={{ margin: 0, fontFamily: "var(--v2-font-display)", fontSize: 56, fontWeight: 700, textTransform: "uppercase" }}>
            Beryl M762 · Mk14 · Kar98k
          </p>
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.7, color: "var(--v2-ink-2)", maxWidth: "62ch" }}>
            한글은 나눔스퀘어 네오, 영문 본문은 Pretendard, 디스플레이 영문과 수치는 Barlow Condensed입니다: 1,234 · 5,678 · 9,012.
          </p>
        </section>

        <section style={{ display: "grid", gap: 16 }}>
          <Label marker>Stage</Label>
          <Stage scanlines style={{ height: 420 }}>
            {beryl.render ? (
              <img
                src={beryl.render.src}
                alt={t('Beryl M762 공식 렌더')}
                style={{ position: "absolute", inset: 0, margin: "auto", height: "100%", filter: "drop-shadow(0 30px 30px rgb(0 0 0 / 55%)) brightness(1.12)" }}
              />
            ) : null}
          </Stage>
        </section>

        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24 }}>
          <Panel style={{ padding: 24, display: "grid", gap: 20 }}>
            <Label>Panel · chamfer tr</Label>
            <dl style={{ margin: 0, display: "flex", gap: 32 }}>
              <Stat label={t('킬')} value="1,284" size="lg" tone="signal" />
              <Stat label={t('평균 딜량')} value="402" size="lg" />
            </dl>
          </Panel>
          <Panel chamfer="both" tone="flat" style={{ padding: 24, display: "grid", gap: 16 }}>
            <Label>Controls</Label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <Button variant="primary">{t('검색')}</Button>
              <Button variant="ghost">{t('즐겨찾기')}</Button>
              <Button variant="quiet">{t('세부 통계')}</Button>
            </div>
            <Field label={t('PUBG 닉네임')} placeholder={t('닉네임')} />
          </Panel>
          <Panel chamfer="bl" style={{ padding: 24, display: "grid", gap: 14 }}>
            <Label>Status</Label>
            <StatusChip tone="live">{t('최신 전적')}</StatusChip>
            <StatusChip tone="zone">{t('전적 수집 중')}</StatusChip>
            <StatusChip tone="warn">{t('갱신 대기 중')}</StatusChip>
            <StatusChip tone="danger">{t('불러오지 못함')}</StatusChip>
            <Divider />
          </Panel>
        </section>
      </main>
    </>
  );
}
