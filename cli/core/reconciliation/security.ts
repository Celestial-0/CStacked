import { lstatSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { CSTACKED_BACKUPS_DIRNAME } from "../constants.ts";
import { compareUtf8, errorCode } from "../inventory/index.ts";
import { canonicalPathForComparison, type ScopeContext } from "../targets/index.ts";
import { isPathStrictlyUnder, resolveTransactionStorageRoot } from "../transaction/index.ts";
import type { PreflightIssue, ScopeAncestorInspection } from "./types.ts";

function deepestCommonNonRootAncestor(a: string, b: string): string | null {
  const resolvedA = resolve(a);
  const resolvedB = resolve(b);
  const normalize = (value: string): string =>
    process.platform === "win32" || process.platform === "darwin" ? value.toLowerCase() : value;

  const ancestorsA: string[] = [];
  let cur = resolvedA;
  while (true) {
    ancestorsA.push(cur);
    const parent = dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  const setA = new Set(ancestorsA.map(normalize));

  let curB = resolvedB;
  while (true) {
    if (setA.has(normalize(curB))) {
      return dirname(curB) === curB ? null : curB;
    }
    const parent = dirname(curB);
    if (parent === curB) return null;
    curB = parent;
  }
}

export function inspectAncestorChain(
  rootDir: string,
  targetPath: string,
  options: { readonly includeRoot?: boolean } = {},
): PreflightIssue[] {
  const resolvedRoot = resolve(rootDir);
  const resolvedTarget = resolve(targetPath);
  const pathsToCheck: string[] = [];

  if (options.includeRoot) {
    pathsToCheck.push(resolvedRoot);
  }

  if (isPathStrictlyUnder(resolvedRoot, resolvedTarget)) {
    const rel = relative(resolvedRoot, resolvedTarget);
    const segments = rel.split(sep).filter((segment) => segment.length > 0 && segment !== ".");
    let current = resolvedRoot;
    for (const segment of segments) {
      current = join(current, segment);
      pathsToCheck.push(current);
    }
  } else if (resolvedRoot !== resolvedTarget) {
    pathsToCheck.push(resolvedTarget);
  }

  for (const segmentPath of pathsToCheck) {
    let stat;
    try {
      stat = lstatSync(segmentPath);
    } catch (error) {
      if (errorCode(error) === "ENOENT") {
        return [];
      }
      const detail = error instanceof Error ? error.message : String(error);
      return [
        {
          code: "unreadable-ancestor",
          path: segmentPath,
          message: `unable to inspect ancestor directory (${detail})`,
        },
      ];
    }

    if (stat.isSymbolicLink()) {
      return [
        {
          code: "symlink-ancestor",
          path: segmentPath,
          message: "ancestor path is a symlink or junction; refusing to follow linked ancestors",
        },
      ];
    }

    if (!stat.isDirectory()) {
      return [
        {
          code: "not-directory-ancestor",
          path: segmentPath,
          message: "ancestor path exists and is not a directory",
        },
      ];
    }

    try {
      readdirSync(segmentPath);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return [
        {
          code: "unreadable-ancestor",
          path: segmentPath,
          message: `unable to read ancestor directory (${detail})`,
        },
      ];
    }
  }

  return [];
}

export function resolveAncestorAnchor(
  targetPath: string,
  scopeContext: ScopeContext,
): { readonly rootDir: string; readonly includeRoot: boolean } {
  const resolvedTarget = resolve(targetPath);

  if (isPathStrictlyUnder(scopeContext.scopeAnchor, resolvedTarget)) {
    return { rootDir: scopeContext.scopeAnchor, includeRoot: false };
  }
  if (isPathStrictlyUnder(scopeContext.projectDir, resolvedTarget)) {
    return { rootDir: scopeContext.projectDir, includeRoot: false };
  }
  if (isPathStrictlyUnder(scopeContext.homeDir, resolvedTarget)) {
    return { rootDir: scopeContext.homeDir, includeRoot: false };
  }

  const candidates: string[] = [];
  const commonProject = deepestCommonNonRootAncestor(scopeContext.projectDir, resolvedTarget);
  if (commonProject && isPathStrictlyUnder(commonProject, resolvedTarget)) {
    candidates.push(commonProject);
  }
  const commonHome = deepestCommonNonRootAncestor(scopeContext.homeDir, resolvedTarget);
  if (commonHome && isPathStrictlyUnder(commonHome, resolvedTarget)) {
    candidates.push(commonHome);
  }
  const resolvedTmp = resolve(tmpdir());
  if (isPathStrictlyUnder(resolvedTmp, resolvedTarget)) {
    candidates.push(resolvedTmp);
  }

  if (candidates.length > 0) {
    const deepest = candidates.toSorted((a, b) => b.length - a.length || compareUtf8(a, b))[0]!;
    return { rootDir: deepest, includeRoot: false };
  }

  if (scopeContext.scope === "global" || scopeContext.scope === "custom") {
    const parent = dirname(resolvedTarget);
    if (parent !== resolvedTarget && dirname(parent) !== parent) {
      return { rootDir: parent, includeRoot: true };
    }
  }

  return { rootDir: resolvedTarget, includeRoot: true };
}

export function inspectMetadataAncestors(scopeContext: ScopeContext): PreflightIssue[] {
  const metadataAnchor = resolveAncestorAnchor(scopeContext.metadataDir, scopeContext);
  const issues: PreflightIssue[] = [
    ...inspectAncestorChain(metadataAnchor.rootDir, scopeContext.metadataDir, {
      includeRoot: metadataAnchor.includeRoot,
    }),
  ];
  if (issues.length === 0) {
    issues.push(
      ...inspectAncestorChain(scopeContext.metadataDir, join(scopeContext.metadataDir, CSTACKED_BACKUPS_DIRNAME), {
        includeRoot: false,
      }),
    );
  }
  return issues;
}

export function inspectScopeAncestors(scopeContext: ScopeContext): ScopeAncestorInspection {
  const seenIssueKeys = new Set<string>();
  const allIssues: PreflightIssue[] = [];

  const recordIssues = (items: readonly PreflightIssue[]): void => {
    for (const issue of items) {
      const key = `${issue.code}\0${issue.path}`;
      if (!seenIssueKeys.has(key)) {
        seenIssueKeys.add(key);
        allIssues.push(issue);
      }
    }
  };

  const metadataIssues = inspectMetadataAncestors(scopeContext);
  recordIssues(metadataIssues);

  const targetGroupIssues = new Map<string, readonly PreflightIssue[]>();
  for (const group of scopeContext.targetGroups) {
    const groupSeen = new Set<string>();
    const groupIssues: PreflightIssue[] = [];
    for (const observedDir of group.observedSkillsDirs) {
      const anchor = resolveAncestorAnchor(observedDir, scopeContext);
      const found = inspectAncestorChain(anchor.rootDir, observedDir, {
        includeRoot: anchor.includeRoot,
      });
      for (const issue of found) {
        const key = `${issue.code}\0${issue.path}`;
        if (!groupSeen.has(key)) {
          groupSeen.add(key);
          groupIssues.push(issue);
        }
      }
      recordIssues(found);
    }
    const storageRoot = resolveTransactionStorageRoot(group.physicalSkillsDir, scopeContext.metadataDir);
    if (canonicalPathForComparison(storageRoot) !== canonicalPathForComparison(scopeContext.metadataDir)) {
      const storageAnchor = resolveAncestorAnchor(storageRoot, scopeContext);
      const storageIssues: PreflightIssue[] = [
        ...inspectAncestorChain(storageAnchor.rootDir, storageRoot, {
          includeRoot: storageAnchor.includeRoot,
        }),
      ];
      if (storageIssues.length === 0) {
        storageIssues.push(
          ...inspectAncestorChain(storageRoot, join(storageRoot, CSTACKED_BACKUPS_DIRNAME), {
            includeRoot: false,
          }),
        );
      }
      for (const issue of storageIssues) {
        const key = `${issue.code}\0${issue.path}`;
        if (!groupSeen.has(key)) {
          groupSeen.add(key);
          groupIssues.push(issue);
        }
      }
      recordIssues(storageIssues);
    }
    if (groupIssues.length > 0) {
      targetGroupIssues.set(group.canonicalSkillsDir, groupIssues);
    }
  }

  return {
    issues: allIssues,
    metadataIssues,
    targetGroupIssues,
  };
}
