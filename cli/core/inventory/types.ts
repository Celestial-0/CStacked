export const SKILL_TREE_HASH_VERSION = "cstacked-skill-tree-v1" as const;
export const VIRTUAL_ROOT_CATEGORY = "root" as const;
export const CANONICAL_CSTACKED_CATEGORIES = ["engineering", "communication", VIRTUAL_ROOT_CATEGORY] as const;

export type CanonicalCStackedCategory = (typeof CANONICAL_CSTACKED_CATEGORIES)[number];

export type OrdinaryTreeEntryKind = "directory" | "file";

export interface OrdinaryTreeEntry {
  readonly kind: OrdinaryTreeEntryKind;
  readonly path: string;
}

export interface DigestTreeEntry {
  readonly kind: OrdinaryTreeEntryKind;
  readonly path: string;
  readonly bytes?: Uint8Array;
}

export type TreeIssueCode =
  | "missing-root"
  | "not-directory"
  | "symlink-root"
  | "symlink"
  | "non-ordinary"
  | "unreadable";

export interface TreeIssue {
  readonly code: TreeIssueCode;
  readonly path: string;
  readonly message: string;
}

export interface WalkOrdinaryTreeOptions {
  readonly skipNames?: ReadonlySet<string>;
}

export interface WalkOrdinaryTreeResult {
  readonly ok: boolean;
  readonly validRoot: boolean;
  readonly entries: readonly OrdinaryTreeEntry[];
  readonly files: readonly string[];
  readonly directories: readonly string[];
  readonly issues: readonly TreeIssue[];
}

export interface SkillTreeInspectionOk {
  readonly status: "ok";
  readonly hashVersion: typeof SKILL_TREE_HASH_VERSION;
  readonly digest: string;
  readonly entries: readonly OrdinaryTreeEntry[];
  readonly files: readonly string[];
  readonly directories: readonly string[];
  readonly hasEntrypoint: boolean;
}

export interface SkillTreeInspectionMissing {
  readonly status: "missing";
}

export interface SkillTreeInspectionError {
  readonly status: "error";
  readonly issues: readonly TreeIssue[];
}

export type SkillTreeInspection =
  | SkillTreeInspectionOk
  | SkillTreeInspectionMissing
  | SkillTreeInspectionError;

export interface SkillEntry {
  readonly id: string;
  readonly category: string;
  readonly sourceRoot: string;
  readonly entrypoint: string;
}

export interface DiscoveredSkill extends SkillEntry {
  readonly entries: readonly OrdinaryTreeEntry[];
  readonly files: readonly string[];
  readonly directories: readonly string[];
}

export type CollectionIssueCode =
  | TreeIssueCode
  | "missing-skills-root"
  | "empty-collection"
  | "literal-root-category"
  | "loose-file"
  | "invalid-skill-id"
  | "invalid-category-name"
  | "invalid-skill-path"
  | "missing-entrypoint"
  | "duplicate-skill-id"
  | "ambiguous-parent-skill"
  | "missing-canonical-skill"
  | "unexpected-skill"
  | "category-mismatch";

export interface CollectionIssue {
  readonly code: CollectionIssueCode;
  readonly path: string;
  readonly message: string;
}

export interface CollectionDiscoveryResult {
  readonly ok: boolean;
  readonly validRoot: boolean;
  readonly skills: readonly DiscoveredSkill[];
  readonly issues: readonly CollectionIssue[];
  readonly files: readonly string[];
  readonly directories: readonly string[];
}

export function compareUtf8(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}

export function errorCode(error: unknown): string | undefined {
  if (error !== null && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return undefined;
}

export function errorDetail(error: unknown): string {
  const code = errorCode(error);
  if (code) return code;
  return error instanceof Error ? error.message : String(error);
}
