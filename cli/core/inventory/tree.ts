import { lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  compareUtf8,
  errorCode,
  errorDetail,
  type OrdinaryTreeEntry,
  type TreeIssue,
  type WalkOrdinaryTreeOptions,
  type WalkOrdinaryTreeResult,
} from "./types.ts";

export function walkOrdinaryTree(
  rootDirectory: string,
  options: WalkOrdinaryTreeOptions = {},
): WalkOrdinaryTreeResult {
  const skipNames = options.skipNames;
  let rootStat;
  try {
    rootStat = lstatSync(rootDirectory);
  } catch (error) {
    const code = errorCode(error);
    const issue: TreeIssue =
      code === "ENOENT"
        ? { code: "missing-root", path: ".", message: "directory does not exist" }
        : { code: "unreadable", path: ".", message: `unable to inspect directory (${errorDetail(error)})` };
    return { ok: false, validRoot: false, entries: [], files: [], directories: [], issues: [issue] };
  }

  if (rootStat.isSymbolicLink()) {
    return {
      ok: false,
      validRoot: false,
      entries: [],
      files: [],
      directories: [],
      issues: [{ code: "symlink-root", path: ".", message: "links are not portable package files; materialize ordinary files" }],
    };
  }

  if (!rootStat.isDirectory()) {
    return {
      ok: false,
      validRoot: false,
      entries: [],
      files: [],
      directories: [],
      issues: [{ code: "not-directory", path: ".", message: "path must be an ordinary directory" }],
    };
  }

  const collected: OrdinaryTreeEntry[] = [];
  const issues: TreeIssue[] = [];

  function visit(absoluteDir: string, relativePrefix: string): void {
    let dirents;
    try {
      dirents = readdirSync(absoluteDir, { withFileTypes: true });
    } catch (error) {
      issues.push({
        code: "unreadable",
        path: relativePrefix || ".",
        message: `unable to read directory (${errorDetail(error)})`,
      });
      return;
    }

    for (const dirent of dirents.toSorted((a, b) => compareUtf8(a.name, b.name))) {
      if (skipNames?.has(dirent.name)) continue;
      const localPath = relativePrefix ? `${relativePrefix}/${dirent.name}` : dirent.name;
      const fullPath = join(absoluteDir, dirent.name);

      if (dirent.isSymbolicLink()) {
        issues.push({
          code: "symlink",
          path: localPath,
          message: "links are not portable package files; materialize ordinary files",
        });
        continue;
      }

      let stat;
      try {
        stat = lstatSync(fullPath);
      } catch (error) {
        issues.push({
          code: "unreadable",
          path: localPath,
          message: `unable to inspect entry (${errorDetail(error)})`,
        });
        continue;
      }

      if (stat.isSymbolicLink()) {
        issues.push({
          code: "symlink",
          path: localPath,
          message: "links are not portable package files; materialize ordinary files",
        });
      } else if (stat.isDirectory()) {
        collected.push({ kind: "directory", path: localPath });
        visit(fullPath, localPath);
      } else if (stat.isFile()) {
        collected.push({ kind: "file", path: localPath });
      } else {
        issues.push({
          code: "non-ordinary",
          path: localPath,
          message: "only ordinary files and directories are supported",
        });
      }
    }
  }

  visit(rootDirectory, "");

  const entries = collected.toSorted((a, b) => compareUtf8(a.path, b.path));
  const sortedIssues = issues.toSorted((a, b) => compareUtf8(a.path, b.path) || compareUtf8(a.code, b.code));

  const files: string[] = [];
  const directories: string[] = [];
  for (const entry of entries) {
    if (entry.kind === "file") files.push(entry.path);
    else directories.push(entry.path);
  }

  return {
    ok: issues.length === 0,
    validRoot: true,
    entries,
    files,
    directories,
    issues: sortedIssues,
  };
}

export function listOrdinaryFiles(
  rootDirectory: string,
  options: WalkOrdinaryTreeOptions = {},
): string[] {
  const result = walkOrdinaryTree(rootDirectory, options);
  if (!result.ok) {
    const first = result.issues[0];
    throw new Error(first ? `${first.path}: ${first.message}` : `invalid directory tree: ${rootDirectory}`);
  }
  return result.files.slice();
}
