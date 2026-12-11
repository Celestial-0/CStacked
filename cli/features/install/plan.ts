import { join } from "node:path";
import { loadBundledCollection, readPackageMetadata, selectBundledSkills } from "../../core/collection.ts";
import { EngineError } from "../../core/errors.ts";
import { inspectSkillTree } from "../../core/inventory/index.ts";
import {
  placementKey,
  readInstallationManifest,
  type InstallationManifest,
  type InstallationPlacement,
  type ManifestReadResult,
} from "../../core/manifest/index.ts";
import {
  assertPlacementsStable,
  assertPreflightStable,
  classifyDestinationPlacement,
  inspectScopeAncestors,
  type PreflightIssue,
} from "../../core/reconciliation/index.ts";
import { resolveScopeContext } from "../../core/targets/index.ts";
import type {
  InstallPreflightPlan,
  PlannedInstallAction,
  PreflightInstallOptions,
  PreflightPlacement,
  ProtectedTargetGroup,
} from "./types.ts";

export function preflightInstall(options: PreflightInstallOptions): InstallPreflightPlan {
  const metadata = readPackageMetadata(options.packageRoot);
  const allSkills = loadBundledCollection(options.packageRoot);
  const selectedSkills = selectBundledSkills(allSkills, {
    skillIds: options.skillIds,
    categories: options.categories,
  });

  const scopeContext = resolveScopeContext({
    scope: options.scope,
    projectDir: options.projectDir,
    homeDir: options.homeDir,
    customDir: options.customDir,
    env: options.env,
    agentTargets: options.agentTargets,
  });

  const errors: PreflightIssue[] = [];
  const ancestorInspection = inspectScopeAncestors(scopeContext);
  errors.push(...ancestorInspection.issues);

  let manifestState: ManifestReadResult = { status: "missing" };
  let existingManifest: InstallationManifest | null = null;

  if (ancestorInspection.metadataIssues.length > 0) {
    manifestState = {
      status: "error",
      message: ancestorInspection.metadataIssues.map((issue) => `${issue.path}: ${issue.message}`).join("; "),
    };
  } else {
    const manifestRead = readInstallationManifest(scopeContext.manifestPath, scopeContext.scope);
    manifestState = manifestRead;
    if (manifestRead.status === "error") {
      errors.push({
        code: "manifest-error",
        path: scopeContext.manifestPath,
        message: manifestRead.message,
      });
    } else if (manifestRead.status === "ok") {
      existingManifest = manifestRead.manifest;
    }
  }

  const existingByKey = new Map<string, InstallationPlacement>();
  if (existingManifest) {
    for (const placement of existingManifest.placements) {
      existingByKey.set(
        placementKey(scopeContext.scopeAnchor, placement.skillsDir, placement.skillId),
        placement,
      );
    }
  }

  const sourceDigests = new Map<string, { sourceSkillDir: string; digest: string }>();
  for (const skill of selectedSkills) {
    const sourceSkillDir = join(options.packageRoot, ...skill.sourceRoot.split("/"));
    const inspectedSource = inspectSkillTree(sourceSkillDir);
    if (inspectedSource.status !== "ok") {
      throw new EngineError("operational", `Bundled skill "${skill.id}" at ${sourceSkillDir} is invalid or unreadable.`);
    }
    sourceDigests.set(skill.id, { sourceSkillDir, digest: inspectedSource.digest });
  }

  const placements: PreflightPlacement[] = [];
  const protectedGroups: ProtectedTargetGroup[] = [];

  for (const targetGroup of scopeContext.targetGroups) {
    const groupProtected: PreflightPlacement[] = [];
    const groupAncestorIssues = ancestorInspection.targetGroupIssues.get(targetGroup.canonicalSkillsDir);

    for (const skill of selectedSkills) {
      const sourceInfo = sourceDigests.get(skill.id)!;
      const destinationDir = join(targetGroup.physicalSkillsDir, skill.id);
      const existing = existingByKey.get(
        placementKey(scopeContext.scopeAnchor, targetGroup.manifestSkillsDir, skill.id),
      ) ?? null;

      if (groupAncestorIssues && groupAncestorIssues.length > 0) {
        placements.push({
          skillId: skill.id,
          destinationDir,
          classification: "error",
          existingPlacement: existing,
          observedDigest: null,
          observedTopologyOk: false,
          observedFingerprint: "error",
          matchesBundle: false,
          outdated: false,
          adoptable: false,
          protectedReplacement: false,
          reason: groupAncestorIssues.map((issue) => `${issue.path}: ${issue.message}`).join("; "),
          issues: groupAncestorIssues,
          skill,
          sourceSkillDir: sourceInfo.sourceSkillDir,
          sourceDigest: sourceInfo.digest,
          targetGroup,
          action: "abort",
          needsDiskWrite: false,
        });
        continue;
      }

      const classified = classifyDestinationPlacement({
        skillId: skill.id,
        destinationDir,
        existingPlacement: existing,
        bundledDigest: sourceInfo.digest,
        bundledPackageVersion: metadata.version,
      });

      if (classified.issues.length > 0) {
        errors.push(...classified.issues);
      }

      let action: PlannedInstallAction;
      let needsDiskWrite: boolean;
      if (classified.classification === "error") {
        action = "abort";
        needsDiskWrite = false;
      } else if (classified.classification === "missing") {
        action = "install";
        needsDiskWrite = true;
      } else if (classified.classification === "clean") {
        if (classified.protectedReplacement) {
          action = "replace";
          needsDiskWrite = !classified.matchesBundle;
        } else if (classified.matchesBundle) {
          action = "unchanged";
          needsDiskWrite = false;
        } else {
          action = "upgrade";
          needsDiskWrite = true;
        }
      } else if (classified.adoptable) {
        action = "adopt";
        needsDiskWrite = false;
      } else {
        action = "replace";
        needsDiskWrite = !(classified.observedTopologyOk && classified.matchesBundle);
      }

      const preflightPlacement: PreflightPlacement = {
        ...classified,
        skill,
        sourceSkillDir: sourceInfo.sourceSkillDir,
        sourceDigest: sourceInfo.digest,
        targetGroup,
        action,
        needsDiskWrite,
      };
      placements.push(preflightPlacement);
      if (preflightPlacement.protectedReplacement) {
        groupProtected.push(preflightPlacement);
      }
    }

    if (groupProtected.length > 0) {
      protectedGroups.push({
        targetGroup,
        placements: groupProtected,
      });
    }
  }

  return {
    scopeContext,
    metadata,
    selectedSkills,
    manifestState,
    errors,
    placements,
    protectedGroups,
  };
}

export function revalidateInstallPreflight(
  initialPlan: InstallPreflightPlan,
  options: PreflightInstallOptions,
): InstallPreflightPlan {
  const freshPlan = preflightInstall(options);
  assertPreflightStable("Preflight", initialPlan, freshPlan);
  assertPlacementsStable(
    initialPlan.placements,
    freshPlan.placements,
    (initial, fresh) =>
      fresh.protectedReplacement === initial.protectedReplacement &&
      fresh.adoptable === initial.adoptable &&
      fresh.sourceDigest === initial.sourceDigest,
  );
  return freshPlan;
}
