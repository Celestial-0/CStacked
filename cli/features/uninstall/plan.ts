import { compareUtf8 } from "../../core/inventory/index.ts";
import {
  assertPlacementsStable,
  assertPreflightStable,
  inspectMaintenanceScope,
} from "../../core/reconciliation/index.ts";
import type { MaintenanceScopeOptions } from "../../core/targets/index.ts";
import type {
  ProtectedUninstallGroup,
  UninstallPreflightPlacement,
  UninstallPreflightPlan,
} from "./types.ts";

export function preflightUninstall(options: MaintenanceScopeOptions): UninstallPreflightPlan {
  const inspected = inspectMaintenanceScope(options);
  const placements: UninstallPreflightPlacement[] = [];

  for (const item of inspected.placements) {
    const { classified, skill, targetGroup } = item;
    const category = classified.existingPlacement?.category ?? skill?.category ?? null;

    if (classified.classification === "error") {
      placements.push({
        ...classified,
        category,
        targetGroup,
        action: "abort",
        needsDiskRemove: false,
        removedAgentTargets: [],
        remainingAgentTargets: classified.existingPlacement ? classified.existingPlacement.agentTargets : [],
        protectedRemoval: false,
      });
      continue;
    }

    if (classified.existingPlacement !== null) {
      const existingTargets = classified.existingPlacement.agentTargets;
      const removedAgentTargets =
        options.scope === "custom" || !inspected.hasAgentFilter
          ? existingTargets
          : existingTargets.filter((target) => inspected.requestedAgentSet.has(target));
      const remainingAgentTargets =
        options.scope === "custom" || !inspected.hasAgentFilter
          ? []
          : existingTargets.filter((target) => !inspected.requestedAgentSet.has(target));

      if (remainingAgentTargets.length > 0) {
        placements.push({
          ...classified,
          category,
          targetGroup,
          action: "dissociate",
          needsDiskRemove: false,
          removedAgentTargets,
          remainingAgentTargets,
          protectedRemoval: false,
        });
        continue;
      }

      if (classified.classification === "missing") {
        placements.push({
          ...classified,
          category,
          targetGroup,
          action: "prune-manifest",
          needsDiskRemove: false,
          removedAgentTargets,
          remainingAgentTargets: [],
          protectedRemoval: false,
        });
        continue;
      }

      placements.push({
        ...classified,
        category,
        targetGroup,
        action: "remove",
        needsDiskRemove: true,
        removedAgentTargets,
        remainingAgentTargets: [],
        protectedRemoval: classified.classification === "edited",
      });
      continue;
    }

    // Untracked ("unknown") placement on disk — always protected against removal without --force or confirmation.
    placements.push({
      ...classified,
      category,
      targetGroup,
      action: "remove",
      needsDiskRemove: true,
      removedAgentTargets: [],
      remainingAgentTargets: [],
      protectedRemoval: true,
    });
  }

  const protectedGroups: ProtectedUninstallGroup[] = Array.from(
    Map.groupBy(
      placements.filter((placement) => placement.protectedRemoval),
      (placement) => placement.targetGroup.canonicalSkillsDir,
    ).values(),
    (groupPlacements) => ({
      targetGroup: groupPlacements[0]!.targetGroup,
      placements: groupPlacements,
    }),
  ).toSorted((a, b) => compareUtf8(a.targetGroup.manifestSkillsDir, b.targetGroup.manifestSkillsDir));

  return {
    scopeContext: inspected.scopeContext,
    metadata: inspected.metadata,
    manifestState: inspected.manifestState,
    errors: inspected.errors,
    placements,
    protectedGroups,
  };
}

function stringArraysEqual(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

export function revalidateUninstallPreflight(
  initialPlan: UninstallPreflightPlan,
  options: MaintenanceScopeOptions,
): UninstallPreflightPlan {
  const freshPlan = preflightUninstall(options);
  assertPreflightStable("Uninstall preflight", initialPlan, freshPlan);
  assertPlacementsStable(
    initialPlan.placements,
    freshPlan.placements,
    (initial, fresh) =>
      fresh.protectedRemoval === initial.protectedRemoval &&
      stringArraysEqual(fresh.removedAgentTargets, initial.removedAgentTargets) &&
      stringArraysEqual(fresh.remainingAgentTargets, initial.remainingAgentTargets),
  );
  return freshPlan;
}
