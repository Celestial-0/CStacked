import { INSTALLATION_MANIFEST_SCHEMA_VERSION } from "../../core/constants.ts";
import { EngineError, assertNotCancelled, type TransactionBackupRecord } from "../../core/errors.ts";
import { SKILL_TREE_HASH_VERSION, compareUtf8 } from "../../core/inventory/index.ts";
import {
  manifestsSemanticallyEqual,
  placementKey,
  writeInstallationManifestAtomic,
  type InstallationManifest,
  type InstallationPlacement,
} from "../../core/manifest/index.ts";
import { authorizeProtectedGroups } from "../../core/reconciliation/index.ts";
import { executeSkillTransaction, type SkillRemoveOperation } from "../../core/transaction/index.ts";
import { preflightUninstall, revalidateUninstallPreflight } from "./plan.ts";
import type {
  UninstalledPlacementReport,
  UninstallPreflightPlacement,
  UninstallSkillsOptions,
  UninstallSkillsResult,
} from "./types.ts";

export async function uninstallSkills(options: UninstallSkillsOptions): Promise<UninstallSkillsResult> {
  assertNotCancelled(options.signal);
  const initialPlan = preflightUninstall(options);
  assertNotCancelled(options.signal);

  if (initialPlan.errors.length > 0) {
    const detail = initialPlan.errors.map((issue) => `${issue.path}: ${issue.message}`).join("; ");
    throw new EngineError("operational", `Uninstall preflight failed: ${detail}`);
  }

  const prompted = await authorizeProtectedGroups({
    protectedGroups: initialPlan.protectedGroups,
    force: options.force,
    confirmProtectedGroup: options.confirmProtectedGroup,
    signal: options.signal,
    requiredMessage: (summary) =>
      `Protected removal required for ${summary}. Confirm interactively or pass --force to remove.`,
    declinedMessage: "Protected removal was declined; no files were modified.",
  });

  assertNotCancelled(options.signal);
  const plan = prompted ? revalidateUninstallPreflight(initialPlan, options) : initialPlan;
  assertNotCancelled(options.signal);

  const nowDate = options.now ? options.now() : new Date();
  const timestamp = nowDate.toISOString();
  const operations: SkillRemoveOperation[] = [];
  const manifestActionsByKey = new Map<string, UninstallPreflightPlacement>();
  const reports: UninstalledPlacementReport[] = [];

  for (const item of plan.placements) {
    if (item.action === "abort") {
      throw new EngineError("operational", `Cannot execute aborted uninstall placement for "${item.skillId}".`);
    }

    if (item.needsDiskRemove) {
      operations.push({
        kind: "remove",
        skillId: item.skillId,
        destinationDir: item.destinationDir,
        physicalSkillsDir: item.targetGroup.physicalSkillsDir,
        manifestSkillsDir: item.targetGroup.manifestSkillsDir,
      });
    }

    if (item.existingPlacement !== null) {
      const key = placementKey(
        plan.scopeContext.scopeAnchor,
        item.existingPlacement.skillsDir,
        item.existingPlacement.skillId,
      );
      manifestActionsByKey.set(key, item);
    }

    reports.push({
      skillId: item.skillId,
      category: item.category,
      destinationDir: item.destinationDir,
      skillsDir: item.targetGroup.manifestSkillsDir,
      previousClassification: item.classification,
      removedAgentTargets: item.removedAgentTargets,
      remainingAgentTargets: item.remainingAgentTargets,
      action:
        item.action === "dissociate"
          ? "dissociated"
          : item.action === "prune-manifest"
            ? "pruned"
            : "removed",
    });
  }

  const existingManifest = plan.manifestState.status === "ok" ? plan.manifestState.manifest : null;
  let nextManifest: InstallationManifest | null = existingManifest;
  let needsManifestCommit = false;

  if (existingManifest !== null && manifestActionsByKey.size > 0) {
    const remainingPlacements: InstallationPlacement[] = [];
    for (const placement of existingManifest.placements) {
      const key = placementKey(plan.scopeContext.scopeAnchor, placement.skillsDir, placement.skillId);
      const planned = manifestActionsByKey.get(key);
      if (!planned) {
        remainingPlacements.push(placement);
        continue;
      }
      if (planned.action === "dissociate") {
        remainingPlacements.push({
          ...placement,
          agentTargets: planned.remainingAgentTargets.toSorted(compareUtf8),
        });
      }
    }

    nextManifest = {
      schemaVersion: INSTALLATION_MANIFEST_SCHEMA_VERSION,
      hashVersion: SKILL_TREE_HASH_VERSION,
      scope: plan.scopeContext.scope,
      updatedAt: timestamp,
      placements: remainingPlacements.toSorted(
        (a, b) => compareUtf8(a.skillsDir, b.skillsDir) || compareUtf8(a.skillId, b.skillId),
      ),
    };
    needsManifestCommit = !manifestsSemanticallyEqual(existingManifest, nextManifest);
  }

  let committedManifest = existingManifest;
  let backups: readonly TransactionBackupRecord[] = [];
  let backupDirs: readonly string[] = [];

  if (operations.length > 0 || needsManifestCommit) {
    const manifestToCommit = nextManifest;
    const txResult = executeSkillTransaction({
      metadataDir: plan.scopeContext.metadataDir,
      manifestPath: plan.scopeContext.manifestPath,
      operations,
      commitManifest:
        needsManifestCommit && manifestToCommit !== null
          ? () => {
              writeInstallationManifestAtomic(plan.scopeContext.manifestPath, manifestToCommit);
            }
          : undefined,
      now: () => nowDate,
      signal: options.signal,
      hooks: options.transactionHooks,
    });
    committedManifest = needsManifestCommit ? manifestToCommit : existingManifest;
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
    manifest: committedManifest,
    backups,
    backupDirs,
  };
}
