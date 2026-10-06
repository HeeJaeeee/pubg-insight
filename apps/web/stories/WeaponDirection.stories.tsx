import type { Meta, StoryFn } from "@storybook/nextjs-vite";

import {
  MetricProvenanceStrip,
  PlayerIdentityHeader,
  WeaponAnalyticsScene,
  WeaponVisualStage,
  AttachmentRail,
  type WeaponDatum,
} from "../src/ui";

const meta: Meta = {
  title: "Foundation/Weapon Direction",
  parameters: {
    docs: {
      description: {
        component:
          "PUBG visual direction proof: official weapon/attachment renders as the visual anchor, PUBG equipment relationship, and representative interaction/motion. All deterministic — fixed fixture-like props, no network/auth/timers/randomness.",
      },
    },
  },
};

export default meta;

const PROVENANCE = {
  sampleSize: 32,
  validMatchCount: 29,
  partialMatchCount: 3,
  windowLabel: "최근 32경기",
  updatedLabel: "2026-09-10 13:20",
  parserVersion: "1.0.0",
  metricDefinitionVersion: "1.0.0",
};

const AR_WEAPONS: readonly WeaponDatum[] = [
  {
    weaponId: "Item_Weapon_HK416_C",
    weaponName: "M416",
    weaponClass: "AR",
    usageRateLabel: "63.4%",
    killsLabel: "18",
    damageLabel: "1,284.5",
    placementLabel: "평균 7.2위",
  },
  {
    weaponId: "Item_Weapon_SCAR-L_C",
    weaponName: "SCAR-L",
    weaponClass: "AR",
    usageRateLabel: "21.9%",
    killsLabel: "6",
    damageLabel: "486.0",
    placementLabel: "평균 11.4위",
  },
];

const SR_WEAPONS: readonly WeaponDatum[] = [
  {
    weaponId: "Item_Weapon_AWM_C",
    weaponName: "AWM",
    weaponClass: "SR",
    usageRateLabel: "3.1%",
    killsLabel: "2",
    damageLabel: "486.0",
    placementLabel: "평균 21.4위",
  },
];

const M416_ATTACHMENTS = [
  {
    weaponId: "Item_Weapon_HK416_C",
    options: [
      {
        id: "Item_Attach_Weapon_Muzzle_Compensator_Large_C",
        label: "Compensator",
        slot: "총구",
        selected: true,
      },
      { id: "Item_Attach_Weapon_Lower_Foregrip_C", label: "Vertical Foregrip", slot: "하단 레일" },
      { id: "Item_Attach_Weapon_Magazine_Extended_Large_C", label: "Extended Mag", slot: "탄창" },
    ],
  },
  {
    weaponId: "Item_Weapon_SCAR-L_C",
    options: [
      {
        id: "Item_Attach_Weapon_Muzzle_Compensator_Large_C",
        label: "Compensator",
        slot: "총구",
        selected: true,
      },
      { id: "Item_Attach_Weapon_Lower_Foregrip_C", label: "Vertical Foregrip", slot: "하단 레일" },
    ],
  },
];

const AWM_ATTACHMENTS = [
  {
    weaponId: "Item_Weapon_AWM_C",
    options: [
      {
        id: "Item_Attach_Weapon_Upper_CQBSS_C",
        label: "8x CQBSS Scope",
        slot: "상단 레일",
        selected: true,
      },
      {
        id: "Item_Attach_Weapon_Muzzle_Suppressor_SniperRifle_C",
        label: "Supressor (SR)",
        slot: "총구",
      },
      {
        id: "Item_Attach_Weapon_Magazine_Extended_SniperRifle_C",
        label: "Extended Mag (SR)",
        slot: "탄창",
      },
    ],
  },
];

export const M416Base: StoryFn = () => (
  <WeaponAnalyticsScene
    playerName="WackyJacky"
    platform="Steam"
    weapons={AR_WEAPONS}
    attachments={M416_ATTACHMENTS}
    provenance={PROVENANCE}
  />
);

export const AttachmentSelected: StoryFn = () => (
  <WeaponAnalyticsScene
    playerName="WackyJacky"
    platform="Steam"
    weapons={AR_WEAPONS}
    attachments={M416_ATTACHMENTS}
    provenance={PROVENANCE}
  />
);

export const PartialState: StoryFn = () => (
  <WeaponAnalyticsScene
    playerName="WackyJacky"
    platform="Steam"
    weapons={AR_WEAPONS}
    attachments={M416_ATTACHMENTS}
    provenance={PROVENANCE}
    state="partial"
  />
);

export const LongNameStress: StoryFn = () => (
  <WeaponAnalyticsScene
    playerName="VeryLongPUBGNickname_ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    platform="Steam"
    weapons={AR_WEAPONS}
    attachments={M416_ATTACHMENTS}
    provenance={PROVENANCE}
  />
);

export const AWMStress: StoryFn = () => (
  <WeaponAnalyticsScene
    playerName="WackyJacky"
    platform="Steam"
    weapons={SR_WEAPONS}
    attachments={AWM_ATTACHMENTS}
    provenance={PROVENANCE}
  />
);

export const ReducedMotionFinalState: StoryFn = () => (
  <WeaponAnalyticsScene
    playerName="WackyJacky"
    platform="Steam"
    weapons={AR_WEAPONS}
    attachments={M416_ATTACHMENTS}
    provenance={PROVENANCE}
  />
);
ReducedMotionFinalState.parameters = {
  docs: {
    description: {
      story:
        "Preview pins MotionProvider reducedMotion='always' — this story documents the deterministic reduced-motion final state used by pixel goldens.",
    },
  },
};

export const StageAlone: StoryFn = () => (
  <div style={{ display: "grid", gap: "var(--space-4)" }}>
    <PlayerIdentityHeader
      playerName="WackyJacky"
      platform="Steam"
      contextLabel="최근 32경기 분석"
    />
    <WeaponVisualStage
      weaponId="Item_Weapon_HK416_C"
      weaponName="M416"
      weaponClass="AR"
      usageRateLabel="63.4%"
      killsLabel="18"
      damageLabel="1,284.5"
      placementLabel="평균 7.2위"
    />
    <AttachmentRail
      label="M416 파츠"
      options={M416_ATTACHMENTS[0].options.map((o) => ({
        ...o,
        selected: o.id === "Item_Attach_Weapon_Muzzle_Compensator_Large_C",
      }))}
    />
    <MetricProvenanceStrip {...PROVENANCE} />
  </div>
);
