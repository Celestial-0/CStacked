import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, join, relative, resolve, sep } from "node:path";
import { createScanner, SyntaxKind } from "typescript/unstable/ast";

const cliRoot = resolve(import.meta.dirname, "../cli");
const mainEntry = join(cliRoot, "main.ts");
const cliEntry = join(cliRoot, "cli.ts");
const engineFacade = join(cliRoot, "index.ts");
const coreRoot = join(cliRoot, "core");
const shellRoot = join(cliRoot, "shell");
const routerEntry = join(shellRoot, "router.ts");
const optionsEntry = join(shellRoot, "options.ts");
const featuresRoot = join(cliRoot, "features");

const CORE_ROOT_MODULES = new Set(["constants.ts", "errors.ts", "collection.ts"]);
const CORE_SUBPACKAGES = new Set(["inventory", "targets", "manifest", "transaction", "reconciliation"]);
const FACADE_ALLOWED_CORE_VALUE_ENTRIES = new Set([
  join(coreRoot, "collection.ts"),
  join(coreRoot, "errors.ts"),
  join(coreRoot, "targets", "index.ts"),
  join(coreRoot, "inventory", "index.ts"),
]);

const VALUE_END_TOKENS = new Set<SyntaxKind>([
  SyntaxKind.Identifier,
  SyntaxKind.NumericLiteral,
  SyntaxKind.BigIntLiteral,
  SyntaxKind.StringLiteral,
  SyntaxKind.NoSubstitutionTemplateLiteral,
  SyntaxKind.TemplateTail,
  SyntaxKind.RegularExpressionLiteral,
  SyntaxKind.CloseParenToken,
  SyntaxKind.CloseBracketToken,
  SyntaxKind.CloseBraceToken,
  SyntaxKind.PlusPlusToken,
  SyntaxKind.MinusMinusToken,
  SyntaxKind.ThisKeyword,
  SyntaxKind.TrueKeyword,
  SyntaxKind.FalseKeyword,
  SyntaxKind.NullKeyword,
  SyntaxKind.SuperKeyword,
]);

const NON_CALL_PREFIX_TOKENS = new Set<SyntaxKind>([
  SyntaxKind.DotToken,
  SyntaxKind.QuestionDotToken,
  SyntaxKind.FunctionKeyword,
  SyntaxKind.ConstKeyword,
  SyntaxKind.LetKeyword,
  SyntaxKind.VarKeyword,
  SyntaxKind.ClassKeyword,
  SyntaxKind.InterfaceKeyword,
  SyntaxKind.TypeKeyword,
]);

interface SourceToken {
  readonly kind: SyntaxKind;
  readonly text: string;
  readonly value?: string;
}

interface ModuleReference {
  readonly specifier: string;
  readonly typeOnly: boolean;
}

function runtimeModules(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return runtimeModules(path);
    return entry.isFile() && entry.name.endsWith(".ts") ? [path] : [];
  }).toSorted();
}

function toPosixRelative(from: string, target: string): string {
  return relative(from, target).split(sep).join("/");
}

function tokenizeModule(source: string): SourceToken[] {
  const scanner = createScanner(true, undefined, source);
  const tokens: SourceToken[] = [];
  const templateDepths: number[] = [];
  let prevKind: SyntaxKind | undefined;

  for (let kind = scanner.scan(); kind !== SyntaxKind.EndOfFile; kind = scanner.scan()) {
    if (kind === SyntaxKind.TemplateHead) {
      templateDepths.push(0);
    } else if (kind === SyntaxKind.OpenBraceToken && templateDepths.length > 0) {
      templateDepths[templateDepths.length - 1]!++;
    } else if (kind === SyntaxKind.CloseBraceToken && templateDepths.length > 0) {
      if (templateDepths[templateDepths.length - 1] === 0) {
        kind = scanner.reScanTemplateToken(false);
        if (kind === SyntaxKind.TemplateTail) templateDepths.pop();
      } else {
        templateDepths[templateDepths.length - 1]!--;
      }
    } else if (
      (kind === SyntaxKind.SlashToken || kind === SyntaxKind.SlashEqualsToken) &&
      (prevKind === undefined || !VALUE_END_TOKENS.has(prevKind))
    ) {
      kind = scanner.reScanSlashToken();
    }

    const text = scanner.getTokenText();
    const value = kind === SyntaxKind.StringLiteral ? scanner.getTokenValue() : undefined;
    tokens.push({ kind, text, value });
    prevKind = kind;
  }

  return tokens;
}

