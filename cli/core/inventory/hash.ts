import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { walkOrdinaryTree } from "./tree.ts";
import {
  SKILL_TREE_HASH_VERSION,
  compareUtf8,
  errorDetail,
  type DigestTreeEntry,
  type SkillTreeInspection,
  type TreeIssue,
} from "./types.ts";

function uint64BE(value: number): Buffer {
  const buffer = Buffer.allocUnsafe(8);
  buffer.writeBigUInt64BE(BigInt(value), 0);
  return buffer;
}

export function computeSkillTreeDigest(entries: readonly DigestTreeEntry[]): string {
  const ordered = entries.toSorted((a, b) => compareUtf8(a.path, b.path));
  const hash = createHash("sha256");
  const updateField = (payload: Uint8Array): void => {
    hash.update(uint64BE(payload.byteLength));
    hash.update(payload);
  };

  updateField(Buffer.from(SKILL_TREE_HASH_VERSION, "utf8"));
  hash.update(uint64BE(ordered.length));

  let previousPath: string | undefined;
  for (const entry of ordered) {
    if (
      !entry.path ||
      entry.path.startsWith("/") ||
      entry.path.endsWith("/") ||
      entry.path.includes("\\") ||
      entry.path.split("/").some((part) => part === "" || part === "." || part === "..")
    ) {
      throw new Error(`invalid skill-relative POSIX path: ${entry.path}`);
    }
    if (previousPath === entry.path) {
      throw new Error(`duplicate skill-relative path in digest input: ${entry.path}`);
    }
    previousPath = entry.path;

    updateField(Buffer.from(entry.kind, "utf8"));
    updateField(Buffer.from(entry.path, "utf8"));
    if (entry.kind === "file") {
      updateField(entry.bytes ?? Buffer.alloc(0));
    }
  }

  return `sha256:${hash.digest("hex")}`;
}

export function inspectSkillTree(skillDirectory: string): SkillTreeInspection {
  const walked = walkOrdinaryTree(skillDirectory);
  if (!walked.validRoot && walked.issues.length === 1 && walked.issues[0]?.code === "missing-root") {
    return { status: "missing" };
  }
  if (!walked.ok) {
    return { status: "error", issues: walked.issues };
  }

  const readIssues: TreeIssue[] = [];
  const digestEntries: DigestTreeEntry[] = [];

  for (const entry of walked.entries) {
    if (entry.kind === "directory") {
      digestEntries.push({ kind: "directory", path: entry.path });
      continue;
    }
    const fullPath = join(skillDirectory, ...entry.path.split("/"));
    try {
      const bytes = readFileSync(fullPath);
      digestEntries.push({ kind: "file", path: entry.path, bytes });
    } catch (error) {
      readIssues.push({
        code: "unreadable",
        path: entry.path,
        message: `unable to read file (${errorDetail(error)})`,
      });
    }
  }

  if (readIssues.length > 0) {
    return { status: "error", issues: readIssues };
  }

  const digest = computeSkillTreeDigest(digestEntries);
  const hasEntrypoint = walked.files.includes("SKILL.md");

  return {
    status: "ok",
    hashVersion: SKILL_TREE_HASH_VERSION,
    digest,
    entries: walked.entries,
    files: walked.files,
    directories: walked.directories,
    hasEntrypoint,
  };
}

export function hashSkillTree(skillDirectory: string): string {
  const inspected = inspectSkillTree(skillDirectory);
  if (inspected.status === "missing") {
    throw new Error(`skill directory does not exist: ${skillDirectory}`);
  }
  if (inspected.status === "error") {
    const first = inspected.issues[0];
    throw new Error(first ? `${first.path}: ${first.message}` : `unable to inspect skill tree: ${skillDirectory}`);
  }
  return inspected.digest;
}
