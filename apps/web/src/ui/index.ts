/**
 * PUBG Insight UI boundary.
 *
 * The only import surface feature code may use for production primitives.
 * Direct @astryxdesign imports are confined to this directory; tokens/theme
 * are governed by tokens.css/typography.css/theme.ts.
 */

export { Action } from "./primitives/Action";
export type { ActionProps, ActionTone } from "./primitives/Action";

export { Field } from "./primitives/Field";
export type { FieldProps } from "./primitives/Field";

export { Surface } from "./primitives/Surface";
export type { SurfaceProps } from "./primitives/Surface";

export { Status } from "./primitives/Status";
export type { StatusProps, StatusTone } from "./primitives/Status";

export { SegmentedControl } from "./primitives/SegmentedControl";
export type {
  SegmentedControlProps,
  SegmentedControlItem,
} from "./primitives/SegmentedControl";

export { PlayerIdentityHeader } from "./compositions/PlayerIdentityHeader";
export type { PlayerIdentityHeaderProps } from "./compositions/PlayerIdentityHeader";

export { WeaponVisualStage } from "./compositions/WeaponVisualStage";
export type { WeaponVisualStageProps } from "./compositions/WeaponVisualStage";

export { WeaponAnalyticsScene } from "./compositions/WeaponAnalyticsScene";
export type {
  WeaponAnalyticsSceneProps,
  WeaponDatum,
  AttachmentDatum,
} from "./compositions/WeaponAnalyticsScene";

export {
  WEAPON_IDENTITY_REGISTRY,
  weaponIdentityById,
  weaponAssetById,
  richWeaponAssetById,
  OFFICIAL_RICH_WEAPON_REVISION,
  WEAPON_REGISTRY,
  weaponById,
  ATTACHMENT_REGISTRY,
  attachmentById,
} from "./compositions/weaponRegistry";
export type {
  WeaponIdentityEntry,
  WeaponRegistryEntry,
  AttachmentRegistryEntry,
} from "./compositions/weaponRegistry";

export { AttachmentRail } from "./compositions/AttachmentRail";
export type { AttachmentOption, AttachmentRailProps } from "./compositions/AttachmentRail";

export { WeaponFocusFrame } from "./compositions/WeaponFocusFrame";
export type { WeaponFocusFrameProps } from "./compositions/WeaponFocusFrame";

export { MetricProvenanceStrip } from "./compositions/MetricProvenanceStrip";
export type { MetricProvenanceStripProps } from "./compositions/MetricProvenanceStrip";

export { FOUNDATION_STATES, StateNotice } from "./compositions/StateNotice";
export type {
  FoundationState,
  NoticeState,
  StateNoticeProps,
} from "./compositions/StateNotice";

export { THEMES, DEFAULT_THEME, isTheme, THEME_INIT_SCRIPT } from "./theme";
export type { Theme } from "./theme";

export {
  SignInView,
  SignUpView,
  ResetPasswordView,
  AccountManagementView,
} from "./auth";
export type {
  SignInViewProps,
  SignUpViewProps,
  ResetPasswordViewProps,
  AccountManagementViewProps,
  ResetPasswordMode,
  SessionItem,
  LinkedAccountItem,
  AdminManagedUserItem,
} from "./auth";

export {
  PersistedPlayerSettings,
  FavoritePlayers,
  RecentPlayerHistory,
  SavedComparisonLibrary,
} from "./account";
export type {
  PersistedPlayerSettingsProps,
  FavoritePlayersProps,
  RecentPlayerHistoryProps,
  SavedComparisonLibraryProps,
} from "./account";

export { FavoritePlayerAction } from "./product";
export type { FavoritePlayerActionProps } from "./product";