function areAllNamedBindingsTypeOnly(tokens: readonly SourceToken[], openBraceIndex: number, closeBraceIndex: number): boolean {
  let clauseCount = 0;
  let index = openBraceIndex + 1;
  while (index < closeBraceIndex) {
    if (tokens[index]!.kind === SyntaxKind.CommaToken) {
      index++;
      continue;
    }
    clauseCount++;
    const isTypePrefixed =
      tokens[index]!.kind === SyntaxKind.TypeKeyword &&
      tokens[index + 1] !== undefined &&
      tokens[index + 1]!.kind !== SyntaxKind.AsKeyword &&
      tokens[index + 1]!.kind !== SyntaxKind.CommaToken &&
      tokens[index + 1]!.kind !== SyntaxKind.CloseBraceToken;
    if (!isTypePrefixed) return false;
    while (index < closeBraceIndex && tokens[index]!.kind !== SyntaxKind.CommaToken) {
      index++;
    }
  }
  return clauseCount > 0;
}

function findMatchingCloseBrace(tokens: readonly SourceToken[], openBraceIndex: number): number {
  for (let i = openBraceIndex + 1; i < tokens.length; i++) {
    if (tokens[i]!.kind === SyntaxKind.CloseBraceToken) return i;
  }
  return -1;
}

function extractModuleReferences(tokens: readonly SourceToken[]): {
  readonly references: readonly ModuleReference[];
  readonly invalidDynamicImports: readonly string[];
} {
  const references: ModuleReference[] = [];
  const invalidDynamicImports: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const prev = tokens[i - 1];
    const isPropertyAccess = prev?.kind === SyntaxKind.DotToken || prev?.kind === SyntaxKind.QuestionDotToken;
    if (isPropertyAccess) continue;

    if (token.kind === SyntaxKind.ImportKeyword) {
      const next = tokens[i + 1];
      if (!next || next.kind === SyntaxKind.DotToken) continue;

      if (next.kind === SyntaxKind.OpenParenToken) {
        const arg = tokens[i + 2];
        const afterArg = tokens[i + 3];
        if (
          arg?.kind === SyntaxKind.StringLiteral &&
          arg.value !== undefined &&
          (afterArg?.kind === SyntaxKind.CloseParenToken || afterArg?.kind === SyntaxKind.CommaToken)
        ) {
          references.push({ specifier: arg.value, typeOnly: false });
        } else {
          invalidDynamicImports.push(`dynamic import() with non-literal specifier near "${arg?.text ?? "EOF"}"`);
        }
        continue;
      }

      if (next.kind === SyntaxKind.StringLiteral && next.value !== undefined) {
        references.push({ specifier: next.value, typeOnly: false });
        continue;
      }

      let cursor = i + 1;
      let typeOnly = false;
      if (
        tokens[cursor]?.kind === SyntaxKind.TypeKeyword &&
        tokens[cursor + 1]?.kind !== SyntaxKind.FromKeyword &&
        tokens[cursor + 1]?.kind !== SyntaxKind.CommaToken &&
        tokens[cursor + 1]?.kind !== SyntaxKind.EqualsToken
      ) {
        typeOnly = true;
        cursor++;
      } else if (tokens[cursor]?.kind === SyntaxKind.OpenBraceToken) {
        const closeBrace = findMatchingCloseBrace(tokens, cursor);
        if (closeBrace !== -1) {
          typeOnly = areAllNamedBindingsTypeOnly(tokens, cursor, closeBrace);
          cursor = closeBrace + 1;
        }
      }

      while (cursor < tokens.length) {
        const current = tokens[cursor]!;
        if (current.kind === SyntaxKind.SemicolonToken || current.kind === SyntaxKind.EqualsToken) break;
        if (current.kind === SyntaxKind.FromKeyword) {
          const spec = tokens[cursor + 1];
          if (spec?.kind === SyntaxKind.StringLiteral && spec.value !== undefined) {
            references.push({ specifier: spec.value, typeOnly });
            i = cursor + 1;
          }
          break;
        }
        cursor++;
      }
      continue;
    }

    if (token.kind === SyntaxKind.ExportKeyword) {
      let cursor = i + 1;
      let isExportType = false;
      if (tokens[cursor]?.kind === SyntaxKind.TypeKeyword) {
        isExportType = true;
        cursor++;
      }

      if (tokens[cursor]?.kind === SyntaxKind.AsteriskToken) {
        cursor++;
        while (cursor < tokens.length && tokens[cursor]!.kind !== SyntaxKind.SemicolonToken) {
          if (tokens[cursor]!.kind === SyntaxKind.FromKeyword) {
            const spec = tokens[cursor + 1];
            if (spec?.kind === SyntaxKind.StringLiteral && spec.value !== undefined) {
              references.push({ specifier: spec.value, typeOnly: isExportType });
              i = cursor + 1;
            }
            break;
          }
          cursor++;
        }
      } else if (tokens[cursor]?.kind === SyntaxKind.OpenBraceToken) {
        const closeBrace = findMatchingCloseBrace(tokens, cursor);
        if (closeBrace !== -1 && tokens[closeBrace + 1]?.kind === SyntaxKind.FromKeyword) {
          const spec = tokens[closeBrace + 2];
          if (spec?.kind === SyntaxKind.StringLiteral && spec.value !== undefined) {
            const typeOnly = isExportType || areAllNamedBindingsTypeOnly(tokens, cursor, closeBrace);
            references.push({ specifier: spec.value, typeOnly });
            i = closeBrace + 2;
          }
        }
      }
      continue;
    }

    if (
      (token.kind === SyntaxKind.RequireKeyword || token.kind === SyntaxKind.Identifier) &&
      token.text === "require" &&
      tokens[i + 1]?.kind === SyntaxKind.OpenParenToken &&
      (prev === undefined || !NON_CALL_PREFIX_TOKENS.has(prev.kind))
    ) {
      const arg = tokens[i + 2];
      const afterArg = tokens[i + 3];
      if (
        arg?.kind === SyntaxKind.StringLiteral &&
        arg.value !== undefined &&
        afterArg?.kind === SyntaxKind.CloseParenToken
      ) {
        references.push({ specifier: arg.value, typeOnly: false });
      } else {
        invalidDynamicImports.push(`require() with non-literal specifier near "${arg?.text ?? "EOF"}"`);
      }
    }
  }

  return { references, invalidDynamicImports };
}

