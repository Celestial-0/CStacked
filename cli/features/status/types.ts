import type { ManifestReadResult } from "../../core/manifest/index.ts";
import type { PlacementStatusState } from "../../core/reconciliation/index.ts";
import type { InstallationScope, PlacementTargetId, TargetGroup } from "../../core/targets/index.ts";

export interface StatusPlacementReport {
  readonly skillId: string;
  readonly category: string | null;
  readonly destinationDir: string;
  readonly skillsDir: string;
  readonly status: PlacementStatusState;
  readonly agentTargets: readonly PlacementTargetId[];
  readonly installedPackageVersion: string | null;
  readonly bundledPackageVersion: string;
  readonly baselineDigest: string | null;
  readonly observedDigest: string | null;
  readonly adoptable: boolean;
  readonly reason: string;
  readonly targetGroup: TargetGroup;
}

export interface StatusCounts {
  readonly clean: number;
  readonly outdated: number;
  readonly edited: number;
  readonly missing: number;
  readonly unknown: number;
}

export interface InspectStatusResult {
  readonly scope: InstallationScope;
  readonly packageName: string;
  readonly packageVersion: string;
  readonly metadataDir: string;
  readonly manifestPath: string;
  readonly manifestState: ManifestReadResult;
  readonly targetGroups: readonly TargetGroup[];
  readonly placements: readonly StatusPlacementReport[];
  readonly counts: StatusCounts;
}
