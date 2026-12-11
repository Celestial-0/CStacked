import { loadBundledCollection, readPackageMetadata, selectBundledSkills } from "../../core/collection.ts";
import { EngineError, assertNotCancelled } from "../../core/errors.ts";
import { SKILL_TREE_HASH_VERSION } from "../../core/inventory/index.ts";
import { compareSemVer, type InstallationPlacement } from "../../core/manifest/index.ts";
import { authorizeProtectedGroups } from "../../core/reconciliation/index.ts";
import { assertProjectScopeDistinctFromGlobal } from "../../core/targets/index.ts";
import { commitPlacementUpdates, type SkillWriteOperation } from "../../core/transaction/index.ts";
import { preflightInstall, revalidateInstallPreflight } from "./plan.ts";
import type {
  InstallSkillsOptions,
  InstallSkillsResult,
  InstalledPlacementReport,
  PlannedInstallAction,
} from "./types.ts";

// Validate the selection and project scope before the CLI asks for agent targets.
export function prepareInstall(options: InstallSkillsOptions): void {
  assertNotCancelled(options.signal);
  readPackageMetadata(options.packageRoot);
  selectBundledSkills(loadBundledCollection(options.packageRoot), options);
  if (options.scope === "project") {
    assertProjectScopeDistinctFromGlobal(options);
  }
}

function reportActionForPlan(action: PlannedInstallAction): InstalledPlacementReport["action"] {
  switch (action) {
    case "install":
      return "installed";
    case "upgrade":
      return "upgraded";
    case "adopt":
      return "adopted";
    case "replace":
      return "replaced";
    case "unchanged":
      return "unchanged";
    case "abort":
      throw new EngineError("operational", "Cannot execute an aborted placement plan.");
  }
}

export async function installSkills(options: InstallSkillsOptions): Promise<InstallSkillsResult> {
  assertNotCancelled(options.signal);
  const initialPlan = preflightInstall(options);
  assertNotCancelled(options.signal);

  if (initialPlan.errors.length > 0) {
    const detail = initialPlan.errors.map((issue) => `${issue.path}: ${issue.message}`).join("; ");
    throw new EngineError("operational", `Preflight failed: ${detail}`);
  }

  const prompted = await authorizeProtectedGroups({
    protectedGroups: initialPlan.protectedGroups,
    force: options.force,
    confirmProtectedGroup: options.confirmProtectedGroup,
    signal: options.signal,
    requiredMessage: (summary) =>
      `Protected replacement required for ${summary}. Confirm interactively or pass --force to replace.`,
    declinedMessage: "Protected replacement was declined; no files were modified.",
  });

  assertNotCancelled(options.signal);
  const plan = prompted ? revalidateInstallPreflight(initialPlan, options) : initialPlan;
  assertNotCancelled(options.signal);

  const nowDate = options.now ? options.now() : new Date();
  const timestamp = nowDate.toISOString();
  const operations: SkillWriteOperation[] = [];
  const manifestUpdates: InstallationPlacement[] = [];
  const reports: InstalledPlacementReport[] = [];

  for (const item of plan.placements) {
    if (item.needsDiskWrite) {
      operations.push({
        kind: "write",
        skillId: item.skill.id,
        sourceSkillDir: item.sourceSkillDir,
        skill: item.skill,
        expectedDigest: item.sourceDigest,
        destinationDir: item.destinationDir,
        physicalSkillsDir: item.targetGroup.physicalSkillsDir,
        manifestSkillsDir: item.targetGroup.manifestSkillsDir,
        expectExisting: item.classification !== "missing",
      });
    }

    const preserveNewerUnchangedVersion =
      item.action === "unchanged" &&
      item.existingPlacement !== null &&
      item.existingPlacement.packageName === plan.metadata.name &&
      (compareSemVer(item.existingPlacement.packageVersion, plan.metadata.version) ?? 0) > 0;
    const effectivePackageVersion = preserveNewerUnchangedVersion
      ? item.existingPlacement!.packageVersion
      : plan.metadata.version;
    const installedAt =
      item.action === "unchanged" &&
      item.existingPlacement !== null &&
      item.existingPlacement.packageName === plan.metadata.name &&
      item.existingPlacement.packageVersion === effectivePackageVersion &&
      item.existingPlacement.category === item.skill.category
        ? item.existingPlacement.installedAt
        : timestamp;

    manifestUpdates.push({
      skillId: item.skill.id,
      category: item.skill.category,
      skillsDir: item.targetGroup.manifestSkillsDir,
      baselineDigest: item.sourceDigest,
      hashVersion: SKILL_TREE_HASH_VERSION,
      packageName: plan.metadata.name,
      packageVersion: effectivePackageVersion,
      agentTargets: item.targetGroup.agentTargets,
      installedAt,
    });

    reports.push({
      skillId: item.skill.id,
      category: item.skill.category,
      destinationDir: item.destinationDir,
      skillsDir: item.targetGroup.manifestSkillsDir,
      agentTargets: item.targetGroup.agentTargets,
      baselineDigest: item.sourceDigest,
      action: reportActionForPlan(item.action),
    });
  }

  const txResult = commitPlacementUpdates(plan, manifestUpdates, operations, nowDate, options);

  return {
    scope: plan.scopeContext.scope,
    packageName: plan.metadata.name,
    packageVersion: plan.metadata.version,
    metadataDir: plan.scopeContext.metadataDir,
    manifestPath: plan.scopeContext.manifestPath,
    targetGroups: plan.scopeContext.targetGroups,
    placements: reports,
    manifest: txResult.manifest,
    backups: txResult.backups,
    backupDirs: txResult.backupDirs,
  };
}
