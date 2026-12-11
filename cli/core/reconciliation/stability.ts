import type { PackageMetadata } from "../collection.ts";
import { EngineError } from "../errors.ts";
import type { ManifestReadResult } from "../manifest/index.ts";
import type { ScopeContext, TargetGroup } from "../targets/index.ts";
import type { PlacementClassification, PreflightIssue } from "./types.ts";

interface PreflightState {
  readonly scopeContext: ScopeContext;
  readonly metadata: PackageMetadata;
  readonly manifestState: ManifestReadResult;
  readonly errors: readonly PreflightIssue[];
}

export interface StablePlacementIdentity {
  readonly skillId: string;
  readonly destinationDir: string;
  readonly classification: PlacementClassification;
  readonly observedFingerprint: string | null;
  readonly action: string;
  readonly targetGroup: Pick<TargetGroup, "canonicalSkillsDir">;
}

export function assertPreflightStable(label: string, initialPlan: PreflightState, freshPlan: PreflightState): void {
  if (freshPlan.errors.length > 0) {
    const detail = freshPlan.errors.map((issue) => `${issue.path}: ${issue.message}`).join("; ");
    throw new EngineError("operational", `${label} revalidation failed before writes began: ${detail}`);
  }

  if (
    initialPlan.metadata.name !== freshPlan.metadata.name ||
    initialPlan.metadata.version !== freshPlan.metadata.version
  ) {
    throw new EngineError(
      "operational",
      `Package metadata changed before writes began (${initialPlan.metadata.name}@${initialPlan.metadata.version} -> ${freshPlan.metadata.name}@${freshPlan.metadata.version}); aborting.`,
    );
  }

  if (
    initialPlan.manifestState.status !== freshPlan.manifestState.status ||
    (initialPlan.manifestState.status === "ok" &&
      freshPlan.manifestState.status === "ok" &&
      initialPlan.manifestState.rawDigest !== freshPlan.manifestState.rawDigest)
  ) {
    throw new EngineError(
      "operational",
      "Installation manifest changed before writes began; aborting to prevent conflicting updates.",
    );
  }

  if (
    initialPlan.scopeContext.targetGroups.length !== freshPlan.scopeContext.targetGroups.length ||
    initialPlan.scopeContext.targetGroups.some((group, index) => {
      const freshGroup = freshPlan.scopeContext.targetGroups[index];
      return (
        !freshGroup ||
        freshGroup.canonicalSkillsDir !== group.canonicalSkillsDir ||
        freshGroup.physicalSkillsDir !== group.physicalSkillsDir ||
        freshGroup.manifestSkillsDir !== group.manifestSkillsDir
      );
    })
  ) {
    throw new EngineError(
      "operational",
      "Target directory topology changed before writes began; aborting so concurrent changes cannot bypass protection.",
    );
  }
}

export function assertPlacementsStable<T extends StablePlacementIdentity>(
  initialPlacements: readonly T[],
  freshPlacements: readonly T[],
  isSamePlacement: (initial: T, fresh: T) => boolean,
  extraSetUnchanged = true,
): void {
  const freshByKey = new Map<string, T>();
  for (const placement of freshPlacements) {
    freshByKey.set(`${placement.targetGroup.canonicalSkillsDir}\0${placement.skillId}`, placement);
  }

  if (initialPlacements.length !== freshPlacements.length || !extraSetUnchanged) {
    throw new EngineError(
      "operational",
      "Selected placement set changed before writes began; aborting so concurrent changes cannot bypass protection.",
    );
  }

  for (const initial of initialPlacements) {
    const key = `${initial.targetGroup.canonicalSkillsDir}\0${initial.skillId}`;
    const fresh = freshByKey.get(key);
    if (
      !fresh ||
      fresh.destinationDir !== initial.destinationDir ||
      fresh.classification !== initial.classification ||
      fresh.observedFingerprint !== initial.observedFingerprint ||
      fresh.action !== initial.action ||
      !isSamePlacement(initial, fresh)
    ) {
      const freshStatus = fresh ? fresh.classification : "missing";
      throw new EngineError(
        "operational",
        `Target state changed before writes began for skill "${initial.skillId}" at "${initial.destinationDir}" (${initial.classification} -> ${freshStatus}); aborting so concurrent changes cannot bypass protection.`,
      );
    }
  }
}