function coreTier(absPath: string): { readonly tier: number; readonly unit: string } {
  const rel = toPosixRelative(coreRoot, absPath);
  const parts = rel.split("/");
  const head = parts[0]!;
  if (parts.length === 1 && CORE_ROOT_MODULES.has(rel)) {
    if (rel === "constants.ts" || rel === "errors.ts") return { tier: 0, unit: head };
    return { tier: 1, unit: head };
  }
  if (parts.length === 2 && CORE_SUBPACKAGES.has(head)) {
    if (head === "inventory") return { tier: 0, unit: head };
    if (head === "targets") return { tier: 1, unit: head };
    if (head === "manifest") return { tier: 2, unit: head };
    if (head === "transaction") return { tier: 3, unit: head };
    if (head === "reconciliation") return { tier: 4, unit: head };
  }
  throw new Error(`Unclassified cli/core module: cli/core/${rel}`);
}

function isCorePublicEntry(absPath: string): boolean {
  const rel = toPosixRelative(coreRoot, absPath);
  const parts = rel.split("/");
  if (parts.length === 1) return CORE_ROOT_MODULES.has(rel);
  return parts.length === 2 && CORE_SUBPACKAGES.has(parts[0]!) && parts[1] === "index.ts";
}

function featureNameOf(absPath: string): string | null {
  if (!absPath.startsWith(featuresRoot + sep)) return null;
  const rel = toPosixRelative(featuresRoot, absPath);
  const parts = rel.split("/");
  return parts.length === 2 ? parts[0]! : null;
}

type ModuleLayer =
  | { readonly kind: "main" }
  | { readonly kind: "cli" }
  | { readonly kind: "facade" }
  | { readonly kind: "core"; readonly tier: number; readonly unit: string }
  | { readonly kind: "shell" }
  | { readonly kind: "feature"; readonly featureName: string; readonly isCommand: boolean };

