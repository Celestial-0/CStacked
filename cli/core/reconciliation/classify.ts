import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readlinkSync } from "node:fs";
import { join } from "node:path";
import {
  computeSkillTreeDigest,
  errorCode,
  inspectSkillTree,
  walkOrdinaryTree,
  type DigestTreeEntry,
} from "../inventory/index.ts";
import { compareSemVer } from "../manifest/index.ts";
import type { ClassifiedPlacement, ClassifyDestinationInput, PreflightIssue } from "./types.ts";

function sha256Text(value: string): string {
  return `sha256:${createHash("sha256").update(value, "utf8").digest("hex")}`;
}

function fingerprintNonOrdinaryDestination(destinationDir: string, issues: readonly { code: string; path: string; message: string }[]): {
  readonly ok: true;
  readonly fingerprint: string;
} | {
  readonly ok: false;
  readonly issues: readonly PreflightIssue[];
} {
  let rootStat;
  try {
    rootStat = lstatSync(destinationDir);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      issues: [
        {
          code: "unreadable-destination",
          path: destinationDir,
          message: `unable to inspect destination (${detail})`,
        },
      ],
    };
  }

  if (rootStat.isSymbolicLink()) {
    let target = "";
    try {
      target = readlinkSync(destinationDir);
    } catch (error) {
      target = `<unreadable-link:${errorCode(error) ?? "error"}>`;
    }
    return {
      ok: true,
      fingerprint: `symlink-root:${sha256Text(target)}`,
    };
  }

  if (rootStat.isFile()) {
    try {
      const bytes = readFileSync(destinationDir);
      return {
        ok: true,
        fingerprint: `file-root:sha256:${createHash("sha256").update(bytes).digest("hex")}`,
      };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        issues: [
          {
            code: "unreadable-destination",
            path: destinationDir,
            message: `unable to read existing file at destination (${detail})`,
          },
        ],
      };
    }
  }

  let ordinaryDigest = "none";
  if (rootStat.isDirectory()) {
    const walked = walkOrdinaryTree(destinationDir);
    const readErrors: PreflightIssue[] = [];
    const digestEntries: DigestTreeEntry[] = [];
    for (const entry of walked.entries) {
      if (entry.kind === "directory") {
        digestEntries.push({ kind: "directory", path: entry.path });
        continue;
      }
      const fullPath = join(destinationDir, ...entry.path.split("/"));
      try {
        digestEntries.push({ kind: "file", path: entry.path, bytes: readFileSync(fullPath) });
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        readErrors.push({
          code: "unreadable-destination",
          path: fullPath,
          message: `unable to read file (${detail})`,
        });
      }
    }
    if (readErrors.length > 0) {
      return { ok: false, issues: readErrors };
    }
    ordinaryDigest = computeSkillTreeDigest(digestEntries);
  }

  const issueSummary = issues
    .map((issue) => {
      if (issue.code === "symlink") {
        const entryPath = join(destinationDir, ...issue.path.split("/"));
        let linkTarget = "";
        try {
          linkTarget = readlinkSync(entryPath);
        } catch (error) {
          linkTarget = `<unreadable-link:${errorCode(error) ?? "error"}>`;
        }
        return `${issue.code}:${issue.path}:${linkTarget}`;
      }
      return `${issue.code}:${issue.path}`;
    })
    .join("\n");

  return {
    ok: true,
    fingerprint: `non-ordinary:${ordinaryDigest}:${sha256Text(issueSummary)}`,
  };
}

