import { EngineError, assertNotCancelled, type TransactionBackupRecord } from "../../core/errors.ts";
import { SKILL_TREE_HASH_VERSION } from "../../core/inventory/index.ts";
import type { InstallationPlacement } from "../../core/manifest/index.ts";
import { authorizeProtectedGroups } from "../../core/reconciliation/index.ts";
import { commitPlacementUpdates, type SkillWriteOperation } from "../../core/transaction/index.ts";
import { preflightRestore, revalidateRestorePreflight } from "./plan.ts";
import type { RestoredPlacementReport, RestoreSkillsOptions, RestoreSkillsResult } from "./types.ts";

export async function restoreSkills(options: RestoreSkillsOptions): Promise<RestoreSkillsResult> {
  assertNotCancelled(options.signal);
  const initialPlan = preflightRestore(options);
  assertNotCancelled(options.signal);

  if (initialPlan.errors.length > 0) {
    const detail = initialPlan.errors.map((issue) => `${issue.path}: ${issue.message}`).join("; ");
    throw new EngineError("operational", `Restore preflight failed: ${detail}`);
  }

  if (initialPlan.blockedUnknownPlacements.length > 0) {
    const detail = initialPlan.blockedUnknownPlacements
      .map((item) => `${item.skillId} at "${item.destinationDir}" (${item.reason})`)
      .join("; ");
    throw new EngineError(
      "operational",
      `Cannot restore unknown (unmanaged) placement(s): ${detail}. Use "cstacked install" to adopt or replace unmanaged skills.`,
    );
  }

  const prompted = await authorizeProtectedGroups({
    protectedGroups: initialPlan.protectedGroups,
    force: options.force,
    confirmProtectedGroup: options.confirmProtectedGroup,
    signal: options.signal,
    requiredMessage: (summary) =>
      `Protected restore required for ${summary}. Confirm interactively or pass --force to replace edited skills.`,
    declinedMessage: "Protected restore was declined; no files were modified.",
  });

  assertNotCancelled(options.signal);
  const plan = prompted ? revalidateRestorePreflight(initialPlan, options) : initialPlan;
  assertNotCancelled(options.signal);

  const nowDate = options.now ? options.now() : new Date();
  const timestamp = nowDate.toISOString();
  const operations: SkillWriteOperation[] = [];
  const manifestUpdates: InstallationPlacement[] = [];
  const reports: RestoredPlacementReport[] = [];

  for (const item of plan.placements) {
    if (item.action === "skip-unknown") {
      continue;
    }
    if (item.action === "abort" || !item.existingPlacement) {
      throw new EngineError("operational", `Cannot execute aborted restore placement for "${item.skillId}".`);
    }

    if (item.action === "unchanged") {
      reports.push({
        skillId: item.skillId,
        category: item.existingPlacement.category,
        destinationDir: item.destinationDir,
        skillsDir: item.targetGroup.manifestSkillsDir,
        agentTargets: item.existingPlacement.agentTargets,
        baselineDigest: item.existingPlacement.baselineDigest,
        previousStatus: item.outdated ? "outdated" : "clean",
        action: "unchanged",
      });
      continue;
    }

    if (!item.skill || !item.sourceSkillDir || !item.sourceDigest) {
      throw new EngineError("operational", `Bundled source missing for skill "${item.skillId}".`);
    }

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

    manifestUpdates.push({
      skillId: item.skill.id,
      category: item.skill.category,
      skillsDir: item.targetGroup.manifestSkillsDir,
      baselineDigest: item.sourceDigest,
      hashVersion: SKILL_TREE_HASH_VERSION,
      packageName: plan.metadata.name,
      packageVersion: plan.metadata.version,
      agentTargets: item.existingPlacement.agentTargets,
      installedAt: timestamp,
    });

    reports.push({
      skillId: item.skill.id,
      category: item.skill.category,
      destinationDir: item.destinationDir,
      skillsDir: item.targetGroup.manifestSkillsDir,
      agentTargets: item.existingPlacement.agentTargets,
      baselineDigest: item.sourceDigest,
      previousStatus: item.classification === "edited" ? "edited" : "missing",
      action: "restored",
    });
  }

  const existingManifest = plan.manifestState.status === "ok" ? plan.manifestState.manifest : null;
  let committedManifest = existingManifest;
  let backups: readonly TransactionBackupRecord[] = [];
  let backupDirs: readonly string[] = [];

  if (manifestUpdates.length > 0 || operations.length > 0) {
    const txResult = commitPlacementUpdates(plan, manifestUpdates, operations, nowDate, options);
    committedManifest = txResult.manifest;
    backups = txResult.backups;
    backupDirs = txResult.backupDirs;
  }

  return {
    scope: plan.scopeContext.scope,
    packageName: plan.metadata.name,
    packageVersion: plan.metadata.version,
    metadataDir: plan.scopeContext.metadataDir,
    manifestPath: plan.scopeContext.manifestPath,
    targetGroups: plan.scopeContext.targetGroups,
    placements: reports,
    skippedUnknown: plan.unknownPlacements,
    manifest: committedManifest,
    backups,
    backupDirs,
  };
}
