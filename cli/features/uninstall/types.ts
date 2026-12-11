import type { PackageMetadata } from "../../core/collection.ts";
import type { TransactionBackupRecord } from "../../core/errors.ts";
import type { InstallationManifest, ManifestReadResult } from "../../core/manifest/index.ts";
import type {
  ClassifiedPlacement,
  PlacementClassification,
  PreflightIssue,
} from "../../core/reconciliation/index.ts";
import type {
  InstallationScope,
  MaintenanceScopeOptions,
  PlacementTargetId,
  ScopeContext,
  TargetGroup,
} from "../../core/targets/index.ts";
import type { InstallTransactionHooks } from "../../core/transaction/index.ts";

export type PlannedUninstallAction = "remove" | "dissociate" | "prune-manifest" | "abort";

export interface UninstallPreflightPlacement extends ClassifiedPlacement {
  readonly category: string | null;
  readonly targetGroup: TargetGroup;
  readonly action: PlannedUninstallAction;
  readonly needsDiskRemove: boolean;
  readonly removedAgentTargets: readonly PlacementTargetId[];
  readonly remainingAgentTargets: readonly PlacementTargetId[];
  readonly protectedRemoval: boolean;
}

export interface ProtectedUninstallGroup {
  readonly targetGroup: TargetGroup;
  readonly placements: readonly UninstallPreflightPlacement[];
}

export interface UninstallPreflightPlan {
  readonly scopeContext: ScopeContext;
  readonly metadata: PackageMetadata;
  readonly manifestState: ManifestReadResult;
  readonly errors: readonly PreflightIssue[];
  readonly placements: readonly UninstallPreflightPlacement[];
  readonly protectedGroups: readonly ProtectedUninstallGroup[];
}

export interface UninstallSkillsOptions extends MaintenanceScopeOptions {
  readonly force?: boolean;
  readonly confirmProtectedGroup?: (group: ProtectedUninstallGroup) => Promise<boolean> | boolean;
  readonly now?: () => Date;
  readonly signal?: AbortSignal;
  readonly transactionHooks?: InstallTransactionHooks;
}

export interface UninstalledPlacementReport {
  readonly skillId: string;
  readonly category: string | null;
  readonly destinationDir: string;
  readonly skillsDir: string;
  readonly previousClassification: PlacementClassification;
  readonly removedAgentTargets: readonly PlacementTargetId[];
  readonly remainingAgentTargets: readonly PlacementTargetId[];
  readonly action: "removed" | "dissociated" | "pruned";
}

export interface UninstallSkillsResult {
  readonly scope: InstallationScope;
  readonly packageName: string;
  readonly packageVersion: string;
  readonly metadataDir: string;
  readonly manifestPath: string;
  readonly targetGroups: readonly TargetGroup[];
  readonly placements: readonly UninstalledPlacementReport[];
  readonly manifest: InstallationManifest | null;
  readonly backups: readonly TransactionBackupRecord[];
  readonly backupDirs: readonly string[];
}
