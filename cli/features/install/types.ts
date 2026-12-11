import type { PackageMetadata } from "../../core/collection.ts";
import type { TransactionBackupRecord } from "../../core/errors.ts";
import type { DiscoveredSkill } from "../../core/inventory/index.ts";
import type { InstallationManifest, ManifestReadResult } from "../../core/manifest/index.ts";
import type { ClassifiedPlacement, PreflightIssue } from "../../core/reconciliation/index.ts";
import type {
  InstallationScope,
  PlacementTargetId,
  ScopeAndSelectionOptions,
  ScopeContext,
  TargetGroup,
} from "../../core/targets/index.ts";
import type { InstallTransactionHooks } from "../../core/transaction/index.ts";

export type PlannedInstallAction = "install" | "upgrade" | "adopt" | "replace" | "unchanged" | "abort";

export interface PreflightPlacement extends ClassifiedPlacement {
  readonly skill: DiscoveredSkill;
  readonly sourceSkillDir: string;
  readonly sourceDigest: string;
  readonly targetGroup: TargetGroup;
  readonly action: PlannedInstallAction;
  readonly needsDiskWrite: boolean;
}

export interface ProtectedTargetGroup {
  readonly targetGroup: TargetGroup;
  readonly placements: readonly PreflightPlacement[];
}

export interface PreflightInstallOptions extends ScopeAndSelectionOptions {}

export interface InstallPreflightPlan {
  readonly scopeContext: ScopeContext;
  readonly metadata: PackageMetadata;
  readonly selectedSkills: readonly DiscoveredSkill[];
  readonly manifestState: ManifestReadResult;
  readonly errors: readonly PreflightIssue[];
  readonly placements: readonly PreflightPlacement[];
  readonly protectedGroups: readonly ProtectedTargetGroup[];
}

export interface InstallSkillsOptions extends PreflightInstallOptions {
  readonly force?: boolean;
  readonly confirmProtectedGroup?: (group: ProtectedTargetGroup) => Promise<boolean> | boolean;
  readonly now?: () => Date;
  readonly signal?: AbortSignal;
  readonly transactionHooks?: InstallTransactionHooks;
}

export interface InstalledPlacementReport {
  readonly skillId: string;
  readonly category: string;
  readonly destinationDir: string;
  readonly skillsDir: string;
  readonly agentTargets: readonly PlacementTargetId[];
  readonly baselineDigest: string;
  readonly action: "installed" | "upgraded" | "adopted" | "replaced" | "unchanged";
}

export interface InstallSkillsResult {
  readonly scope: InstallationScope;
  readonly packageName: string;
  readonly packageVersion: string;
  readonly metadataDir: string;
  readonly manifestPath: string;
  readonly targetGroups: readonly TargetGroup[];
  readonly placements: readonly InstalledPlacementReport[];
  readonly manifest: InstallationManifest;
  readonly backups: readonly TransactionBackupRecord[];
  readonly backupDirs: readonly string[];
}
