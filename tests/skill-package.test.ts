import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import {
  CANONICAL_CSTACKED_SKILLS,
  VIRTUAL_ROOT_CATEGORY,
  assertCStackedCollection,
  listOrdinaryFiles,
  skillEntrypointForId,
} from "../cli/core/inventory/index.ts";
import { runSkillPackage } from "../scripts/skill-package.ts";

const sourceCheckout = dirname(import.meta.dirname);
const cli = join(sourceCheckout, "scripts/skill-package.ts");
const packages: string[] = [];

afterEach(() => {
  for (const root of packages.splice(0)) rmSync(root, { recursive: true, force: true });
});

function put(root: string, path: string, contents: string | Buffer) {
  const destination = join(root, path);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, contents);
}

function createPackage() {
  const root = mkdtempSync(join(tmpdir(), "cstacked-test-"));
  packages.push(root);
  put(root, "shared-references.json", '{"example": []}\n');
  put(root, "skills/example/SKILL.md", "---\nname: example\ndescription: Check a real package.\n---\n\n# Example\n");
  return root;
}

function run(root: string, action = "check", ...args: string[]) {
  const lines: string[] = [];
  const status = runSkillPackage([action, root, ...args], {
    log: (line: unknown) => lines.push(String(line)),
    error: (line: unknown) => lines.push(String(line)),
  });
  return { status, output: lines.join("\n") };
}

function runCli(root: string, action = "check", ...args: string[]) {
  const result = spawnSync(process.execPath, [cli, action, root, ...args], { encoding: "utf8", timeout: 30000 });
  if (result.error) throw result.error;
  return { status: result.status, output: result.stdout + result.stderr };
}

function copyPublishedSubset(skillIds: readonly string[]) {
  const root = mkdtempSync(join(tmpdir(), "cstacked-subset-test-"));
  packages.push(root);
  const allReferences = sharedReferences(sourceCheckout);
  const entriesById = new Map(assertCStackedCollection(sourceCheckout).map((entry) => [entry.id, entry]));
  const subsetReferences: Record<string, string[]> = {};
  const neededCanonicalRefs = new Set<string>();

  for (const id of skillIds) {
    const entry = entriesById.get(id);
    if (!entry) throw new Error(`Missing canonical skill ${id}`);
    cpSync(join(sourceCheckout, entry.sourceRoot), join(root, entry.sourceRoot), { recursive: true });
    const declared = allReferences[id] ?? [];
    subsetReferences[id] = declared;
    for (const refName of declared) neededCanonicalRefs.add(refName);
  }

  for (const refName of neededCanonicalRefs) {
    cpSync(join(sourceCheckout, "references", refName), join(root, "references", refName));
  }
  put(root, "shared-references.json", `${JSON.stringify(subsetReferences, null, 2)}\n`);
  return root;
}

function sourceRoot(root: string, id: string) {
  const entrypoint = skillEntrypointForId(root, id);
  if (!entrypoint) throw new Error(`Missing skill ${id}`);
  return dirname(entrypoint);
}

function isMapping(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function mapping(value: unknown): Record<string, unknown> {
  if (!isMapping(value)) throw new Error("Expected mapping in fixture");
  return value;
}

function sharedReferences(root: string): Record<string, string[]> {
  const value = mapping(JSON.parse(readFileSync(join(root, "shared-references.json"), "utf8")));
  const result: Record<string, string[]> = {};
  for (const [id, names] of Object.entries(value)) {
    if (!Array.isArray(names) || !names.every((name: unknown) => typeof name === "string")) throw new Error(`Invalid fixture references for ${id}`);
    result[id] = names;
  }
  return result;
}

function frontmatter(text: string) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) throw new Error("Missing fixture frontmatter");
  return { match, metadata: mapping(Bun.YAML.parse(match[1])) };
}

function snapshot(root: string) {
  return listOrdinaryFiles(root).map((path) => [path, readFileSync(join(root, path)).toString("base64")]);
}