function classifyCliModule(absPath: string): ModuleLayer {
  if (absPath === mainEntry) return { kind: "main" };
  if (absPath === cliEntry) return { kind: "cli" };
  if (absPath === engineFacade) return { kind: "facade" };
  if (absPath.startsWith(coreRoot + sep)) {
    const { tier, unit } = coreTier(absPath);
    return { kind: "core", tier, unit };
  }
  if (absPath.startsWith(shellRoot + sep)) {
    const rel = toPosixRelative(shellRoot, absPath);
    if (rel.includes("/")) {
      throw new Error(`Unexpected nested module under cli/shell: cli/shell/${rel}`);
    }
    return { kind: "shell" };
  }
  if (absPath.startsWith(featuresRoot + sep)) {
    const featureName = featureNameOf(absPath);
    if (featureName === null) {
      throw new Error(`Unexpected module layout under cli/features: cli/${toPosixRelative(cliRoot, absPath)}`);
    }
    return {
      kind: "feature",
      featureName,
      isCommand: absPath === join(featuresRoot, featureName, "command.ts"),
    };
  }
  throw new Error(`Unexpected module outside architectural layers: cli/${toPosixRelative(cliRoot, absPath)}`);
}

// Enumerate the entire source tree so newly added or unreachable modules are checked too.
const modules = runtimeModules(cliRoot);

test("retired legacy runtime paths do not exist", () => {
  expect(existsSync(join(cliRoot, "engine"))).toBe(false);
  expect(existsSync(join(cliRoot, "adapter"))).toBe(false);
  expect(existsSync(join(cliRoot, "collection-inventory.ts"))).toBe(false);
  expect(existsSync(join(cliRoot, "install-engine.ts"))).toBe(false);
  expect(existsSync(join(cliRoot, "install-transaction.ts"))).toBe(false);
});

test("boundary scanner rejects computed dynamic imports and distinguishes type-only re-exports", () => {
  const sample = `
    // import "node:http";
    const regex = /["']/g;
    import type { A } from "./a.ts";
    import { type B } from "./b.ts";
    export type { C } from "./c.ts";
    export { fn, type D } from "./d.ts";
    const staticDynamic = import("./e.ts");
    const staticRequire = require("./f.ts");
    const dynamicA = import(\`./\${regex.source}\`);
    const dynamicB = require(dynamicA);
  `;
  const parsed = extractModuleReferences(tokenizeModule(sample));
  expect(parsed.references).toEqual([
    { specifier: "./a.ts", typeOnly: true },
    { specifier: "./b.ts", typeOnly: true },
    { specifier: "./c.ts", typeOnly: true },
    { specifier: "./d.ts", typeOnly: false },
    { specifier: "./e.ts", typeOnly: false },
    { specifier: "./f.ts", typeOnly: false },
  ]);
  expect(parsed.invalidDynamicImports.length).toBe(2);
});

test("cli runtime dependency graph is strictly acyclic", () => {
  const adjacency = new Map<string, readonly string[]>(
    modules.map((mod) => {
      const { references, invalidDynamicImports } = extractModuleReferences(tokenizeModule(readFileSync(mod, "utf8")));
      expect(invalidDynamicImports).toEqual([]);
      const localDeps = references
        .filter((ref) => !isBuiltin(ref.specifier))
        .map((ref) => resolve(dirname(mod), ref.specifier));
      return [mod, localDeps];
    }),
  );
  const state = new Map<string, "visiting" | "visited">();
  const stack: string[] = [];
  const cycles: string[] = [];

  const visit = (node: string): void => {
    state.set(node, "visiting");
    stack.push(node);
    for (const next of adjacency.get(node) ?? []) {
      const nextState = state.get(next);
      if (nextState === "visiting") {
        const cycleStart = stack.indexOf(next);
        const cyclePath = [...stack.slice(cycleStart), next].map((p) => `cli/${toPosixRelative(cliRoot, p)}`);
        cycles.push(cyclePath.join(" -> "));
      } else if (nextState === undefined && adjacency.has(next)) {
        visit(next);
      }
    }
    stack.pop();
    state.set(node, "visited");
  };

  for (const mod of modules) {
    if (!state.has(mod)) visit(mod);
  }

  expect(cycles).toEqual([]);
});

