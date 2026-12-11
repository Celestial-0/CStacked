import { lstatSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadBundledCollection, readPackageMetadata, selectBundledSkills, type PackageMetadata } from "../collection.ts";
import { AGENT_TARGET_IDS } from "../constants.ts";
import { EngineError } from "../errors.ts";
import { compareUtf8, errorCode, inspectSkillTree, type DiscoveredSkill } from "../inventory/index.ts";
import {
  placementKey,
  readInstallationManifest,
  type InstallationManifest,
  type InstallationPlacement,
  type ManifestReadResult,
} from "../manifest/index.ts";
import {
  allGlobalProtectedRoots,
  canonicalPathForComparison,
  pathsEqualOrOverlap,
  resolveAgentSkillsDir,
  resolveScopeContext,
  type MaintenanceScopeOptions,
  type PlacementTargetId,
  type ScopeContext,
  type TargetGroup,
} from "../targets/index.ts";
import { classifyDestinationPlacement } from "./classify.ts";
import {
  inspectAncestorChain,
  inspectMetadataAncestors,
  inspectScopeAncestors,
  resolveAncestorAnchor,
} from "./security.ts";
import type {
  ObservedMaintenancePlacement,
  PreflightIssue,
} from "./types.ts";

export interface MaintenanceInspection {
  readonly scopeContext: ScopeContext;
  readonly metadata: PackageMetadata;
  readonly manifestState: ManifestReadResult;
  readonly existingManifest: InstallationManifest | null;
  readonly errors: readonly PreflightIssue[];
  readonly placements: readonly ObservedMaintenancePlacement[];
  readonly hasAgentFilter: boolean;
  readonly requestedAgentSet: ReadonlySet<PlacementTargetId>;
  readonly explicitSkillIds: ReadonlySet<string>;
}

function destinationExistsOrErrors(destinationDir: string): boolean {
  try {
    lstatSync(destinationDir);
    return true;
  } catch (error) {
    return errorCode(error) !== "ENOENT";
  }
}