test("real repository checkout passes package check directly without copying", () => {
  const result = run(sourceCheckout);
  expect(result.status).toBe(0);
  expect(result.output).toContain(`PASS CStacked package: ${CANONICAL_CSTACKED_SKILLS.length} skill(s)`);
});

test("published skills carry portable metadata and repairable shared-reference copies", () => {
  const entries = assertCStackedCollection(sourceCheckout);
  expect(entries.map(({ id }) => id)).toEqual(CANONICAL_CSTACKED_SKILLS.map(({ id }) => id));
  expect(entries.filter(({ category }) => category === "engineering")).toHaveLength(30);
  expect(entries.filter(({ category }) => category === "communication").map(({ id }) => id)).toEqual(["edit-prose"]);
  expect(entries.filter(({ category }) => category === VIRTUAL_ROOT_CATEGORY).map(({ id }) => id))
    .toEqual(["cstacked", "cstacked-preferences", "focused-response"]);
  expect(existsSync(join(sourceCheckout, "skills/engineering/SKILL.md"))).toBe(false);
  expect(existsSync(join(sourceCheckout, "skills/communication/SKILL.md"))).toBe(false);

  const references = sharedReferences(sourceCheckout);
  for (const { id, entrypoint, sourceRoot: skillRoot } of entries) {
    expect(existsSync(join(sourceCheckout, entrypoint))).toBe(true);
    const text = readFileSync(join(sourceCheckout, entrypoint), "utf8");
    const { metadata } = frontmatter(text);
    expect(metadata.name).toBe(id);
    expect(typeof metadata.description).toBe("string");
    for (const name of references[id]) {
      const target = join(sourceCheckout, skillRoot, "references", name);
      expect(lstatSync(target).isFile()).toBe(true);
      expect(readFileSync(target)).toEqual(readFileSync(join(sourceCheckout, "references", name)));
    }
  }

  // Exercise removal and materialization against a minimal subset spanning all categories and shared references.
  const subsetIds = ["cstacked", "edit-prose", "review-code"] as const;
  const subsetRoot = copyPublishedSubset(subsetIds);
  const removedCopies: { name: string; target: string }[] = [];
  for (const id of subsetIds) {
    const skillRoot = sourceRoot(subsetRoot, id);
    for (const name of references[id]) {
      const target = join(skillRoot, "references", name);
      expect(lstatSync(target).isFile()).toBe(true);
      rmSync(target);
      removedCopies.push({ name, target });
    }
  }

  const missing = run(subsetRoot);
  expect(missing.status).toBe(1);
  for (const { target } of removedCopies) {
    expect(missing.output).toContain(`${relative(subsetRoot, target).replaceAll("\\", "/")}: missing shared copy`);
  }
  expect(run(subsetRoot, "materialize").status).toBe(0);
  for (const { name, target } of removedCopies) {
    expect(lstatSync(target).isFile()).toBe(true);
    expect(readFileSync(target)).toEqual(readFileSync(join(subsetRoot, "references", name)));
  }
  expect(run(subsetRoot).status).toBe(0);
});

