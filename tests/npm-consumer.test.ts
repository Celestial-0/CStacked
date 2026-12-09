import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { assertNpmArchive, expectedNpmInventory } from "../scripts/release-artifact.ts";
import { assertReleaseManifest } from "../scripts/release.ts";

const sourceCheckout = fileURLToPath(new URL("../", import.meta.url));
const temporaryRoot = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Temp", "opencode") : tmpdir();
const sandboxes: string[] = [];

afterEach(() => {
  for (const directory of sandboxes.splice(0)) rmSync(directory, { recursive: true, force: true });
});

function writeFixture(directory: string, path: string, contents: string) {
  mkdirSync(dirname(join(directory, path)), { recursive: true });
  writeFileSync(join(directory, path), contents);
}

function snapshot() {
  const root = mkdtempSync(join(temporaryRoot, "cstacked-allowlist-"));
  sandboxes.push(root);
  const source = join(root, "source");
  const inventory = expectedNpmInventory(sourceCheckout);
  for (const path of inventory.files) {
    mkdirSync(dirname(join(source, path)), { recursive: true });
    cpSync(join(sourceCheckout, path), join(source, path));
  }
  return { root, source, inventory };
}

test("literal npm allowlist excludes private siblings under skills and adapters from the actual archive", () => {
  const { root, source, inventory } = snapshot();
  assertReleaseManifest(inventory.manifest);
  expect(inventory.manifest.private).toBe(false);
  expect(inventory.manifest.publishConfig).toEqual({ access: "public", registry: "https://registry.npmjs.org/" });
  const sentinels = [".env", ".npmrc", ".scratch/private.md", "docs/private.md", "evaluations/private.json",
    "tests/private.test.ts", "research/private.md", "archive.tgz", "adapters/private.md",
    "skills/cstacked/references/private-evidence.md"];
  for (const path of sentinels) writeFixture(source, path, "Private-file exclusion sentinel.\n");
  // Source validation must still reject unreviewed resources. Exercise npm's
  // literal allowlist directly so the sentinel probes archive exclusion itself.
  expect(() => expectedNpmInventory(source)).toThrow("allowlist must cover all skill and adapter resources exactly");
  const packed = spawnSync("npm", ["pack", "--json", "--ignore-scripts", "--registry=https://registry.npmjs.org", "--pack-destination", root], {
    cwd: source, encoding: "utf8", timeout: 60000,
    env: { ...process.env, CI: "1", NPM_CONFIG_IGNORE_SCRIPTS: "true" },
  });
  if (packed.error) throw packed.error;
  if (packed.status !== 0) throw new Error(`npm pack failed (${packed.status}): ${packed.stderr || packed.stdout}`);
  // The original checked inventory is authoritative, rather than npm's report.
  const checked = assertNpmArchive(sourceCheckout, join(root, `cstacked-${inventory.manifest.version}.tgz`));
  expect(checked.files).toEqual(inventory.files);
  for (const path of sentinels) expect(checked.files).not.toContain(path);
}, 60000);

test.each<[string, (files: string[]) => unknown, string]>([
  ["directory entry", (files) => [...files, "skills"], "invalid public allowlist entry"],
  ["resource directory", (files) => [...files, "adapters/claude-code"], "allowlist must contain ordinary files"],
  ["glob entry", (files) => [...files, "skills/**"], "invalid public allowlist entry"],
  ["traversal", (files) => [...files, "skills/../private.md"], "invalid public allowlist entry"],
  ["duplicate file", (files) => [...files, files[0]], "duplicate public allowlist entry"],
  ["omitted resource", (files) => files.filter((path) => path !== "adapters/README.md"), "allowlist must cover all skill and adapter resources exactly"],
  ["non-string entry", (files) => [...files, 42], "explicit ordinary-file npm allowlist is required"],
])("public inventory rejects %s", (_case, change, diagnostic) => {
  const { source, inventory } = snapshot();
  writeFixture(source, "package.json", JSON.stringify({ ...inventory.manifest, files: change(inventory.manifest.files) }));
  expect(() => expectedNpmInventory(source)).toThrow(diagnostic);
});

test.each(["dependencies", "optionalDependencies", "peerDependencies"])("data package refuses runtime %s", (field) => {
  const { source, inventory } = snapshot();
  writeFixture(source, "package.json", JSON.stringify({ ...inventory.manifest, [field]: { unexpected: "1.0.0" } }));
  expect(() => expectedNpmInventory(source)).toThrow(`data package must not install ${field}`);
});

