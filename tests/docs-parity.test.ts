import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { materializeDocsData, verifyDocsParity } from "../scripts/docs-sync.ts";

const repoRoot = dirname(import.meta.dirname);
const VALID_GATE_TIERS = new Set(["standard", "readiness-gate", "hard-gate"]);
const VALID_TONES = new Set(["default", "teal", "brass"]);

function createDocsFixture(): string {
  const root = mkdtempSync(join(tmpdir(), "cstacked-docs-parity-"));
  cpSync(join(repoRoot, "package.json"), join(root, "package.json"));
  cpSync(join(repoRoot, "skills"), join(root, "skills"), { recursive: true });
  cpSync(join(repoRoot, "documentation/config.toml"), join(root, "documentation/config.toml"));
  cpSync(join(repoRoot, "documentation/content/cli/_index.md"), join(root, "documentation/content/cli/_index.md"));
  cpSync(join(repoRoot, "documentation/content/skills"), join(root, "documentation/content/skills"), { recursive: true });
  cpSync(join(repoRoot, "documentation/content/docs/skills"), join(root, "documentation/content/docs/skills"), { recursive: true });
  if (existsSync(join(repoRoot, "documentation/data/collection.toml"))) {
    cpSync(join(repoRoot, "documentation/data/collection.toml"), join(root, "documentation/data/collection.toml"));
  }
  return root;
}

