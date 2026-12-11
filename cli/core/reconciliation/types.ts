import type { DiscoveredSkill } from "../inventory/index.ts";
import type { InstallationPlacement } from "../manifest/index.ts";
import type { TargetGroup } from "../targets/index.ts";

export type PlacementClassification = "clean" | "edited" | "unknown" | "missing" | "error";

export type PlacementStatusState = "clean" | "outdated" | "edited" | "missing" | "unknown";

export type PreflightIssueCode =
  | "symlink-ancestor"
  | "not-directory-ancestor"
  | "unreadable-ancestor"
  | "manifest-error"
  | "unreadable-destination"
  | "unbundled-skill";

export interface PreflightIssue {
  readonly code: PreflightIssueCode;
  readonly path: string;
  readonly message: string;
}

export interface ScopeAncestorInspection {
  readonly issues: readonly PreflightIssue[];
  readonly metadataIssues: readonly PreflightIssue[];
  readonly targetGroupIssues: ReadonlyMap<string, readonly PreflightIssue[]>;
}

export interface ClassifyDestinationInput {
  readonly skillId: string;
  readonly destinationDir: string;
  readonly existingPlacement: InstallationPlacement | null;
  readonly bundledDigest?: string;
  readonly bundledPackageVersion?: string;
}

export interface ClassifiedPlacement {
  readonly skillId: string;
  readonly destinationDir: string;
  readonly classification: PlacementClassification;
  readonly existingPlacement: InstallationPlacement | null;
  readonly observedDigest: string | null;
  readonly observedTopologyOk: boolean;
  readonly observedFingerprint: string;
  readonly matchesBundle: boolean;
  readonly outdated: boolean;
  readonly adoptable: boolean;
  readonly protectedReplacement: boolean;
  readonly reason: string;
  readonly issues: readonly PreflightIssue[];
}

export interface ObservedMaintenancePlacement {
  readonly classified: ClassifiedPlacement;
  readonly skill: DiscoveredSkill | null;
  readonly sourceSkillDir: string | null;
  readonly sourceDigest: string | null;
  readonly targetGroup: TargetGroup;
}
