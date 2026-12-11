import { EngineError } from "../../core/errors.ts";
import {
  inspectMaintenanceScope,
  type ClassifiedPlacement,
  type PlacementStatusState,
} from "../../core/reconciliation/index.ts";
import type { MaintenanceScopeOptions } from "../../core/targets/index.ts";
import type { InspectStatusResult, StatusPlacementReport } from "./types.ts";

function statusStateForClassified(classified: ClassifiedPlacement): PlacementStatusState {
  if (classified.classification === "clean") {
    return classified.outdated ? "outdated" : "clean";
  }
  if (classified.classification === "error") {
    throw new EngineError("operational", `Unable to determine status for "${classified.skillId}": ${classified.reason}`);
  }
  return classified.classification;
}

export function inspectStatus(options: MaintenanceScopeOptions): InspectStatusResult {
  const inspected = inspectMaintenanceScope(options);

  if (inspected.errors.length > 0) {
    const detail = inspected.errors.map((issue) => `${issue.path}: ${issue.message}`).join("; ");
    throw new EngineError("operational", `Status inspection failed: ${detail}`);
  }

  const reports: StatusPlacementReport[] = inspected.placements.map((item) => {
    const status = statusStateForClassified(item.classified);

    return {
      skillId: item.classified.skillId,
      category: item.classified.existingPlacement?.category ?? item.skill?.category ?? null,
      destinationDir: item.classified.destinationDir,
      skillsDir: item.targetGroup.manifestSkillsDir,
      status,
      agentTargets: item.classified.existingPlacement ? item.classified.existingPlacement.agentTargets : [],
      installedPackageVersion: item.classified.existingPlacement?.packageVersion ?? null,
      bundledPackageVersion: inspected.metadata.version,
      baselineDigest: item.classified.existingPlacement?.baselineDigest ?? null,
      observedDigest: item.classified.observedDigest,
      adoptable: item.classified.adoptable,
      reason: item.classified.reason,
      targetGroup: item.targetGroup,
    };
  });

  const byStatus = Object.groupBy(reports, (report) => report.status);
  return {
    scope: inspected.scopeContext.scope,
    packageName: inspected.metadata.name,
    packageVersion: inspected.metadata.version,
    metadataDir: inspected.scopeContext.metadataDir,
    manifestPath: inspected.scopeContext.manifestPath,
    manifestState: inspected.manifestState,
    targetGroups: inspected.scopeContext.targetGroups,
    placements: reports,
    counts: {
      clean: byStatus.clean?.length ?? 0,
      outdated: byStatus.outdated?.length ?? 0,
      edited: byStatus.edited?.length ?? 0,
      missing: byStatus.missing?.length ?? 0,
      unknown: byStatus.unknown?.length ?? 0,
    },
  };
}