describe("docs parity and materialization", () => {
  let sharedFixture = "";

  beforeAll(() => {
    sharedFixture = createDocsFixture();
    materializeDocsData(sharedFixture);
  });

  afterAll(() => {
    if (sharedFixture) {
      rmSync(sharedFixture, { recursive: true, force: true });
    }
  });

  test("live repository passes verifyDocsParity", () => {
    const result = verifyDocsParity(repoRoot);
    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([]);
  });

  test("skill pages declare valid gate_tier and tone metadata with at least one gated skill", () => {
    const skillsDir = join(repoRoot, "documentation/content/skills");
    const skillPages = readdirSync(skillsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".md") && entry.name !== "_index.md")
      .map((entry) => entry.name);

    expect(skillPages.length).toBeGreaterThan(0);
    let gatedCount = 0;

    for (const filename of skillPages) {
      const raw = readFileSync(join(skillsDir, filename), "utf8");
      const frontmatter = Bun.TOML.parse(raw.replace(/\r\n/g, "\n").split("+++")[1] ?? "") as {
        extra?: Record<string, unknown>;
      };
      const gateTier = frontmatter.extra?.gate_tier;
      const tone = frontmatter.extra?.tone;

      if (gateTier !== undefined) {
        expect(typeof gateTier).toBe("string");
        expect(VALID_GATE_TIERS.has(gateTier as string)).toBe(true);
      }
      if (tone !== undefined) {
        expect(typeof tone).toBe("string");
        expect(VALID_TONES.has(tone as string)).toBe(true);
      }
      if ((gateTier === "readiness-gate" || gateTier === "hard-gate") && tone !== undefined) {
        gatedCount++;
      }
    }

    expect(gatedCount).toBeGreaterThan(0);
  });

  test("materializeDocsData is deterministic and idempotent in a temp copy", () => {
    const first = materializeDocsData(sharedFixture);
    const firstCollectionToml = readFileSync(join(sharedFixture, "documentation/data/collection.toml"), "utf8");
    const firstMergeStub = readFileSync(join(sharedFixture, "documentation/content/docs/skills/merge-pr.md"), "utf8");

    const second = materializeDocsData(sharedFixture);
    const secondCollectionToml = readFileSync(join(sharedFixture, "documentation/data/collection.toml"), "utf8");
    const secondMergeStub = readFileSync(join(sharedFixture, "documentation/content/docs/skills/merge-pr.md"), "utf8");

    expect(first.skillDocPaths.length).toBe(34);
    expect(second.skillDocPaths).toEqual(first.skillDocPaths);
    expect(secondCollectionToml).toBe(firstCollectionToml);
    expect(secondMergeStub).toBe(firstMergeStub);

    const parity = verifyDocsParity(sharedFixture);
    expect(parity.ok).toBe(true);
    expect(parity.issues).toEqual([]);
  });

  test("detects missing and unexpected skill pages", () => {
    const diagnosePath = join(sharedFixture, "documentation/content/skills/diagnose.md");
    const phantomPath = join(sharedFixture, "documentation/content/skills/phantom-skill.md");
    const originalDiagnose = readFileSync(diagnosePath, "utf8");

    try {
      rmSync(diagnosePath);
      writeFileSync(
        phantomPath,
        '+++\ntitle = "phantom-skill"\ndescription = "Unexpected."\nweight = 99\n+++\n',
        "utf8",
      );

      const parity = verifyDocsParity(sharedFixture);
      expect(parity.ok).toBe(false);
      expect(parity.issues.some((issue) => issue.code === "missing-skill-page" && issue.path.includes("diagnose.md"))).toBe(true);
      expect(parity.issues.some((issue) => issue.code === "unexpected-skill-page" && issue.path.includes("phantom-skill.md"))).toBe(true);
    } finally {
      writeFileSync(diagnosePath, originalDiagnose, "utf8");
      rmSync(phantomPath, { force: true });
    }
  });

  test("detects and repairs stale or missing collection.toml", () => {
    const collectionPath = join(sharedFixture, "documentation/data/collection.toml");

    try {
      writeFileSync(collectionPath, 'version = "9.9.9"\n', "utf8");

      const staleParity = verifyDocsParity(sharedFixture);
      expect(staleParity.ok).toBe(false);
      expect(staleParity.issues.some((issue) => issue.code === "stale-collection-data")).toBe(true);

      rmSync(collectionPath);
      const missingParity = verifyDocsParity(sharedFixture);
      expect(missingParity.ok).toBe(false);
      expect(missingParity.issues.some((issue) => issue.code === "missing-collection-data")).toBe(true);

      materializeDocsData(sharedFixture);
      expect(verifyDocsParity(sharedFixture).ok).toBe(true);
    } finally {
      materializeDocsData(sharedFixture);
    }
  });

  test("detects config.toml version drift and cli/_index.md agent target drift", () => {
    const configPath = join(sharedFixture, "documentation/config.toml");
    const originalConfig = readFileSync(configPath, "utf8");
    const cliIndexPath = join(sharedFixture, "documentation/content/cli/_index.md");
    const originalCli = readFileSync(cliIndexPath, "utf8");

    try {
      writeFileSync(configPath, originalConfig.replace(/version = "v[^"]+"/, 'version = "v9.9.9"'), "utf8");
      writeFileSync(
        cliIndexPath,
        originalCli.replace(
          'options = ["universal", "codex", "claude-code", "opencode", "cursor"]',
          'options = ["universal", "codex"]',
        ),
        "utf8",
      );

      const parity = verifyDocsParity(sharedFixture);
      expect(parity.ok).toBe(false);
      expect(parity.issues.some((issue) => issue.code === "config-version-drift")).toBe(true);
      expect(parity.issues.some((issue) => issue.code === "cli-agent-targets-drift")).toBe(true);
    } finally {
      writeFileSync(configPath, originalConfig, "utf8");
      writeFileSync(cliIndexPath, originalCli, "utf8");
    }
  });

  test("detects and repairs stale, missing, and orphan doc stubs while preserving _index.md", () => {
    const docsSkillsDir = join(sharedFixture, "documentation/content/docs/skills");
    const indexPath = join(docsSkillsDir, "_index.md");
    const originalIndex = readFileSync(indexPath, "utf8");

    try {
      writeFileSync(join(docsSkillsDir, "tdd.md"), '+++\ntitle = "stale"\n+++\n', "utf8");
      rmSync(join(docsSkillsDir, "prototype.md"));
      writeFileSync(join(docsSkillsDir, "orphan-skill.md"), '+++\ntitle = "orphan"\n+++\n', "utf8");

      const parity = verifyDocsParity(sharedFixture);
      expect(parity.ok).toBe(false);
      expect(parity.issues.some((issue) => issue.code === "stale-skill-doc-stub" && issue.path.includes("tdd.md"))).toBe(true);
      expect(parity.issues.some((issue) => issue.code === "missing-skill-doc-stub" && issue.path.includes("prototype.md"))).toBe(true);
      expect(parity.issues.some((issue) => issue.code === "orphan-skill-doc-stub" && issue.path.includes("orphan-skill.md"))).toBe(true);

      const repaired = materializeDocsData(sharedFixture);
      expect(repaired.removedOrphans).toEqual(["documentation/content/docs/skills/orphan-skill.md"]);
      expect(existsSync(join(docsSkillsDir, "orphan-skill.md"))).toBe(false);
      expect(readFileSync(indexPath, "utf8")).toBe(originalIndex);
      expect(verifyDocsParity(sharedFixture).ok).toBe(true);
    } finally {
      materializeDocsData(sharedFixture);
      writeFileSync(indexPath, originalIndex, "utf8");
    }
  });

  test("templates and client JS contain zero hardcoded merge-pr/prepare-pr checks or global workbench hook", () => {
    const forbidden = [
      "== 'merge-pr'",
      "== 'prepare-pr'",
      "=== 'merge-pr'",
      "=== 'prepare-pr'",
      "__cstackedSelectScenario",
    ];
    const dirs = [
      join(repoRoot, "documentation/templates"),
      join(repoRoot, "documentation/static/js"),
    ];
    const violations: string[] = [];

    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const fullPath = join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(fullPath);
          continue;
        }
        const content = readFileSync(fullPath, "utf8");
        for (const token of forbidden) {
          if (content.includes(token)) {
            violations.push(`${fullPath}: contains ${token}`);
          }
        }
      }
    };

    for (const dir of dirs) walk(dir);
    expect(violations).toEqual([]);
  });
});