test("every skill entrypoint states its trigger, inputs, output, completion, and failure contract", () => {
  const skillRoots = assertCStackedCollection(sourceCheckout);

  expect(skillRoots).toHaveLength(CANONICAL_CSTACKED_SKILLS.length);
  for (const { id, entrypoint } of skillRoots) {
    const text = readFileSync(join(sourceCheckout, entrypoint), "utf8");
    const { match, metadata } = frontmatter(text);
    expect(metadata.name).toBe(id);
    expect(typeof metadata.description).toBe("string");
    if (typeof metadata.description !== "string") throw new Error("Fixture description must be a string");
    expect(metadata.description.trim().length).toBeGreaterThan(0);

    const body = text.slice(match[0].length);
    expect(/(?:^|\n)\s*- Trigger:/.test(body) || /\bwhen\b/i.test(metadata.description)).toBe(true);
    expect(/(?:^|\n)\s*- Inputs:|^## Inputs and output$/m.test(body)).toBe(true);
    expect(/(?:^|\n)\s*- Output:|^## Inputs and output$/m.test(body)).toBe(true);
    expect(/(?:^|\n)\s*- Completion:|^## Completion and failure$/m.test(body)).toBe(true);
    expect(/(?:^|\n)\s*- Failure:|^## Completion and failure$/m.test(body)).toBe(true);
  }
});

test.each(["focused-response", "edit-prose"])("%s validates with its resources and no other installed skills", (id) => {
  const root = copyPublishedSubset([id]);
  const selectedRoot = sourceRoot(root, id);
  for (const resource of ["references/celestials-taste.md", "references/response-composition.md"]) {
    expect(lstatSync(join(selectedRoot, resource)).isFile()).toBe(true);
  }
  expect(readFileSync(join(selectedRoot, "SKILL.md"), "utf8")).not.toMatch(/^license:/m);
  const result = run(root);
  expect(result.status).toBe(0);
  expect(result.output).toContain("PASS CStacked package: 1 skill");
});

test("edit-prose includes its independent pattern guide", () => {
  const skillRoot = sourceRoot(sourceCheckout, "edit-prose");
  const entrypoint = readFileSync(join(skillRoot, "SKILL.md"), "utf8");

  expect(entrypoint).toContain("references/patterns.md");
  expect(entrypoint).not.toMatch(/^license:/m);
  expect(existsSync(join(skillRoot, "LICENSE"))).toBe(false);
  expect(existsSync(join(skillRoot, "references/patterns.md"))).toBe(true);
});

test("merge-pr keeps Codex invocation policy in its runtime adapter", () => {
  const entrypoint = skillEntrypointForId(sourceCheckout, "merge-pr");
  if (!entrypoint) throw new Error("Missing merge-pr fixture");
  const { metadata } = frontmatter(readFileSync(entrypoint, "utf8"));
  expect(Object.hasOwn(metadata, "disable-model-invocation")).toBe(false);
  const adapter = join(sourceRoot(sourceCheckout, "merge-pr"), "agents/openai.yaml");
  expect(existsSync(adapter)).toBe(true);
  expect(Bun.YAML.parse(readFileSync(adapter, "utf8"))).toEqual({
    policy: { allow_implicit_invocation: false },
  });
});

test.each(["claude-code", "opencode"])("merge-pr ships the %s explicit-invocation fragment", (host) => {
  const fragment = join(sourceCheckout, `adapters/${host}/merge-pr.frontmatter.yaml`);
  expect(existsSync(fragment)).toBe(true);
  expect(Bun.YAML.parse(readFileSync(fragment, "utf8"))).toEqual({
    "disable-model-invocation": true,
  });
});

test("the check command accepts a self-contained Agent Skills package", () => {
  const result = runCli(createPackage());
  expect(result.status).toBe(0);
  expect(result.output).toContain("PASS CStacked package: 1 skill");
});

test.each(["name", "description"])("missing required %s metadata identifies the skill file", (field) => {
  const root = createPackage();
  const metadata = field === "name" ? "description: Check a package." : "name: example";
  put(root, "skills/example/SKILL.md", `---\n${metadata}\n---\n\n# Example\n`);
  const result = run(root);
  expect(result.status).toBe(1);
  expect(result.output).toContain(`skills/example/SKILL.md: ${field} must be`);
});

test.each([
  ["name: another", "name must match directory"],
  ["name: Example", "name must use"],
  ["name: ex--ample", "name must use"],
  [`name: ${"a".repeat(65)}`, "name must use"],
  ["description: 42", "description must be"],
  ["description: ''", "description must be"],
  [`description: ${"a".repeat(1025)}`, "description must be"],
  ["compatibility: 42", "compatibility must be"],
  [`compatibility: ${"a".repeat(501)}`, "compatibility must be"],
  ["license: 42", "license must be"],
  ["metadata:\n  count: 42", "metadata must be a string-to-string mapping"],
  ["allowed-tools: [Read]", "allowed-tools must be"],
  ["model: provider-specific", "unsupported frontmatter field"],
  ["disable-model-invocation: true", "unsupported frontmatter field"],
])("strict portable metadata rejects %s", (override, diagnostic) => {
  const root = createPackage();
  const fields = ["name: example", "description: Check a package."]
    .filter((line) => !override.startsWith(line.split(":")[0] + ":"));
  put(root, "skills/example/SKILL.md", `---\n${fields.join("\n")}\n${override}\n---\n\n# Example\n`);
  const result = run(root);
  expect(result.status).toBe(1);
  expect(result.output).toContain(`skills/example/SKILL.md: ${diagnostic}`);
});

test.each([
  "# No frontmatter\n",
  "---\nname: example\n",
  "---\n- example\n---\n",
  "---\nname: [broken\n---\n",
])("malformed frontmatter is a file-specific error without a stack trace", (text) => {
  const root = createPackage();
  put(root, "skills/example/SKILL.md", text);
  const result = run(root);
  expect(result.status).toBe(1);
  expect(result.output).toContain("skills/example/SKILL.md: frontmatter");
  expect(result.output).not.toContain("at <anonymous>");
});

test("standard optional metadata and YAML folded descriptions remain valid", () => {
  const root = createPackage();
  put(root, "skills/example/SKILL.md", `---
name: example
description: >-
  Check a real package
  when asked to validate it.
license: MIT
compatibility: A readable filesystem.
metadata:
  category: reference
allowed-tools: Read
---

# Example
`);
  expect(run(root).status).toBe(0);
});

test("nested source skills preserve stable IDs and materialize references beside the leaf", () => {
  const root = createPackage();
  put(root, "shared-references.json", '{"example": ["celestials-taste.md"]}\n');
  put(root, "references/celestials-taste.md", "# Canonical taste\n");
  put(root, "skills/example/SKILL.md", "---\nname: example\ndescription: Check a real package.\n---\n\n[guide](references/guide.md)\n");
  const oldEntrypoint = join(root, "skills/example/SKILL.md");
  const newEntrypoint = join(root, "skills/engineering/example/SKILL.md");
  mkdirSync(dirname(newEntrypoint), { recursive: true });
  writeFileSync(newEntrypoint, readFileSync(oldEntrypoint));
  rmSync(oldEntrypoint);
  rmSync(join(root, "skills/example"), { recursive: true });
  put(root, "skills/engineering/example/references/guide.md", "# Guide\n");

  expect(run(root, "materialize").status).toBe(0);
  expect(existsSync(join(root, "skills/engineering/example/references/celestials-taste.md"))).toBe(true);
  expect(skillEntrypointForId(root, "example")).toBe(newEntrypoint);
  expect(run(root).status).toBe(0);
});

test.each<[string, (root: string) => void, string]>([
  ["duplicate IDs across source roots", (root) => put(root, "skills/engineering/example/SKILL.md", "---\nname: example\ndescription: Duplicate.\n---\n"), "duplicate skill ID"],
  ["category entrypoint shadowing", (root) => {
    put(root, "skills/example/child/SKILL.md", "---\nname: child\ndescription: Nested.\n---\n");
  }, "ambiguous parent skill"],
  ["literal root category directory", (root) => {
    put(root, "skills/root/child/SKILL.md", "---\nname: child\ndescription: Forbidden literal root category.\n---\n");
  }, 'literal "root" category'],
  ["loose file at category level", (root) => {
    put(root, "skills/engineering/child/SKILL.md", "---\nname: child\ndescription: Categorized child.\n---\n");
    put(root, "skills/engineering/loose.md", "# Loose category file\n");
    put(root, "shared-references.json", '{"example": [], "child": []}\n');
  }, "skills/engineering/loose.md"],
  ["case-mismatched categorized entrypoint", (root) => {
    put(root, "skills/engineering/child/skill.md", "---\nname: child\ndescription: Wrong case.\n---\n");
  }, "skills/engineering/child/skill.md: invalid skill path"],
])("nested path ambiguity: %s", (_case, addInvalidPath, diagnostic) => {
  const root = createPackage();
  addInvalidPath(root);
  const result = run(root);
  expect(result.status).toBe(1);
  expect(result.output).toContain(diagnostic);
});

test.each([
  ["SKILL.md", "SKILL.md: invalid skill path"],
  ["skills/group/child/grandchild/SKILL.md", "skills/group/child/grandchild/SKILL.md: invalid skill path"],
  ["skills/Upper/SKILL.md", "skills/Upper: invalid skill path"],
  ["skills/missing/README.md", "skills/missing/SKILL.md: missing skill entrypoint"],
  ["skills/loose.md", "skills/loose.md: invalid skill path"],
])("invalid skill location %s is diagnosed", (path, diagnostic) => {
  const root = createPackage();
  put(root, path, "# Misplaced\n");
  const result = run(root);
  expect(result.status).toBe(1);
  expect(result.output).toContain(diagnostic);
});

test("the package requires at least one discoverable skill", () => {
  const root = createPackage();
  rmSync(join(root, "skills/example"), { recursive: true });
  const result = run(root);
  expect(result.status).toBe(1);
  expect(result.output).toContain("skills: at least one skill directory is required");
});

test("missing package roots have a concise diagnostic", () => {
  const result = runCli(join(createPackage(), "absent"));
  expect(result.status).toBe(1);
  expect(result.output).toContain(".: package root must be an existing directory");
  expect(result.output).not.toContain("at <anonymous>");
});

test("skill symlinks and junctions are rejected before traversal", () => {
  const root = createPackage();
  symlinkSync(join(root, "skills/example"), join(root, "skills/linked"), process.platform === "win32" ? "junction" : "dir");
  const result = run(root);
  expect(result.status).toBe(1);
  expect(result.output).toContain("skills/linked: links are not portable package files");
});

test("unknown commands and extra arguments return usage errors", () => {
  const root = createPackage();
  for (const result of [runCli(root, "unknown"), runCli(root, "check", "extra")]) {
    expect(result.status).toBe(2);
    expect(result.output).toContain("Usage:");
  }
});

test("package option parsing preserves help and rejects malformed flags without writes", () => {
  const root = createPackage();
  const before = snapshot(root);
  for (const [args, expectedStatus] of [
    [["--help"], 0], [["check", root], 0],
    [[], 2], [["--help", "--help"], 2], [["--help=true"], 2], [["check", root, "--help"], 2],
    [["check", "--unknown"], 2], [["check", "-x"], 2], [["check", root, "extra"], 2],
  ] satisfies [string[], number][]) {
    const stdout: string[] = [];
    const stderr: string[] = [];
    const status = runSkillPackage(args, { log: (line) => stdout.push(String(line)), error: (line) => stderr.push(String(line)) });
    expect(status).toBe(expectedStatus);
    if (status === 2) {
      expect(stdout).toEqual([]);
      expect(stderr.join("\n")).toContain("Usage:");
    } else {
      expect(stderr).toEqual([]);
    }
  }
  expect(snapshot(root)).toEqual(before);
});

test.each([
  ["[missing](references/missing.md)", "missing reference file"],
  ["![missing](assets/missing.png)", "missing reference file"],
  ["[guide][details]\n\n[details]: references/missing.md", "missing reference file"],
  ["[missing](../outside.md)", "invalid reference path"],
  ["[missing](%2e%2e/outside.md)", "invalid reference path"],
  ["[missing](/outside.md)", "invalid reference path"],
  ["[missing](C:/outside.md)", "invalid reference path"],
  ["[missing](file:///outside.md)", "invalid reference path"],
  ["[missing](references%5coutside.md)", "invalid reference path"],
  ["[missing](references/%zz.md)", "invalid reference path"],
])("in-skill Markdown rejects %s", (body, diagnostic) => {
  const root = createPackage();
  put(root, "skills/example/references/local.md", `# Local\n\n${body}\n`);
  const result = run(root);
  expect(result.status).toBe(1);
  expect(result.output).toContain("skills/example/references/local.md:");
  expect(result.output).toContain(diagnostic);
});

test("links resolve from the skill root and code examples are not dependencies", () => {
  const root = createPackage();
  put(root, "skills/example/references/local.md", `# Local

[guide](references/guide.md#details "Title")
[space](<references/a file.md>)
[brackets](references/guide(1).md)
[web](https://example.com/not-a-local-file)
[email](mailto:example@example.com)
[section](#local)
[guide][guide]

[guide]: references/guide.md

Inline code: \`[example](missing.md)\`.

\`\`\`md
[example](missing.md)
\`\`\`
`);
  put(root, "skills/example/references/guide.md", "# Guide\n");
  put(root, "skills/example/references/a file.md", "# Space\n");
  put(root, "skills/example/references/guide(1).md", "# Brackets\n");
  expect(run(root).status).toBe(0);
});

function declareSharedReference(root: string, contents: string | Buffer = "# Celestial's taste\n\nUse evidence.\n") {
  put(root, "shared-references.json", '{"example": ["celestials-taste.md"]}\n');
  put(root, "references/celestials-taste.md", contents);
}

test("check reports a missing shared copy without writing files", () => {
  const root = createPackage();
  declareSharedReference(root);
  const result = run(root);
  expect(result.status).toBe(1);
  expect(result.output).toContain("skills/example/references/celestials-taste.md: missing shared copy");
  expect(existsSync(join(root, "skills/example/references"))).toBe(false);
});

test("check rejects shared copies whose bytes differ from the canonical source", () => {
  const root = createPackage();
  declareSharedReference(root, "# Taste reference\n");
  put(root, "skills/example/references/celestials-taste.md", "# Taste reference\r\n");
  const result = run(root);
  expect(result.status).toBe(1);
  expect(result.output).toContain("skills/example/references/celestials-taste.md: stale shared copy");
});

test("materialize copies exact bytes, preserves local resources, and is idempotent", () => {
  const root = createPackage();
  const canonicalBytes = Buffer.from("# Taste reference\r\n\r\nUse café as an example.\r\n", "utf8");
  declareSharedReference(root, canonicalBytes);
  put(root, "skills/example/references/local.md", "# Keep local guidance\n");
  const result = run(root, "materialize");
  expect(result.status).toBe(0);
  expect(result.output).toContain("MATERIALIZED 1 shared reference copy");
  expect(readFileSync(join(root, "skills/example/references/celestials-taste.md"))).toEqual(canonicalBytes);
  expect(readFileSync(join(root, "skills/example/references/local.md"), "utf8")).toBe("# Keep local guidance\n");
  expect(run(root).status).toBe(0);
  writeFileSync(join(root, "skills/example/references/celestials-taste.md"), "# Stale copy\n");
  expect(run(root, "materialize").output).toContain("MATERIALIZED 1 shared reference copy");
  expect(readFileSync(join(root, "skills/example/references/celestials-taste.md"))).toEqual(canonicalBytes);
  expect(run(root, "materialize").output).toContain("MATERIALIZED 0 shared reference copies");
});

test.each([
  ["{", "must be a JSON object"],
  ["[]", "must be a JSON object"],
  ['{}', 'missing dependency entry for skill "example"'],
  ['{"example":[],"missing":[]}', 'unknown or invalid skill ID "missing"'],
  ['{"example":[],"../outside":[]}', 'unknown or invalid skill ID "../outside"'],
  ['{"example":"celestials-taste.md"}', 'dependencies for "example" must be an array'],
  ['{"example":["../outside.md"]}', 'invalid shared reference path "../outside.md"'],
  ['{"example":["C:/outside.md"]}', 'invalid shared reference path "C:/outside.md"'],
  ['{"example":[42]}', 'invalid shared reference path 42'],
  ['{"example":["celestials-taste.md","celestials-taste.md"]}', 'duplicate shared reference "celestials-taste.md"'],
])("invalid dependency manifest %s fails before materialization", (manifest, diagnostic) => {
  const root = createPackage();
  declareSharedReference(root);
  put(root, "shared-references.json", manifest);
  const result = run(root, "materialize");
  expect(result.status).toBe(1);
  expect(result.output).toContain(`shared-references.json: ${diagnostic}`);
  expect(existsSync(join(root, "skills/example/references"))).toBe(false);
});

test("a missing canonical reference is diagnosed at its source path", () => {
  const root = createPackage();
  put(root, "shared-references.json", '{"example":["celestials-taste.md"]}\n');
  const result = run(root, "materialize");
  expect(result.status).toBe(1);
  expect(result.output).toContain("references/celestials-taste.md: missing canonical shared reference");
});

test("materialize refuses a linked destination and leaves its target untouched", () => {
  const root = createPackage();
  declareSharedReference(root);
  mkdirSync(join(root, "outside"));
  symlinkSync(join(root, "outside"), join(root, "skills/example/references"), process.platform === "win32" ? "junction" : "dir");
  const result = run(root, "materialize");
  expect(result.status).toBe(1);
  expect(result.output).toContain("skills/example/references: links are not portable package files");
  expect(existsSync(join(root, "outside/celestials-taste.md"))).toBe(false);
});

test("undefined reference-style links identify the missing label", () => {
  const root = createPackage();
  put(root, "skills/example/references/local.md", "[guide][missing]\n");
  const result = run(root);
  expect(result.status).toBe(1);
  expect(result.output).toContain('undefined reference label "missing"');
});

test("canonical references cannot be duplicated into a skill without a dependency declaration", () => {
  const root = createPackage();
  put(root, "references/celestials-taste.md", "# Taste reference\n");
  put(root, "skills/example/references/celestials-taste.md", "# Independent edits\n");
  const result = run(root);
  expect(result.status).toBe(1);
  expect(result.output).toContain("skills/example/references/celestials-taste.md: shared copy is not declared");
});

test.each([
  ["missing local file", "[missing](references/missing.md)", "missing reference file"],
  ["undefined link label", "[missing][undeclared]", "undefined reference label"],
  ["escaping local link", "[outside](../outside.md)", "invalid reference path"],
])("materialize preflights %s before creating or replacing shared copies", (_case, body, diagnostic) => {
  const root = createPackage();
  declareSharedReference(root);
  put(root, "shared-references.json", '{"example":["celestials-taste.md","second.md"]}\n');
  put(root, "references/second.md", "# Second canonical copy\n");
  put(root, "skills/example/references/celestials-taste.md", "# Stale copy must remain unchanged\n");
  put(root, "skills/example/references/local.md", body);
  const before = snapshot(root);

  const result = run(root, "materialize");

  expect(result.status).toBe(1);
  expect(result.output).toContain(diagnostic);
  expect(result.output).not.toContain("MATERIALIZED");
  expect(snapshot(root)).toEqual(before);
  expect(existsSync(join(root, "skills/example/references/second.md"))).toBe(false);
});

test("materialize validates links in all proposed canonical copies before creating directories", () => {
  const root = createPackage();
  declareSharedReference(root);
  put(root, "shared-references.json", '{"example":["celestials-taste.md","second.md"]}\n');
  put(root, "references/second.md", "[missing](references/missing.md)\n");
  const before = snapshot(root);

  const result = run(root, "materialize");

  expect(result.status).toBe(1);
  expect(result.output).toContain("skills/example/references/second.md:1: missing reference file");
  expect(snapshot(root)).toEqual(before);
  expect(existsSync(join(root, "skills/example/references"))).toBe(false);
});

test("materialize resolves links between planned copies and validates replacement bytes", () => {
  const root = createPackage();
  declareSharedReference(root, "[second](references/second.md)\n");
  put(root, "shared-references.json", '{"example":["celestials-taste.md","second.md"]}\n');
  put(root, "references/second.md", "# Planned target\n");
  put(root, "skills/example/references/celestials-taste.md", "[old missing link](references/missing.md)\n");

  expect(run(root, "materialize").status).toBe(0);
  expect(run(root).status).toBe(0);
  expect(readFileSync(join(root, "skills/example/references/celestials-taste.md"))).toEqual(readFileSync(join(root, "references/celestials-taste.md")));
});
