import type { Meta, StoryFn } from "@storybook/nextjs-vite";

import {
  FOUNDATION_STATES,
  MetricProvenanceStrip,
  PlayerIdentityHeader,
  StateNotice,
  WeaponFocusFrame,
  type NoticeState,
} from "../src/ui";

const meta: Meta = {
  title: "Foundation/States",
  parameters: {
    docs: {
      description: {
        component:
          "Deterministic applicable foundation states. Every scene uses fixed fixture-like props; no timers, network, randomness, or fake progress.",
      },
    },
  },
};

export default meta;

const WINDOW = "최근 32경기";
const SCENE_LAYOUT = { display: "grid", rowGap: "var(--space-6)" } as const;

const PROVENANCE = (
  <MetricProvenanceStrip
    sampleSize={32}
    validMatchCount={29}
    partialMatchCount={3}
    windowLabel={WINDOW}
    updatedLabel="2026-09-10 13:20"
    parserVersion="1.0.0"
    metricDefinitionVersion="1.0.0"
  />
);

function scene(notice?: NoticeState, detail?: string) {
  return (
    <div style={SCENE_LAYOUT}>
      {notice ? <StateNotice state={notice} detail={detail} /> : null}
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
      {PROVENANCE}
    </div>
  );
}

export const Loading: StoryFn = () => scene("loading");
Loading.parameters = {
  docs: { description: { story: "초기 로딩 — 진짜 알려진 진행 정보만 노출, 가짜 퍼센트 없음" } },
};

export const CachedRefreshing: StoryFn = () =>
  scene("cached-refreshing", "저장된 32경기 결과를 표시 중");
CachedRefreshing.parameters = {
  docs: { description: { story: "캐시된 데이터를 유지하며 갱신 확인 중" } },
};

export const Partial: StoryFn = () =>
  scene("partial", "29/32 경기만 분석 가능 (telemetry 누락 3경기)");
Partial.parameters = {
  docs: { description: { story: "부분 분석 — 유효/부분 경기 수를 표본과 함께 명시" } },
};

export const Empty: StoryFn = () => (
  <div style={SCENE_LAYOUT}>
    <StateNotice state="empty" detail="이 플레이어의 시즌 경기 기록이 없습니다." />
    <PlayerIdentityHeader
      playerName="WackyJacky"
      platform="Steam"
      contextLabel="시즌 경기 없음"
    />
  </div>
);

export const Sparse: StoryFn = () => (
  <div style={SCENE_LAYOUT}>
    <StateNotice state="sparse" detail="표본 4경기 — 해석에 주의" />
    <WeaponFocusFrame
      weaponName="M416"
      usageRateLabel="25.0%"
      killsLabel="1"
      damageLabel="142.0"
      placementLabel="평균 18.5위"
    />
    <MetricProvenanceStrip
      sampleSize={4}
      validMatchCount={4}
      partialMatchCount={0}
      windowLabel="최근 4경기"
      updatedLabel="2026-09-10 13:20"
      parserVersion="1.0.0"
      metricDefinitionVersion="1.0.0"
    />
  </div>
);
Sparse.parameters = {
  docs: { description: { story: "희소 표본 — 통계 신뢰도 경고가 지표와 함께 표시" } },
};

export const Error: StoryFn = () =>
  scene("error", "PUBG API 응답 실패 (HTTP 503) — 잠시 후 다시 시도");
Error.parameters = {
  docs: { description: { story: "오류 — 실제 원인과 재시도 안내만 표시" } },
};

export const Stale: StoryFn = () =>
  scene("stale", "마지막 갱신 2026-09-08 — 최신 시즌 반영 전");
Stale.parameters = {
  docs: { description: { story: "오래된 데이터 — 갱신 시점 명시" } },
};

export const UnknownItem: StoryFn = () => (
  <div style={SCENE_LAYOUT}>
    <StateNotice state="unknown-item" detail="Item_Unknown_01" />
    <WeaponFocusFrame
      weaponName="UNKNOWN"
      usageRateLabel="—"
      killsLabel="—"
      damageLabel="—"
    />
  </div>
);
UnknownItem.parameters = {
  docs: { description: { story: "알 수 없는 PUBG 아이템 ID — 값 위조 없이 미확인 상태 표시" } },
};

export const FoundationStateMatrix: StoryFn = () => (
  <div style={{ display: "grid", rowGap: "var(--space-4)" }}>
    <p className="t-label">적용 가능한 상태 목록</p>
    <ul className="t-micro">
      {FOUNDATION_STATES.map((state) => (
        <li key={state}>{state}</li>
      ))}
    </ul>
  </div>
);