export function classifyDestinationPlacement(input: ClassifyDestinationInput): ClassifiedPlacement {
  const inspected = inspectSkillTree(input.destinationDir);

  if (inspected.status === "missing") {
    return {
      skillId: input.skillId,
      destinationDir: input.destinationDir,
      classification: "missing",
      existingPlacement: input.existingPlacement,
      observedDigest: null,
      observedTopologyOk: true,
      observedFingerprint: "missing",
      matchesBundle: false,
      outdated: false,
      adoptable: false,
      protectedReplacement: false,
      reason: input.existingPlacement
        ? "managed placement is missing on disk"
        : "destination does not exist",
      issues: [],
    };
  }

  if (inspected.status === "error") {
    const unreadableIssues = inspected.issues.filter((issue) => issue.code === "unreadable");
    if (unreadableIssues.length > 0) {
      const preflightIssues: PreflightIssue[] = unreadableIssues.map((issue) => ({
        code: "unreadable-destination",
        path: issue.path === "." ? input.destinationDir : join(input.destinationDir, ...issue.path.split("/")),
        message: issue.message,
      }));
      return {
        skillId: input.skillId,
        destinationDir: input.destinationDir,
        classification: "error",
        existingPlacement: input.existingPlacement,
        observedDigest: null,
        observedTopologyOk: false,
        observedFingerprint: "error",
        matchesBundle: false,
        outdated: false,
        adoptable: false,
        protectedReplacement: false,
        reason: preflightIssues.map((issue) => `${issue.path}: ${issue.message}`).join("; "),
        issues: preflightIssues,
      };
    }

    const fingerprinted = fingerprintNonOrdinaryDestination(input.destinationDir, inspected.issues);
    if (!fingerprinted.ok) {
      return {
        skillId: input.skillId,
        destinationDir: input.destinationDir,
        classification: "error",
        existingPlacement: input.existingPlacement,
        observedDigest: null,
        observedTopologyOk: false,
        observedFingerprint: "error",
        matchesBundle: false,
        outdated: false,
        adoptable: false,
        protectedReplacement: false,
        reason: fingerprinted.issues.map((issue) => `${issue.path}: ${issue.message}`).join("; "),
        issues: fingerprinted.issues,
      };
    }

    const topologyDetail = inspected.issues.map((issue) => `${issue.path} (${issue.code})`).join(", ");
    if (input.existingPlacement) {
      return {
        skillId: input.skillId,
        destinationDir: input.destinationDir,
        classification: "edited",
        existingPlacement: input.existingPlacement,
        observedDigest: null,
        observedTopologyOk: false,
        observedFingerprint: fingerprinted.fingerprint,
        matchesBundle: false,
        outdated: false,
        adoptable: false,
        protectedReplacement: true,
        reason: `destination topology differs from recorded Installation baseline: ${topologyDetail}`,
        issues: [],
      };
    }

    return {
      skillId: input.skillId,
      destinationDir: input.destinationDir,
      classification: "unknown",
      existingPlacement: null,
      observedDigest: null,
      observedTopologyOk: false,
      observedFingerprint: fingerprinted.fingerprint,
      matchesBundle: false,
      outdated: false,
      adoptable: false,
      protectedReplacement: true,
      reason: `existing non-ordinary entry has no recorded Installation baseline: ${topologyDetail}`,
      issues: [],
    };
  }

  const observedDigest = inspected.digest;
  const matchesBundle = input.bundledDigest !== undefined && observedDigest === input.bundledDigest;

  if (input.existingPlacement) {
    if (observedDigest === input.existingPlacement.baselineDigest) {
      const digestDiffers = input.bundledDigest !== undefined && !matchesBundle;
      const versionCmp =
        input.bundledPackageVersion !== undefined
          ? compareSemVer(input.existingPlacement.packageVersion, input.bundledPackageVersion)
          : null;
      const isStrictUpgrade = versionCmp !== null && versionCmp < 0;
      const isStrictDowngrade = versionCmp !== null && versionCmp > 0;
      const isSameVersion =
        input.bundledPackageVersion === undefined ||
        versionCmp === 0 ||
        (versionCmp === null && input.existingPlacement.packageVersion === input.bundledPackageVersion);
      const isUncomparableVersion =
        input.bundledPackageVersion !== undefined &&
        versionCmp === null &&
        input.existingPlacement.packageVersion !== input.bundledPackageVersion;

      const outdated = isStrictUpgrade || (isSameVersion && digestDiffers);
      const protectedReplacement = (isStrictDowngrade || isUncomparableVersion) && digestDiffers;

      let reason: string;
      if (protectedReplacement) {
        reason = isStrictDowngrade
          ? `matches recorded Installation baseline (${input.existingPlacement.packageVersion}), which is newer than bundled ${input.bundledPackageVersion}; downgrade requires confirmation or --force`
          : `matches recorded Installation baseline (${input.existingPlacement.packageVersion}), which cannot be compared against bundled ${input.bundledPackageVersion}; replacement requires confirmation or --force`;
      } else if (outdated) {
        reason = `matches recorded Installation baseline (${input.existingPlacement.packageVersion}); ready to upgrade`;
      } else {
        reason = "matches recorded Installation baseline";
      }

      return {
        skillId: input.skillId,
        destinationDir: input.destinationDir,
        classification: "clean",
        existingPlacement: input.existingPlacement,
        observedDigest,
        observedTopologyOk: true,
        observedFingerprint: `tree:${observedDigest}`,
        matchesBundle,
        outdated,
        adoptable: false,
        protectedReplacement,
        reason,
        issues: [],
      };
    }

    return {
      skillId: input.skillId,
      destinationDir: input.destinationDir,
      classification: "edited",
      existingPlacement: input.existingPlacement,
      observedDigest,
      observedTopologyOk: true,
      observedFingerprint: `tree:${observedDigest}`,
      matchesBundle,
      outdated: false,
      adoptable: false,
      protectedReplacement: true,
      reason: matchesBundle
        ? "observed tree matches incoming bundle but differs from recorded Installation baseline"
        : "observed tree differs from recorded Installation baseline",
      issues: [],
    };
  }

  const adoptable = matchesBundle;
  return {
    skillId: input.skillId,
    destinationDir: input.destinationDir,
    classification: "unknown",
    existingPlacement: null,
    observedDigest,
    observedTopologyOk: true,
    observedFingerprint: `tree:${observedDigest}`,
    matchesBundle,
    outdated: false,
    adoptable,
    protectedReplacement: !adoptable,
    reason: adoptable
      ? "exact complete-tree match with bundled collection; eligible for safe adoption"
      : "existing content has no recorded Installation baseline",
    issues: [],
  };
}
