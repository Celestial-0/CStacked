import { afterEach, expect, test } from "bun:test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkDocumentationExamples } from "../scripts/docs-examples.ts";

const workspaces: string[] = [];

afterEach(() => {
  for (const workspace of workspaces.splice(0)) rmSync(workspace, { recursive: true, force: true });
});

function fixture(example: string) {
  const root = join(import.meta.dir, "..", ".scratch", `docs-example-${crypto.randomUUID()}`);
  mkdirSync(join(root, "cli"), { recursive: true });
  workspaces.push(root);
  writeFileSync(join(root, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "ESNext",
      module: "Preserve",
      moduleResolution: "Bundler",
      lib: ["ESNext"],
      allowImportingTsExtensions: true,
      noEmit: true,
      strict: true,
      skipLibCheck: true,
    },
  }));
  writeFileSync(join(root, "cli/targets.ts"), "export function listTargets(): readonly { id: string }[] { return [{ id: \"universal\" }]; }\n");
  writeFileSync(join(root, "cli/README.md"), `# Example\n\n\`\`\`ts cstacked-check\n${example}\n\`\`\`\n`);
  return root;
}

test("the documentation example check accepts a current source import", () => {
  const root = fixture('import { listTargets } from "./targets.ts";\nconst ids = listTargets().map(({ id }) => id);\nvoid ids;');

  expect(checkDocumentationExamples(root)).toBe(1);
});

test("the documentation example check rejects a stale source symbol", () => {
  const root = fixture('import { listAgentTargets } from "./targets.ts";\nvoid listAgentTargets();');

  expect(() => checkDocumentationExamples(root)).toThrow(/listAgentTargets|has no exported member/i);
});
