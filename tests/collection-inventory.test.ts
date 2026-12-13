import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  CANONICAL_CSTACKED_CATEGORIES,
  CANONICAL_CSTACKED_SKILLS,
  SKILL_TREE_HASH_VERSION,
  VIRTUAL_ROOT_CATEGORY,
  assertCStackedCollection,
  computeSkillTreeDigest,
  discoverSkillCollection,
  hashSkillTree,
  inspectSkillTree,
  installedSkillPath,
  isCategoryDirectoryName,
  isSkillId,
  listOrdinaryFiles,
  parseSkillEntrypointPath,
  skillEntriesFromFiles,
  skillEntrypointForId,
  verifyCStackedCollection,
  verifyCStackedEntries,
  walkOrdinaryTree,
} from "../cli/core/inventory/index.ts";

const repoRoot = dirname(import.meta.dirname);

const sandboxes: string[] = [];

afterEach(() => {
  for (const dir of sandboxes.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function createSandbox(prefix = "cstacked-inventory-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  sandboxes.push(dir);
  return dir;
}

function put(root: string, relativePath: string, contents: string | Buffer): void {
  const destination = join(root, relativePath);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, contents);
}

function uint64BE(value: number): Buffer {
  const buf = Buffer.allocUnsafe(8);
  buf.writeBigUInt64BE(BigInt(value), 0);
  return buf;
}

function referenceDigest(entries: readonly { kind: "directory" | "file"; path: string; bytes?: Buffer }[]): string {
  const ordered = entries
    .slice()
    .sort((a, b) => Buffer.compare(Buffer.from(a.path, "utf8"), Buffer.from(b.path, "utf8")));
  const hash = createHash("sha256");
  const writeField = (payload: Uint8Array) => {
    hash.update(uint64BE(payload.byteLength));
    hash.update(payload);
  };
  writeField(Buffer.from(SKILL_TREE_HASH_VERSION, "utf8"));
  hash.update(uint64BE(ordered.length));
  for (const entry of ordered) {
    writeField(Buffer.from(entry.kind, "utf8"));
    writeField(Buffer.from(entry.path, "utf8"));
    if (entry.kind === "file") {
      writeField(entry.bytes ?? Buffer.alloc(0));
    }
  }
  return `sha256:${hash.digest("hex")}`;
}

test("walkOrdinaryTree returns UTF-8 byte-ordered POSIX paths including empty directories and skips configured names", () => {
  const root = createSandbox();
  put(root, "a/b.txt", "nested\n");
  put(root, "a-c.txt", "hyphen-before-slash\n");
  mkdirSync(join(root, "empty-dir"), { recursive: true });
  put(root, ".git/HEAD", "ref: refs/heads/main\n");
  put(root, "node_modules/pkg/index.js", "module.exports = 1;\n");

  const result = walkOrdinaryTree(root, { skipNames: new Set([".git", "node_modules"]) });
  expect(result.ok).toBe(true);
  expect(result.validRoot).toBe(true);
  expect(result.issues).toEqual([]);
  // '-' (0x2d) sorts before '/' (0x2f) in UTF-8 byte order over full POSIX paths.
  expect(result.entries).toEqual([
    { kind: "directory", path: "a" },
    { kind: "file", path: "a-c.txt" },
    { kind: "file", path: "a/b.txt" },
    { kind: "directory", path: "empty-dir" },
  ]);
  expect(result.files).toEqual(["a-c.txt", "a/b.txt"]);
  expect(result.directories).toEqual(["a", "empty-dir"]);
  expect(listOrdinaryFiles(root, { skipNames: new Set([".git", "node_modules"]) })).toEqual(["a-c.txt", "a/b.txt"]);
});

test("walkOrdinaryTree and computeSkillTreeDigest sort by UTF-8 byte order rather than UTF-16 code units", () => {
  // U+FF00 encodes as EF BC 80 in UTF-8 (first byte 0xEF), UTF-16 code unit 0xFF00.
  // U+1F600 encodes as F0 9F 98 80 in UTF-8 (first byte 0xF0), UTF-16 surrogate 0xD83D 0xDE00.
  // UTF-16 order puts U+1F600 before U+FF00; UTF-8 byte order puts U+FF00 before U+1F600.
  const bmpHigh = "\uff00.txt";
  const astral = "\u{1f600}.txt";
  const root = createSandbox();
  put(root, astral, "astral\n");
  put(root, bmpHigh, "bmp-high\n");

  const walked = walkOrdinaryTree(root);
  expect(walked.ok).toBe(true);
  expect(walked.files).toEqual([bmpHigh, astral]);

  const inspected = inspectSkillTree(root);
  expect(inspected.status).toBe("ok");
  if (inspected.status !== "ok") throw new Error("expected ok");
  expect(inspected.digest).toBe(
    referenceDigest([
      { kind: "file", path: bmpHigh, bytes: Buffer.from("bmp-high\n", "utf8") },
      { kind: "file", path: astral, bytes: Buffer.from("astral\n", "utf8") },
    ]),
  );
});

test("walkOrdinaryTree rejects missing roots, non-directory roots, and symlinks or junctions without traversing them", () => {
  const root = createSandbox();
  const missing = walkOrdinaryTree(join(root, "absent"));
  expect(missing.ok).toBe(false);
  expect(missing.validRoot).toBe(false);
  expect(missing.issues[0]?.code).toBe("missing-root");

  const fileRoot = join(root, "plain.txt");
  writeFileSync(fileRoot, "hello\n");
  const notDir = walkOrdinaryTree(fileRoot);
  expect(notDir.ok).toBe(false);
  expect(notDir.validRoot).toBe(false);
  expect(notDir.issues[0]?.code).toBe("not-directory");

  const realTarget = join(root, "outside");
  put(realTarget, "secret.txt", "do not traverse\n");
  const linkedRoot = join(root, "linked-root");
  symlinkSync(realTarget, linkedRoot, process.platform === "win32" ? "junction" : "dir");
  const symlinkRootResult = walkOrdinaryTree(linkedRoot);
  expect(symlinkRootResult.ok).toBe(false);
  expect(symlinkRootResult.validRoot).toBe(false);
  expect(symlinkRootResult.issues[0]?.code).toBe("symlink-root");
  expect(symlinkRootResult.files).toEqual([]);

  const tree = join(root, "tree");
  put(tree, "ok.txt", "ok\n");
  symlinkSync(realTarget, join(tree, "escape"), process.platform === "win32" ? "junction" : "dir");
  const symlinkInsideResult = walkOrdinaryTree(tree);
  expect(symlinkInsideResult.ok).toBe(false);
  expect(symlinkInsideResult.validRoot).toBe(true);
  expect(symlinkInsideResult.issues).toEqual([
    expect.objectContaining({ code: "symlink", path: "escape" }),
  ]);
  expect(symlinkInsideResult.files).toEqual(["ok.txt"]);
  expect(() => listOrdinaryFiles(tree)).toThrow("escape");
});

test("inspectSkillTree computes the domain-separated, versioned, length-prefixed SHA-256 digest matching the specification", () => {
  const skillDir = createSandbox("cstacked-skill-");
  const skillBytes = Buffer.from("---\nname: demo\ndescription: Demo.\n---\n", "utf8");
  const binBytes = Buffer.from([0x00, 0x01, 0xfe, 0xff, 0x0a, 0x0d]);
  put(skillDir, "SKILL.md", skillBytes);
  put(skillDir, "references/guide.bin", binBytes);
  mkdirSync(join(skillDir, "empty-subdir"), { recursive: true });

  const inspected = inspectSkillTree(skillDir);
  expect(inspected.status).toBe("ok");
  if (inspected.status !== "ok") throw new Error("expected ok");
  expect(inspected.hashVersion).toBe(SKILL_TREE_HASH_VERSION);
  expect(inspected.hasEntrypoint).toBe(true);
  expect(inspected.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
  expect(inspected.digest).toBe(
    referenceDigest([
      { kind: "file", path: "SKILL.md", bytes: skillBytes },
      { kind: "directory", path: "empty-subdir" },
      { kind: "directory", path: "references" },
      { kind: "file", path: "references/guide.bin", bytes: binBytes },
    ]),
  );
  expect(hashSkillTree(skillDir)).toBe(inspected.digest);
});

test("complete-tree digest distinguishes empty directories, entry kinds, raw line endings, and framed boundaries", () => {
  const base = createSandbox("cstacked-digest-a-");
  const withEmptyDir = createSandbox("cstacked-digest-b-");
  const withEmptyFile = createSandbox("cstacked-digest-c-");
  const withCrlf = createSandbox("cstacked-digest-d-");

  put(base, "SKILL.md", "# Demo\n");
  put(withEmptyDir, "SKILL.md", "# Demo\n");
  mkdirSync(join(withEmptyDir, "extra"), { recursive: true });

  put(withEmptyFile, "SKILL.md", "# Demo\n");
  put(withEmptyFile, "extra", "");

  put(withCrlf, "SKILL.md", "# Demo\r\n");

  const dBase = hashSkillTree(base);
  const dEmptyDir = hashSkillTree(withEmptyDir);
  const dEmptyFile = hashSkillTree(withEmptyFile);
  const dCrlf = hashSkillTree(withCrlf);

  expect(new Set([dBase, dEmptyDir, dEmptyFile, dCrlf]).size).toBe(4);

  // Length-prefixed framing prevents boundary concatenation ambiguity.
  const framedA = computeSkillTreeDigest([
    { kind: "file", path: "a", bytes: Buffer.from("bfilec", "utf8") },
  ]);
  const framedB = computeSkillTreeDigest([
    { kind: "file", path: "a", bytes: Buffer.from("b", "utf8") },
    { kind: "file", path: "c", bytes: Buffer.alloc(0) },
  ]);
  expect(framedA).not.toBe(framedB);
});

test("complete-tree digest excludes timestamps, permission bits, categories, package versions, and absolute paths", () => {
  const root = createSandbox("cstacked-invariant-");
  const sourceCategorized = join(root, "pkg-v0.0.1", "skills", "engineering", "demo");
  const installedFlat = join(root, "workspace", ".agents", "skills", "demo");

  for (const dir of [sourceCategorized, installedFlat]) {
    put(dir, "SKILL.md", "---\nname: demo\ndescription: Demo.\n---\n");
    put(dir, "references/notes.md", "Keep hashes stable.\n");
    mkdirSync(join(dir, "assets"), { recursive: true });
  }

  // Alter timestamps and permissions on one copy.
  utimesSync(join(installedFlat, "SKILL.md"), new Date("2020-01-01T00:00:00Z"), new Date("2020-01-01T00:00:00Z"));
  utimesSync(join(sourceCategorized, "SKILL.md"), new Date("2026-06-01T12:34:56Z"), new Date("2026-06-01T12:34:56Z"));
  if (process.platform !== "win32") {
    chmodSync(join(installedFlat, "SKILL.md"), 0o755);
    chmodSync(join(sourceCategorized, "SKILL.md"), 0o644);
  }

  expect(hashSkillTree(sourceCategorized)).toBe(hashSkillTree(installedFlat));
});

test("inspectSkillTree reports missing, case-sensitive entrypoint presence, and link or topology errors", () => {
  const root = createSandbox("cstacked-inspect-");
  expect(inspectSkillTree(join(root, "does-not-exist"))).toEqual({ status: "missing" });

  // Lowercase skill.md must NOT count as SKILL.md even on case-insensitive filesystems (Windows/macOS).
  const wrongCase = join(root, "wrong-case");
  put(wrongCase, "skill.md", "# Wrong case\n");
  const wrongCaseResult = inspectSkillTree(wrongCase);
  expect(wrongCaseResult.status).toBe("ok");
  if (wrongCaseResult.status !== "ok") throw new Error("expected ok");
  expect(wrongCaseResult.hasEntrypoint).toBe(false);

  // Leaf symlink/junction returns structured error without traversing target.
  const target = join(root, "target");
  put(target, "SKILL.md", "# Target\n");
  const linkedSkill = join(root, "linked-skill");
  symlinkSync(target, linkedSkill, process.platform === "win32" ? "junction" : "dir");
  const linkedResult = inspectSkillTree(linkedSkill);
  expect(linkedResult.status).toBe("error");
  if (linkedResult.status !== "error") throw new Error("expected error");
  expect(linkedResult.issues[0]?.code).toBe("symlink-root");
  expect(() => hashSkillTree(linkedSkill)).toThrow();

  // Nested symlink/junction inside a skill tree returns structured error without traversing target.
  const nestedLinked = join(root, "nested-linked");
  put(nestedLinked, "SKILL.md", "# Nested\n");
  symlinkSync(target, join(nestedLinked, "references"), process.platform === "win32" ? "junction" : "dir");
  const nestedResult = inspectSkillTree(nestedLinked);
  expect(nestedResult.status).toBe("error");
  if (nestedResult.status !== "error") throw new Error("expected error");
  expect(nestedResult.issues).toEqual([
    expect.objectContaining({ code: "symlink", path: "references" }),
  ]);
});

test("path parsers map top-level skills to virtual root, reject literal root categories, and flatten installed paths", () => {
  expect(VIRTUAL_ROOT_CATEGORY).toBe("root");
  expect(isSkillId("cstacked")).toBe(true);
  expect(isSkillId("Upper")).toBe(false);
  expect(isSkillId("bad--id")).toBe(false);
  expect(isSkillId("a".repeat(65))).toBe(false);
  expect(isCategoryDirectoryName("engineering")).toBe(true);
  expect(isCategoryDirectoryName("root")).toBe(false);
  expect(isCategoryDirectoryName("Engineering")).toBe(false);

  const rootEntry = parseSkillEntrypointPath("skills/cstacked/SKILL.md");
  expect(rootEntry).toEqual({
    id: "cstacked",
    category: "root",
    sourceRoot: "skills/cstacked",
    entrypoint: "skills/cstacked/SKILL.md",
  });

  const categorizedEntry = parseSkillEntrypointPath("skills/engineering/tdd/SKILL.md");
  expect(categorizedEntry).toEqual({
    id: "tdd",
    category: "engineering",
    sourceRoot: "skills/engineering/tdd",
    entrypoint: "skills/engineering/tdd/SKILL.md",
  });

  expect(parseSkillEntrypointPath("skills/root/example/SKILL.md")).toBeNull();
  expect(parseSkillEntrypointPath("skills/example/skill.md")).toBeNull();
  expect(parseSkillEntrypointPath("skills/Upper/SKILL.md")).toBeNull();
  expect(parseSkillEntrypointPath("skills/a/b/c/SKILL.md")).toBeNull();
  expect(parseSkillEntrypointPath("SKILL.md")).toBeNull();

  const entries = skillEntriesFromFiles([
    "README.md",
    "skills/engineering/tdd/SKILL.md",
    "skills/cstacked/SKILL.md",
    "skills/root/forbidden/SKILL.md",
  ]);
  expect(entries).toEqual([rootEntry!, categorizedEntry!]);
  expect(installedSkillPath("skills/engineering/tdd/references/testing.md", entries)).toBe("skills/tdd/references/testing.md");
  expect(installedSkillPath("skills/cstacked/SKILL.md", entries)).toBe("skills/cstacked/SKILL.md");
  expect(installedSkillPath("skills/engineering/tdd", entries)).toBe("skills/tdd");
  expect(installedSkillPath("README.md", entries)).toBe("README.md");
});

test("discoverSkillCollection supports arbitrary valid collections and maps top-level skills to virtual root", () => {
  const pkg = createSandbox("cstacked-generic-");
  put(pkg, "skills/alpha/SKILL.md", "# Alpha\n");
  put(pkg, "skills/alpha/references/guide.md", "# Guide\n");
  mkdirSync(join(pkg, "skills/alpha/empty"), { recursive: true });
  put(pkg, "skills/workflows/beta/SKILL.md", "# Beta\n");

  const discovery = discoverSkillCollection(pkg);
  expect(discovery.ok).toBe(true);
  expect(discovery.issues).toEqual([]);
  expect(discovery.skills).toEqual([
    {
      id: "alpha",
      category: "root",
      sourceRoot: "skills/alpha",
      entrypoint: "skills/alpha/SKILL.md",
      entries: [
        { kind: "file", path: "SKILL.md" },
        { kind: "directory", path: "empty" },
        { kind: "directory", path: "references" },
        { kind: "file", path: "references/guide.md" },
      ],
      files: ["SKILL.md", "references/guide.md"],
      directories: ["empty", "references"],
    },
    {
      id: "beta",
      category: "workflows",
      sourceRoot: "skills/workflows/beta",
      entrypoint: "skills/workflows/beta/SKILL.md",
      entries: [{ kind: "file", path: "SKILL.md" }],
      files: ["SKILL.md"],
      directories: [],
    },
  ]);
  expect(skillEntrypointForId(pkg, "alpha")).toBe(join(pkg, "skills", "alpha", "SKILL.md"));
  expect(skillEntrypointForId(pkg, "beta")).toBe(join(pkg, "skills", "workflows", "beta", "SKILL.md"));
  expect(skillEntrypointForId(pkg, "missing")).toBeNull();
});

test.each<[string, (pkg: string) => void, string]>([
  [
    "literal root category directory with child skill",
    (pkg) => put(pkg, "skills/root/beta/SKILL.md", "# Beta\n"),
    'literal "root" category',
  ],
  [
    "empty literal root category directory",
    (pkg) => mkdirSync(join(pkg, "skills/root"), { recursive: true }),
    'literal "root" category',
  ],
  [
    "loose file at collection level",
    (pkg) => put(pkg, "skills/loose.md", "# Loose\n"),
    "skills/loose.md",
  ],
  [
    "loose file at category level",
    (pkg) => {
      put(pkg, "skills/engineering/beta/SKILL.md", "# Beta\n");
      put(pkg, "skills/engineering/loose.md", "# Loose\n");
    },
    "skills/engineering/loose.md",
  ],
  [
    "duplicate skill ID between root and category",
    (pkg) => put(pkg, "skills/engineering/alpha/SKILL.md", "# Dup\n"),
    'duplicate skill ID "alpha"',
  ],
  [
    "duplicate skill ID across two categories",
    (pkg) => {
      put(pkg, "skills/engineering/beta/SKILL.md", "# Beta 1\n");
      put(pkg, "skills/communication/beta/SKILL.md", "# Beta 2\n");
    },
    'duplicate skill ID "beta"',
  ],
  [
    "category/skill shadowing",
    (pkg) => put(pkg, "skills/alpha/nested/SKILL.md", "# Shadowed\n"),
    "ambiguous parent skill",
  ],
  [
    "case-mismatched top-level entrypoint",
    (pkg) => put(pkg, "skills/beta/skill.md", "# Lowercase\n"),
    "skills/beta/skill.md",
  ],
  [
    "case-mismatched categorized entrypoint",
    (pkg) => put(pkg, "skills/engineering/beta/Skill.md", "# Mixed case\n"),
    "skills/engineering/beta/Skill.md",
  ],
  [
    "invalid uppercase skill ID",
    (pkg) => put(pkg, "skills/Upper/SKILL.md", "# Bad skill ID\n"),
    "skills/Upper: invalid skill path",
  ],
  [
    "missing skill entrypoint",
    (pkg) => put(pkg, "skills/missing/README.md", "# Missing entrypoint\n"),
    "skills/missing/SKILL.md: missing skill entrypoint",
  ],
  [
    "invalid uppercase category name",
    (pkg) => put(pkg, "skills/Engineering/beta/SKILL.md", "# Bad category\n"),
    "skills/Engineering",
  ],
  [
    "overly deep SKILL.md",
    (pkg) => put(pkg, "skills/engineering/beta/sub/SKILL.md", "# Too deep\n"),
    "skills/engineering/beta/sub/SKILL.md",
  ],
  [
    "symlink/junction inside skills",
    (pkg) => {
      const outside = join(pkg, "outside");
      put(outside, "SKILL.md", "# Outside\n");
      symlinkSync(outside, join(pkg, "skills/linked"), process.platform === "win32" ? "junction" : "dir");
    },
    "skills/linked",
  ],
])("discoverSkillCollection rejects %s", (_label, mutate, expectedSnippet) => {
  const pkg = createSandbox("cstacked-invalid-");
  put(pkg, "skills/alpha/SKILL.md", "# Alpha\n");
  mutate(pkg);

  const discovery = discoverSkillCollection(pkg);
  expect(discovery.ok).toBe(false);
  const combined = discovery.issues.map((i) => `${i.path}: ${i.message}`).join("\n");
  expect(combined).toContain(expectedSnippet);
});

test("skillEntrypointForId enforces exact SKILL.md case even on case-insensitive filesystems", () => {
  const pkg = createSandbox("cstacked-case-");
  put(pkg, "skills/wrong-case/skill.md", "# Wrong case\n");
  put(pkg, "skills/engineering/also-wrong/Skill.md", "# Wrong case\n");
  expect(skillEntrypointForId(pkg, "wrong-case")).toBeNull();
  expect(skillEntrypointForId(pkg, "also-wrong")).toBeNull();
});

test("verifyCStackedCollection verifies the real repository checkout against the canonical 34-skill catalog", () => {
  expect(CANONICAL_CSTACKED_CATEGORIES).toEqual(["engineering", "communication", "root"]);
  expect(CANONICAL_CSTACKED_SKILLS).toHaveLength(34);

  const verification = verifyCStackedCollection(repoRoot);
  expect(verification.ok).toBe(true);
  expect(verification.issues).toEqual([]);
  expect(verification.skills).toHaveLength(34);
  expect(verification.skills.filter((s) => s.category === "engineering")).toHaveLength(30);
  expect(verification.skills.filter((s) => s.category === "communication").map((s) => s.id)).toEqual(["edit-prose"]);
  expect(verification.skills.filter((s) => s.category === "root").map((s) => s.id)).toEqual([
    "cstacked",
    "cstacked-preferences",
    "focused-response",
  ]);
  expect(assertCStackedCollection(repoRoot)).toHaveLength(34);
});

test("verifyCStackedCollection rejects missing skills, unexpected skills, and category mismatches", () => {
  const buildCanonicalFixture = () => {
    const pkg = createSandbox("cstacked-canon-");
    for (const skill of CANONICAL_CSTACKED_SKILLS) {
      put(pkg, skill.entrypoint, `# ${skill.id}\n`);
    }
    return pkg;
  };

  // Exact canonical fixture passes.
  const validPkg = buildCanonicalFixture();
  expect(verifyCStackedCollection(validPkg).ok).toBe(true);

  // Missing one skill fails.
  const missingPkg = buildCanonicalFixture();
  rmSync(join(missingPkg, "skills/engineering/tdd"), { recursive: true });
  const missingRes = verifyCStackedCollection(missingPkg);
  expect(missingRes.ok).toBe(false);
  expect(missingRes.issues.map((i) => i.message).join("\n")).toContain('missing canonical CStacked skill "tdd"');

  // Extra skill fails.
  const extraPkg = buildCanonicalFixture();
  put(extraPkg, "skills/bonus-skill/SKILL.md", "# Bonus\n");
  const extraRes = verifyCStackedCollection(extraPkg);
  expect(extraRes.ok).toBe(false);
  expect(extraRes.issues.map((i) => i.message).join("\n")).toContain('unexpected skill "bonus-skill"');

  // Wrong category for a canonical skill fails (even when all 34 IDs are present).
  const wrongCategoryPkg = buildCanonicalFixture();
  rmSync(join(wrongCategoryPkg, "skills/communication"), { recursive: true });
  put(wrongCategoryPkg, "skills/engineering/edit-prose/SKILL.md", "# Moved\n");
  const wrongCatRes = verifyCStackedCollection(wrongCategoryPkg);
  expect(wrongCatRes.ok).toBe(false);
  expect(wrongCatRes.issues).toEqual([
    expect.objectContaining({
      code: "category-mismatch",
      path: "skills/engineering/edit-prose/SKILL.md",
      message: 'canonical CStacked skill "edit-prose" must be in category "communication", found "engineering"',
    }),
  ]);

  // verifyCStackedEntries catches swapped/wrong entries without disk I/O.
  const swapped = CANONICAL_CSTACKED_SKILLS.map((s) =>
    s.id === "cstacked" ? { ...s, category: "engineering", sourceRoot: "skills/engineering/cstacked", entrypoint: "skills/engineering/cstacked/SKILL.md" } : s,
  );
  expect(verifyCStackedEntries(swapped).length).toBeGreaterThan(0);
});
