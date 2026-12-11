// Supported programmatic CLI engine facade. Keep filesystem mechanics and preflight helpers internal.
export {
  installSkills,
  prepareInstall,
  type InstallSkillsOptions,
  type InstalledPlacementReport,
  type InstallSkillsResult,
  type ProtectedTargetGroup,
} from "./features/install/index.ts";
export {
  inspectStatus,
  type InspectStatusResult,
  type StatusCounts,
  type StatusPlacementReport,
} from "./features/status/index.ts";
export {
  restoreSkills,
  type ProtectedRestoreGroup,
  type RestoredPlacementReport,
  type RestoreSkillsOptions,
  type RestoreSkillsResult,
} from "./features/restore/index.ts";
export {
  uninstallSkills,
  type ProtectedUninstallGroup,
  type UninstalledPlacementReport,
  type UninstallSkillsOptions,
  type UninstallSkillsResult,
} from "./features/uninstall/index.ts";
export {
  listBundledSkills,
  type BundledSkillListing,
  type CategorySkillGroup,
} from "./features/list/index.ts";
export { loadBundledCollection, readPackageMetadata, type PackageMetadata } from "./core/collection.ts";
export {
  listAgentTargets,
  type AgentTargetDefinition,
  type AgentTargetId,
  type InstallationScope,
  type MaintenanceScopeOptions,
  type PlacementTargetId,
  type TargetGroup,
} from "./core/targets/index.ts";
export {
  EngineError,
  InstallationCancelledError,
  TransactionRollbackError,
  type EngineErrorKind,
  type TransactionBackupRecord,
  type TransactionRollbackFailure,
} from "./core/errors.ts";
export type {
  InstallationManifest,
  InstallationPlacement,
  ManifestReadResult,
} from "./core/manifest/index.ts";
export type { PlacementClassification, PlacementStatusState } from "./core/reconciliation/index.ts";
export type { DiscoveredSkill, SkillEntry } from "./core/inventory/index.ts";
