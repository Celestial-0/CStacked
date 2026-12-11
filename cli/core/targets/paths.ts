import { realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { CSTACKED_METADATA_DIRNAME, INSTALLATION_MANIFEST_FILENAME } from "../constants.ts";
import { EngineError } from "../errors.ts";

export type InstallationScope = "project" | "global" | "custom";

function toPosixPath(value: string): string {
  return value.split(sep).join("/");
}

/**
 * Resolve the deepest existing ancestor through realpathSync so symlinked
 * parents (e.g. macOS /var -> /private/var or symlinked project roots)
 * compare identically even when leaf target directories do not exist yet.
 */
export function canonicalPathForComparison(targetPath: string): string {
  const absolute = resolve(targetPath);
  const trailingSegments: string[] = [];
  let cursor = absolute;

  while (true) {
    try {
      const real = realpathSync(cursor);
      const combined = trailingSegments.length > 0 ? join(real, ...trailingSegments.reverse()) : real;
      const normalized = resolve(combined);
      return process.platform === "win32" ? normalized.toLowerCase() : normalized;
    } catch {
      const parent = dirname(cursor);
      if (parent === cursor) {
        return process.platform === "win32" ? absolute.toLowerCase() : absolute;
      }
      trailingSegments.push(basename(cursor));
      cursor = parent;
    }
  }
}

export function pathsEqualOrOverlap(pathA: string, pathB: string): boolean {
  const canonA = canonicalPathForComparison(pathA);
  const canonB = canonicalPathForComparison(pathB);
  if (canonA === canonB) return true;
  const prefixA = canonA.endsWith(sep) ? canonA : `${canonA}${sep}`;
  const prefixB = canonB.endsWith(sep) ? canonB : `${canonB}${sep}`;
  return canonA.startsWith(prefixB) || canonB.startsWith(prefixA);
}

export function formatManifestSkillsDir(scopeAnchor: string, physicalSkillsDir: string): string {
  const rel = relative(resolve(scopeAnchor), resolve(physicalSkillsDir));
  if (rel === "") return ".";
  if (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`)) {
    return toPosixPath(rel);
  }
  return toPosixPath(resolve(physicalSkillsDir));
}

export function resolveMetadataDir(scope: InstallationScope, scopeAnchor: string): string {
  const resolvedAnchor = resolve(scopeAnchor);
  if (scope === "custom") {
    const parent = dirname(resolvedAnchor);
    if (parent === resolvedAnchor) {
      throw new EngineError("usage", `Custom destination directory cannot be a filesystem root: ${resolvedAnchor}`);
    }
    return join(parent, `.${basename(resolvedAnchor)}.cstacked`);
  }
  return join(resolvedAnchor, CSTACKED_METADATA_DIRNAME);
}

export function resolveManifestPath(scope: InstallationScope, scopeAnchor: string): string {
  return join(resolveMetadataDir(scope, scopeAnchor), INSTALLATION_MANIFEST_FILENAME);
}
