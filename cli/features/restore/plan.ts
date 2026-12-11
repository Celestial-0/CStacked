import { compareUtf8 } from "../../core/inventory/index.ts";
import {
  assertPlacementsStable,
  assertPreflightStable,
  inspectMaintenanceScope,
  type PreflightIssue,
} from "../../core/reconciliation/index.ts";
import type { MaintenanceScopeOptions } from "../../core/targets/index.ts";
import type {
  PlannedRestoreAction,
  ProtectedRestoreGroup,
  RestorePreflightPlacement,
  RestorePreflightPlan,
} from "./types.ts";

export function preflightRestore(options: MaintenanceScopeOptions): RestorePreflightPlan {
  const inspected = inspectMaintenanceScope(options);
  const errors: PreflightIssue[] = [...inspected.errors];
  const placements: RestorePreflightPlacement[] = [];
  const unknownPlacements: RestorePreflightPlacement[] = [];
  const managedSkillIds = new Set<string>();

  for (const item of inspected.placements) {
    const { classified, skill, sourceSkillDir, sourceDigest, targetGroup } = item;

    if (classified.existingPlacement === null) {
      const action: PlannedRestoreAction = classified.classification === "error" ? "abort" : "skip-unknown";
      const placement: RestorePreflightPlacement = {
        ...classified,
        skill,
        sourceSkillDir,
        sourceDigest,
        targetGroup,
        action,
        needsDiskWrite: false,
        protectedReplacement: false,
      };
      placements.push(placement);
      if (action === "skip-unknown") {
        unknownPlacements.push(placement);
      }
      continue;
    }

    managedSkillIds.add(classified.skillId);

    if (classified.classification === "error") {
      placements.push({
        ...classified,
        skill,
        sourceSkillDir,
        sourceDigest,
        targetGroup,
        action: "abort",
        needsDiskWrite: false,
      });
      continue;
    }

    if (classified.classification === "clean") {
      placements.push({
        ...classified,
        skill,
        sourceSkillDir,
        sourceDigest,
        targetGroup,
        action: "unchanged",
        needsDiskWrite: false,
      });
      continue;
    }

    // Managed placement is either "missing" or "edited" and needs restoration to the bundled version.
    if (!skill || !sourceSkillDir || !sourceDigest) {
      const issue: PreflightIssue = {
        code: "unbundled-skill",
        path: classified.destinationDir,
        message: `managed skill "${classified.skillId}" is not bundled in ${inspected.metadata.name}@${inspected.metadata.version} and cannot be restored`,
      };
      errors.push(issue);
      placements.push({
        ...classified,
        skill,
        sourceSkillDir,
        sourceDigest,
        targetGroup,
        action: "abort",
        needsDiskWrite: false,
        issues: [...classified.issues, issue],
      });
      continue;
    }

    const isEdited = classified.classification === "edited";
    const needsDiskWrite = isEdited ? !(classified.observedTopologyOk && classified.matchesBundle) : true;
    placements.push({
      ...classified,
      skill,
      sourceSkillDir,
      sourceDigest,
      targetGroup,
      action: "restore",
      needsDiskWrite,
      protectedReplacement: isEdited,
    });
  }

  const protectedGroups: ProtectedRestoreGroup[] = Array.from(
    Map.groupBy(
      placements.filter((placement) => placement.protectedReplacement),
      (placement) => placement.targetGroup.canonicalSkillsDir,
    ).values(),
    (groupPlacements) => ({
      targetGroup: groupPlacements[0]!.targetGroup,
      placements: groupPlacements,
    }),
  ).toSorted((a, b) => compareUtf8(a.targetGroup.manifestSkillsDir, b.targetGroup.manifestSkillsDir));

  const blockedUnknownPlacements =
    managedSkillIds.size === 0
      ? unknownPlacements
      : unknownPlacements.filter(
          (item) => inspected.explicitSkillIds.has(item.skillId) && !managedSkillIds.has(item.skillId),
        );

  return {
    scopeContext: inspected.scopeContext,
    metadata: inspected.metadata,
    manifestState: inspected.manifestState,
    errors,
    placements,
    protectedGroups,
    unknownPlacements,
    blockedUnknownPlacements,
  };
}

export function revalidateRestorePreflight(
  initialPlan: RestorePreflightPlan,
  options: MaintenanceScopeOptions,
): RestorePreflightPlan {
  const freshPlan = preflightRestore(options);
  assertPreflightStable("Restore preflight", initialPlan, freshPlan);
  assertPlacementsStable(
    initialPlan.placements,
    freshPlan.placements,
    (initial, fresh) =>
      fresh.protectedReplacement === initial.protectedReplacement &&
      fresh.sourceDigest === initial.sourceDigest,
    initialPlan.blockedUnknownPlacements.length === freshPlan.blockedUnknownPlacements.length,
  );
  return freshPlan;
}
