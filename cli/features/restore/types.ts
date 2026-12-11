import type { PackageMetadata } from "../../core/collection.ts";
import type { TransactionBackupRecord } from "../../core/errors.ts";
import type { DiscoveredSkill } from "../../core/inventory/index.ts";
import type { InstallationManifest, ManifestReadResult } from "../../core/manifest/index.ts";
import type { ClassifiedPlacement, PreflightIssue } from "../../core/reconciliation/index.ts";
import type {
  InstallationScope,
  MaintenanceScopeOptions,
  PlacementTargetId,
  ScopeContext,
  TargetGroup,
} from "../../core/targets/index.ts";
import type { InstallTransactionHooks } from "../../core/transaction/index.ts";

export type PlannedRestoreAction = "restore" | "unchanged" | "skip-unknown" | "abort";

export interface RestorePreflightPlacement extends ClassifiedPlacement {
  readonly skill: DiscoveredSkill | null;
  readonly sourceSkillDir: string | null;
  readonly sourceDigest: string | null;
  readonly targetGroup: TargetGroup;
  readonly action: PlannedRestoreAction;
  readonly needsDiskWrite: boolean;
}

export interface ProtectedRestoreGroup {
  readonly targetGroup: TargetGroup;
  readonly placements: readonly RestorePreflightPlacement[];
}

export interface RestorePreflightPlan {
  readonly scopeContext: ScopeContext;
  readonly metadata: PackageMetadata;
  readonly manifestState: ManifestReadResult;
  readonly errors: readonly PreflightIssue[];
  readonly placements: readonly RestorePreflightPlacement[];
  readonly protectedGroups: readonly ProtectedRestoreGroup[];
  readonly unknownPlacements: readonly RestorePreflightPlacement[];
  readonly blockedUnknownPlacements: readonly RestorePreflightPlacement[];
}

export interface RestoreSkillsOptions extends MaintenanceScopeOptions {
  readonly force?: boolean;
  readonly confirmProtectedGroup?: (group: ProtectedRestoreGroup) => Promise<boolean> | boolean;
  readonly now?: () => Date;
  readonly signal?: AbortSignal;
  readonly transactionHooks?: InstallTransactionHooks;
}

export interface RestoredPlacementReport {
  readonly skillId: string;
  readonly category: string;
  readonly destinationDir: string;
  readonly skillsDir: string;
  readonly agentTargets: readonly PlacementTargetId[];
  readonly baselineDigest: string;
  readonly previousStatus: "missing" | "edited" | "clean" | "outdated";
  readonly action: "restored" | "unchanged";
}

export interface RestoreSkillsResult {
  readonly scope: InstallationScope;
  readonly packageName: string;
  readonly packageVersion: string;
  readonly metadataDir: string;
  readonly manifestPath: string;
  readonly targetGroups: readonly TargetGroup[];
  readonly placements: readonly RestoredPlacementReport[];
  readonly skippedUnknown: readonly RestorePreflightPlacement[];
  readonly manifest: InstallationManifest | null;
  readonly backups: readonly TransactionBackupRecord[];
  readonly backupDirs: readonly string[];
}