test.each(modules.map((path) => [toPosixRelative(cliRoot, path), path] as const))(
  "published runtime and architectural DAG boundaries hold for cli/%s",
  (_name, path) => {
    // Classify every module unconditionally so zero-import or builtin-only files cannot bypass layer rules.
    const layer = classifyCliModule(path);
    const source = readFileSync(path, "utf8");
    const tokens = tokenizeModule(source);

    if (path !== mainEntry) {
      expect(source).not.toMatch(/\bimport\s*\.\s*meta\b/);
    } else {
      for (let i = 0; i < tokens.length; i++) {
        if (
          tokens[i]!.kind === SyntaxKind.ImportKeyword &&
          tokens[i + 1]?.kind === SyntaxKind.DotToken &&
          tokens[i + 2]?.text === "meta"
        ) {
          expect(tokens[i + 3]?.kind).toBe(SyntaxKind.DotToken);
          expect(tokens[i + 4]?.kind).toBe(SyntaxKind.Identifier);
          expect(tokens[i + 4]?.text).toBe("filename");
        }
      }
    }
    // Reject references as well as calls, including aliases and global-object access.
    expect(source).not.toMatch(/\b(?:fetch|WebSocket|EventSource|XMLHttpRequest|sendBeacon)\b/);

    const { references, invalidDynamicImports } = extractModuleReferences(tokens);
    expect(invalidDynamicImports).toEqual([]);

    for (const ref of references) {
      const { specifier, typeOnly } = ref;
      if (isBuiltin(specifier)) {
        expect(specifier).not.toMatch(/^(?:node:)?(?:http|https|http2|net|tls|dns|dgram|inspector)(?:\/|$)/);
        continue;
      }
      // External network/telemetry packages and reverse imports into tooling are forbidden.
      expect(specifier.startsWith(".")).toBe(true);
      const dependency = resolve(dirname(path), specifier);
      expect(dependency.startsWith(cliRoot + sep)).toBe(true);
      expect(existsSync(dependency)).toBe(true);

      if (layer.kind === "main") {
        expect(dependency).toBe(cliEntry);
      } else if (layer.kind === "cli") {
        expect(dependency === routerEntry || dependency === optionsEntry).toBe(true);
      } else if (layer.kind === "facade") {
        const depFeature = featureNameOf(dependency);
        const isFeatureFacade = depFeature !== null && dependency === join(featuresRoot, depFeature, "index.ts");
        const isAllowedCore =
          dependency.startsWith(coreRoot + sep) &&
          isCorePublicEntry(dependency) &&
          (typeOnly || FACADE_ALLOWED_CORE_VALUE_ENTRIES.has(dependency));
        expect(isFeatureFacade || isAllowedCore).toBe(true);
      } else if (layer.kind === "core") {
        expect(dependency.startsWith(coreRoot + sep)).toBe(true);
        const depTier = coreTier(dependency);
        const sameUnit = layer.unit === depTier.unit;
        if (!sameUnit) {
          expect(depTier.tier).toBeLessThan(layer.tier);
          expect(isCorePublicEntry(dependency)).toBe(true);
        }
      } else if (layer.kind === "shell") {
        const depFeature = featureNameOf(dependency);
        const isFeatureCommand = path === routerEntry
          && depFeature !== null
          && dependency === join(featuresRoot, depFeature, "command.ts");
        const isShellModule = dependency.startsWith(shellRoot + sep) && (path === routerEntry || dependency !== routerEntry);
        expect(dependency === engineFacade || isShellModule || isFeatureCommand).toBe(true);
      } else if (layer.kind === "feature") {
        const ownFeatureRoot = join(featuresRoot, layer.featureName);
        const ownCommandFile = join(ownFeatureRoot, "command.ts");
        const ownIndexFile = join(ownFeatureRoot, "index.ts");

        if (layer.isCommand) {
          const isShellHelper = dependency.startsWith(shellRoot + sep) && dependency !== routerEntry;
          expect(dependency === ownIndexFile || isShellHelper).toBe(true);
        } else {
          const isOwnFeatureEngineFile = dependency.startsWith(ownFeatureRoot + sep) && dependency !== ownCommandFile;
          const isCoreEntry = dependency.startsWith(coreRoot + sep) && isCorePublicEntry(dependency);
          expect(isOwnFeatureEngineFile || isCoreEntry).toBe(true);
        }
      }
    }
  },
);