export function inspectMaintenanceScope(options: MaintenanceScopeOptions): MaintenanceInspection {
  const metadata = readPackageMetadata(options.packageRoot);
  const allSkills = loadBundledCollection(options.packageRoot);
  const requestedSkillIds = options.skillIds ?? [];
  const requestedCategories = options.categories ?? [];
  const hasSkillFilter = requestedSkillIds.length > 0 || requestedCategories.length > 0;
  const selectedSkills = selectBundledSkills(allSkills, {
    skillIds: requestedSkillIds,
    categories: requestedCategories,
  });
  const selectedSkillIds = new Set(selectedSkills.map((skill) => skill.id));
  const bundledById = new Map<string, DiscoveredSkill>();
  for (const skill of allSkills) {
    bundledById.set(skill.id, skill);
  }
  const explicitSkillIds = new Set(requestedSkillIds);
  const requestedCategorySet = new Set(requestedCategories);

  const requestedAgents = options.agentTargets ?? [];
  const hasAgentFilter = options.scope !== "custom" && requestedAgents.length > 0;
  const requestedAgentSet = new Set<PlacementTargetId>(requestedAgents);

  const baseScopeContext = resolveScopeContext({
    scope: options.scope,
    projectDir: options.projectDir,
    homeDir: options.homeDir,
    customDir: options.customDir,
    env: options.env,
    agentTargets:
      options.scope === "custom" ? undefined : hasAgentFilter ? requestedAgents : AGENT_TARGET_IDS,
  });

  const env = options.env ?? (options.homeDir !== undefined ? {} : process.env);
  const errors: PreflightIssue[] = [];
  const initialMetadataIssues = inspectMetadataAncestors(baseScopeContext);

  let manifestState: ManifestReadResult = { status: "missing" };
  let existingManifest: InstallationManifest | null = null;

  if (initialMetadataIssues.length > 0) {
    manifestState = {
      status: "error",
      message: initialMetadataIssues.map((issue) => `${issue.path}: ${issue.message}`).join("; "),
    };
  } else {
    const manifestRead = readInstallationManifest(baseScopeContext.manifestPath, baseScopeContext.scope);
    manifestState = manifestRead;
    if (manifestRead.status === "error") {
      errors.push({
        code: "manifest-error",
        path: baseScopeContext.manifestPath,
        message: manifestRead.message,
      });
    } else if (manifestRead.status === "ok") {
      existingManifest = manifestRead.manifest;
    }
  }

  const allManifestByKey = new Map<string, InstallationPlacement>();
  const matchingManifestPlacements: InstallationPlacement[] = [];

  if (existingManifest) {
    for (const placement of existingManifest.placements) {
      const key = placementKey(baseScopeContext.scopeAnchor, placement.skillsDir, placement.skillId);
      allManifestByKey.set(key, placement);

      const agentMatches =
        !hasAgentFilter || placement.agentTargets.some((target) => requestedAgentSet.has(target));
      const skillMatches =
        !hasSkillFilter ||
        selectedSkillIds.has(placement.skillId) ||
        (requestedCategorySet.has(placement.category) && !bundledById.has(placement.skillId));

      if (agentMatches && skillMatches) {
        matchingManifestPlacements.push(placement);
      }
    }
  }

  const targetGroupByCanon = new Map<string, TargetGroup>();
  for (const group of baseScopeContext.targetGroups) {
    targetGroupByCanon.set(group.canonicalSkillsDir, group);
  }

  const globalProtectedRoots =
    baseScopeContext.scope === "project" || baseScopeContext.scope === "custom"
      ? allGlobalProtectedRoots(baseScopeContext.homeDir, env)
      : [];

  const collidedCanons = new Set<string>();
  for (const placement of matchingManifestPlacements) {
    const physicalSkillsDir = resolve(baseScopeContext.scopeAnchor, placement.skillsDir);
    const canonicalSkillsDir = canonicalPathForComparison(physicalSkillsDir);
    if (!targetGroupByCanon.has(canonicalSkillsDir)) {
      let collidesGlobal = false;
      if (baseScopeContext.scope === "project" || baseScopeContext.scope === "custom") {
        for (const globalRoot of globalProtectedRoots) {
          if (pathsEqualOrOverlap(physicalSkillsDir, globalRoot)) {
            collidesGlobal = true;
            errors.push({
              code: "manifest-error",
              path: physicalSkillsDir,
              message: `Installation manifest placement "${placement.skillId}" collides with global installation path "${globalRoot}"`,
            });
          }
        }
      }
      if (collidesGlobal) {
        collidedCanons.add(canonicalSkillsDir);
        continue;
      }
      targetGroupByCanon.set(canonicalSkillsDir, {
        physicalSkillsDir,
        canonicalSkillsDir,
        manifestSkillsDir: placement.skillsDir,
        agentTargets: placement.agentTargets,
        observedSkillsDirs: [physicalSkillsDir],
      });
    }
  }

  const allTargetGroups = Array.from(targetGroupByCanon.values()).toSorted((a, b) =>
    compareUtf8(a.manifestSkillsDir, b.manifestSkillsDir),
  );

  const ancestorInspection = inspectScopeAncestors({
    ...baseScopeContext,
    targetGroups: allTargetGroups,
  });

  const seenErrorKeys = new Set<string>(errors.map((issue) => `${issue.code}\0${issue.path}`));
  const recordUniqueError = (issue: PreflightIssue): void => {
    const key = `${issue.code}\0${issue.path}`;
    if (!seenErrorKeys.has(key)) {
      seenErrorKeys.add(key);
      errors.push(issue);
    }
  };

  for (const issue of ancestorInspection.metadataIssues) {
    recordUniqueError(issue);
  }

  const manifestCanonicalSkillsDirs = new Set<string>();
  if (existingManifest) {
    for (const placement of existingManifest.placements) {
      manifestCanonicalSkillsDirs.add(
        canonicalPathForComparison(resolve(baseScopeContext.scopeAnchor, placement.skillsDir)),
      );
    }
  }

  const universalCanonicalSkillsDir =
    baseScopeContext.scope === "custom"
      ? null
      : canonicalPathForComparison(
          resolveAgentSkillsDir(
            "universal",
            baseScopeContext.scope,
            baseScopeContext.projectDir,
            baseScopeContext.homeDir,
            env,
          ),
        );

  const skippedTargetGroupCanons = new Set<string>();
  for (const group of allTargetGroups) {
    const groupIssues = ancestorInspection.targetGroupIssues.get(group.canonicalSkillsDir) ?? [];
    if (groupIssues.length === 0) {
      continue;
    }
    const isStrictTargetGroup =
      baseScopeContext.scope === "custom" ||
      hasAgentFilter ||
      manifestCanonicalSkillsDirs.has(group.canonicalSkillsDir) ||
      (universalCanonicalSkillsDir !== null && group.canonicalSkillsDir === universalCanonicalSkillsDir);

    if (!isStrictTargetGroup && groupIssues.every((issue) => issue.code === "symlink-ancestor")) {
      skippedTargetGroupCanons.add(group.canonicalSkillsDir);
      continue;
    }
    for (const issue of groupIssues) {
      recordUniqueError(issue);
    }
  }

  if (!hasAgentFilter && existingManifest) {
    const checkedExtraCanons = new Set<string>();
    for (const placement of existingManifest.placements) {
      const physicalSkillsDir = resolve(baseScopeContext.scopeAnchor, placement.skillsDir);
      const canonicalSkillsDir = canonicalPathForComparison(physicalSkillsDir);
      if (
        targetGroupByCanon.has(canonicalSkillsDir) ||
        collidedCanons.has(canonicalSkillsDir) ||
        checkedExtraCanons.has(canonicalSkillsDir)
      ) {
        continue;
      }
      checkedExtraCanons.add(canonicalSkillsDir);
      const anchor = resolveAncestorAnchor(physicalSkillsDir, baseScopeContext);
      for (const issue of inspectAncestorChain(anchor.rootDir, physicalSkillsDir, { includeRoot: anchor.includeRoot })) {
        recordUniqueError(issue);
      }
    }
  }

  const scopeContext: ScopeContext = {
    ...baseScopeContext,
    targetGroups: allTargetGroups.filter((group) => !skippedTargetGroupCanons.has(group.canonicalSkillsDir)),
  };

  const sourceCache = new Map<string, { readonly sourceSkillDir: string; readonly digest: string }>();
  const getBundledSourceInfo = (
    skill: DiscoveredSkill,
  ): { readonly sourceSkillDir: string; readonly digest: string } => {
    const cached = sourceCache.get(skill.id);
    if (cached) return cached;
    const sourceSkillDir = join(options.packageRoot, ...skill.sourceRoot.split("/"));
    const inspectedSource = inspectSkillTree(sourceSkillDir);
    if (inspectedSource.status !== "ok") {
      throw new EngineError("operational", `Bundled skill "${skill.id}" at ${sourceSkillDir} is invalid or unreadable.`);
    }
    const info = { sourceSkillDir, digest: inspectedSource.digest };
    sourceCache.set(skill.id, info);
    return info;
  };

  const observed: ObservedMaintenancePlacement[] = [];
  const observedKeys = new Set<string>();

  // 1. Inspect every matching manifest-tracked placement.
  for (const placement of matchingManifestPlacements) {
    const physicalSkillsDir = resolve(scopeContext.scopeAnchor, placement.skillsDir);
    const canonicalSkillsDir = canonicalPathForComparison(physicalSkillsDir);
    if (collidedCanons.has(canonicalSkillsDir)) {
      continue;
    }
    const targetGroup = targetGroupByCanon.get(canonicalSkillsDir)!;
    const destinationDir = join(targetGroup.physicalSkillsDir, placement.skillId);
    const key = placementKey(scopeContext.scopeAnchor, targetGroup.manifestSkillsDir, placement.skillId);
    observedKeys.add(key);

    const bundledSkill = bundledById.get(placement.skillId) ?? null;
    const sourceInfo = bundledSkill ? getBundledSourceInfo(bundledSkill) : null;
    const groupAncestorIssues = ancestorInspection.targetGroupIssues.get(targetGroup.canonicalSkillsDir);

    if (groupAncestorIssues && groupAncestorIssues.length > 0) {
      observed.push({
        classified: {
          skillId: placement.skillId,
          destinationDir,
          classification: "error",
          existingPlacement: placement,
          observedDigest: null,
          observedTopologyOk: false,
          observedFingerprint: "error",
          matchesBundle: false,
          outdated: false,
          adoptable: false,
          protectedReplacement: false,
          reason: groupAncestorIssues.map((issue) => `${issue.path}: ${issue.message}`).join("; "),
          issues: groupAncestorIssues,
        },
        skill: bundledSkill,
        sourceSkillDir: sourceInfo ? sourceInfo.sourceSkillDir : null,
        sourceDigest: sourceInfo ? sourceInfo.digest : null,
        targetGroup,
      });
      continue;
    }

    const classified = classifyDestinationPlacement({
      skillId: placement.skillId,
      destinationDir,
      existingPlacement: placement,
      bundledDigest: sourceInfo ? sourceInfo.digest : undefined,
      bundledPackageVersion: metadata.version,
    });

    if (classified.issues.length > 0) {
      errors.push(...classified.issues);
    }

    observed.push({
      classified,
      skill: bundledSkill,
      sourceSkillDir: sourceInfo ? sourceInfo.sourceSkillDir : null,
      sourceDigest: sourceInfo ? sourceInfo.digest : null,
      targetGroup,
    });
  }

  // 2. Discover untracked (unknown) CStacked skill placements in inspected target roots.
  for (const targetGroup of baseScopeContext.targetGroups) {
    const groupAncestorIssues = ancestorInspection.targetGroupIssues.get(targetGroup.canonicalSkillsDir);
    if (groupAncestorIssues && groupAncestorIssues.length > 0) {
      continue;
    }

    for (const skill of selectedSkills) {
      const key = placementKey(scopeContext.scopeAnchor, targetGroup.manifestSkillsDir, skill.id);
      if (observedKeys.has(key) || allManifestByKey.has(key)) {
        continue;
      }

      const destinationDir = join(targetGroup.physicalSkillsDir, skill.id);
      if (!destinationExistsOrErrors(destinationDir)) {
        continue;
      }

      const sourceInfo = getBundledSourceInfo(skill);
      const classified = classifyDestinationPlacement({
        skillId: skill.id,
        destinationDir,
        existingPlacement: null,
        bundledDigest: sourceInfo.digest,
        bundledPackageVersion: metadata.version,
      });

      if (classified.issues.length > 0) {
        errors.push(...classified.issues);
      }

      observedKeys.add(key);
      observed.push({
        classified,
        skill,
        sourceSkillDir: sourceInfo.sourceSkillDir,
        sourceDigest: sourceInfo.digest,
        targetGroup,
      });
    }
  }

  return {
    scopeContext,
    metadata,
    manifestState,
    existingManifest,
    errors,
    placements: observed.toSorted(
      (a, b) =>
        compareUtf8(a.targetGroup.manifestSkillsDir, b.targetGroup.manifestSkillsDir) ||
        compareUtf8(a.classified.skillId, b.classified.skillId),
    ),
    hasAgentFilter,
    requestedAgentSet,
    explicitSkillIds,
  };
}
