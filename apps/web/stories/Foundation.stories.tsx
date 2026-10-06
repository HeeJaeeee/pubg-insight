import type { Meta, StoryFn } from "@storybook/nextjs-vite";

import {
  MetricProvenanceStrip,
  PlayerIdentityHeader,
  WeaponFocusFrame,
  Action,
  Surface,
  SegmentedControl,
} from "../src/ui";

const meta: Meta = {
  title: "Foundation/Player Analytics",
  parameters: {
    // Deterministic, fixture-like props only; no network/auth/timers/randomness.
    docs: {
      description: {
        component:
          "PUBG Insight foundation composition: player → weapon/attachment → metric/provenance hierarchy with deterministic fixture-like data.",
      },
    },
  },
};

export default meta;

const WINDOW = "최근 32경기";

const SCENE_LAYOUT = { display: "grid", rowGap: "var(--space-6)" } as const;

function FoundationScene() {
  return (
    <div style={SCENE_LAYOUT}>
      <PlayerIdentityHeader
        playerName="WackyJacky"
        platform="Steam"
        contextLabel={`${WINDOW} 분석`}
      />
      <WeaponFocusFrame
        weaponName="M416"
        usageRateLabel="63.4%"
        killsLabel="18"
        damageLabel="1,284.5"
        placementLabel="평균 7.2위"
        attachmentName="Compensator (AR)"
      />
      <MetricProvenanceStrip
        sampleSize={32}
        validMatchCount={29}
        partialMatchCount={3}
        windowLabel={WINDOW}
        updatedLabel="2026-09-10 13:20"
        parserVersion="1.0.0"
        metricDefinitionVersion="1.0.0"
      />
    </div>
  );
}

export const Normal: StoryFn = () => <FoundationScene />;

export const DensePrimaryMetrics: StoryFn = () => (
  <div style={SCENE_LAYOUT}>
    <PlayerIdentityHeader
      playerName="WackyJacky"
      platform="Steam"
      contextLabel={`${WINDOW} 분석`}
    />
    <WeaponFocusFrame
      weaponName="M416"
      usageRateLabel="63.4%"
      killsLabel="18"
      damageLabel="1,284.5"
      placementLabel="평균 7.2위"
      attachmentName="Compensator (AR) · Vertical Grip (AR) · 2x Aimpoint"
    />
    <MetricProvenanceStrip
      sampleSize={32}
      validMatchCount={29}
      partialMatchCount={3}
      windowLabel={WINDOW}
      updatedLabel="2026-09-10 13:20"
      parserVersion="1.0.0"
      metricDefinitionVersion="1.0.0"
    />
  </div>
);

export const LongNameStress: StoryFn = () => (
  <div style={SCENE_LAYOUT}>
    <PlayerIdentityHeader
      playerName="VeryLongPUBGNickname_ABCDEFGHIJKLMNOPQRSTUVWXYZ"
      platform="Steam"
      contextLabel={`${WINDOW} 분석`}
    />
    <WeaponFocusFrame
      weaponName="AWM"
      usageRateLabel="3.1%"
      killsLabel="2"
      damageLabel="486.0"
      placementLabel="평균 21.4위"
      attachmentName="Item_Weapon_AWM_C · 8x Scope"
    />
    <MetricProvenanceStrip
      sampleSize={32}
      validMatchCount={29}
      partialMatchCount={3}
      windowLabel={WINDOW}
      updatedLabel="2026-09-10 13:20"
      parserVersion="1.0.0"
      metricDefinitionVersion="1.0.0"
    />
  </div>
);

export const InteractionAnchors: StoryFn = () => {
  return (
    <Surface title="무기 분석 도구">
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "var(--space-4)",
          alignItems: "center",
        }}
      >
        <Action label="전적 조회" tone="primary" />
        <Action label="다시 수집" />
        <Action label="비교에서 제거" tone="danger" />
        <SegmentedControl
          label="보기 모드"
          value="요약"
          items={[
            { value: "요약", label: "요약" },
            { value: "상세", label: "상세" },
          ]}
          onChange={() => undefined}
        />
      </div>
    </Surface>
  );
};
