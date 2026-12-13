#!/usr/bin/env bun
import { chmodSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { EXPECTED_BIN_PATH } from "./release/contract.ts";

export const CLI_ENTRY_RELATIVE_PATH = "cli/main.ts";
export const CLI_BUILD_DIR_NAME = dirname(EXPECTED_BIN_PATH);
export const CLI_BUNDLE_FILENAME = basename(EXPECTED_BIN_PATH);
export const CLI_BUNDLE_RELATIVE_PATH = EXPECTED_BIN_PATH;
export const POSIX_NODE_SHEBANG = "#!/usr/bin/env node\n";
export const CLI_LICENSE_BANNER = [
  "// CStacked CLI — Copyright (c) 2026 Yash Kumar Singh (Celestial-0)",
  "// SPDX-License-Identifier: MIT",
  "",
].join("\n");

const defaultPackageRoot = dirname(import.meta.dirname);
const globalObjectNames = new Set(["globalThis", "global", "window", "self"]);
const regexPrecedingKeywords = new Set([
  "return",
  "throw",
  "case",
  "delete",
  "void",
  "typeof",
  "yield",
  "await",
  "in",
  "instanceof",
  "of",
  "new",
  "else",
  "do",
  "export",
  "default",
]);
const conditionParenKeywords = new Set(["if", "while", "for", "with"]);

type JsToken =
  | { kind: "id"; value: string }
  | { kind: "number"; value: string }
  | { kind: "string"; value: string }
  | { kind: "template"; value: string; hasSubstitution: boolean }
  | { kind: "regex"; value: string }
  | { kind: "punct"; value: string };

function isDotPunct(token: JsToken | undefined): boolean {
  return token?.kind === "punct" && (token.value === "." || token.value === "?.");
}

function isIdentifierStart(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 65 && code <= 90)
    || (code >= 97 && code <= 122)
    || ch === "_"
    || ch === "$"
    || code >= 0x80
  );
}

function isIdentifierPart(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return isIdentifierStart(ch) || (code >= 48 && code <= 57);
}

function decodeEscape(code: string, escapeIndex: number): { value: string; nextIndex: number } {
  const n = code.length;
  if (escapeIndex + 1 >= n) return { value: "", nextIndex: n };
  const esc = code[escapeIndex + 1]!;
  switch (esc) {
    case "\n":
      return { value: "", nextIndex: escapeIndex + 2 };
    case "\r":
      return { value: "", nextIndex: code[escapeIndex + 2] === "\n" ? escapeIndex + 3 : escapeIndex + 2 };
    case "n":
      return { value: "\n", nextIndex: escapeIndex + 2 };
    case "r":
      return { value: "\r", nextIndex: escapeIndex + 2 };
    case "t":
      return { value: "\t", nextIndex: escapeIndex + 2 };
    case "b":
      return { value: "\b", nextIndex: escapeIndex + 2 };
    case "f":
      return { value: "\f", nextIndex: escapeIndex + 2 };
    case "v":
      return { value: "\v", nextIndex: escapeIndex + 2 };
    case "0":
      return { value: "\0", nextIndex: escapeIndex + 2 };
    case "x": {
      const hex = code.slice(escapeIndex + 2, escapeIndex + 4);
      if (/^[0-9a-fA-F]{2}$/.test(hex)) {
        return { value: String.fromCharCode(Number.parseInt(hex, 16)), nextIndex: escapeIndex + 4 };
      }
      return { value: esc, nextIndex: escapeIndex + 2 };
    }
    case "u": {
      if (code[escapeIndex + 2] === "{") {
        const closeBrace = code.indexOf("}", escapeIndex + 3);
        if (closeBrace > escapeIndex + 3) {
          const hex = code.slice(escapeIndex + 3, closeBrace);
          if (/^[0-9a-fA-F]+$/.test(hex)) {
            const cp = Number.parseInt(hex, 16);
            if (cp <= 0x10ffff) {
              return { value: String.fromCodePoint(cp), nextIndex: closeBrace + 1 };
            }
          }
        }
      } else {
        const hex = code.slice(escapeIndex + 2, escapeIndex + 6);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          return { value: String.fromCharCode(Number.parseInt(hex, 16)), nextIndex: escapeIndex + 6 };
        }
      }
      return { value: esc, nextIndex: escapeIndex + 2 };
    }
    default:
      return { value: esc, nextIndex: escapeIndex + 2 };
  }
}

function readTemplateSegment(
  code: string,
  start: number,
): { value: string; endedWithSubstitution: boolean; nextIndex: number } {
  let i = start;
  const n = code.length;
  let value = "";
  while (i < n) {
    const ch = code[i]!;
    if (ch === "\\") {
      const decoded = decodeEscape(code, i);
      value += decoded.value;
      i = decoded.nextIndex;
      continue;
    }
    if (ch === "`") {
      return { value, endedWithSubstitution: false, nextIndex: i + 1 };
    }
    if (ch === "$" && code[i + 1] === "{") {
      return { value, endedWithSubstitution: true, nextIndex: i + 2 };
    }
    value += ch;
    i++;
  }
  return { value, endedWithSubstitution: false, nextIndex: n };
}

function canStartRegex(tokens: readonly JsToken[], prevClosedConditionParen: boolean): boolean {
  const prev = tokens[tokens.length - 1];
  if (prev === undefined) return true;
  if (prev.kind === "number" || prev.kind === "string" || prev.kind === "template" || prev.kind === "regex") {
    return false;
  }
  if (prev.kind === "id") {
    const beforePrev = tokens[tokens.length - 2];
    if (isDotPunct(beforePrev)) return false;
    return regexPrecedingKeywords.has(prev.value);
  }
  if (prev.value === "]" || prev.value === "++" || prev.value === "--") {
    return false;
  }
  if (prev.value === ")") {
    return prevClosedConditionParen;
  }
  return true;
}

function tokenizeJs(code: string): JsToken[] {
  const tokens: JsToken[] = [];
  const templateBraceStack: number[] = [];
  const parenConditionStack: boolean[] = [];
  let prevClosedConditionParen = false;
  let i = 0;
  const n = code.length;

  while (i < n) {
    const ch = code[i]!;
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f" || ch === "\v" || ch === "\uFEFF") {
      i++;
      continue;
    }
    if (ch === "/" && code[i + 1] === "/") {
      i += 2;
      while (i < n && code[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && code[i + 1] === "*") {
      i += 2;
      while (i < n && !(code[i] === "*" && code[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    if (ch === "/" && canStartRegex(tokens, prevClosedConditionParen)) {
      const start = i;
      i++;
      let inCharClass = false;
      while (i < n) {
        const cur = code[i]!;
        if (cur === "\\") {
          i += 2;
          continue;
        }
        if (cur === "[") {
          inCharClass = true;
        } else if (cur === "]") {
          inCharClass = false;
        } else if (cur === "/" && !inCharClass) {
          i++;
          break;
        } else if (cur === "\n" || cur === "\r") {
          break;
        }
        i++;
      }
      while (i < n && /[A-Za-z]/.test(code[i]!)) i++;
      tokens.push({ kind: "regex", value: code.slice(start, i) });
      prevClosedConditionParen = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let value = "";
      i++;
      while (i < n && code[i] !== quote) {
        if (code[i] === "\\") {
          const decoded = decodeEscape(code, i);
          value += decoded.value;
          i = decoded.nextIndex;
          continue;
        }
        value += code[i];
        i++;
      }
      if (i < n && code[i] === quote) i++;
      tokens.push({ kind: "string", value });
      prevClosedConditionParen = false;
      continue;
    }
    if (ch === "`") {
      const seg = readTemplateSegment(code, i + 1);
      tokens.push({ kind: "template", value: seg.value, hasSubstitution: seg.endedWithSubstitution });
      if (seg.endedWithSubstitution) {
        tokens.push({ kind: "punct", value: "${" });
        templateBraceStack.push(0);
      }
      i = seg.nextIndex;
      prevClosedConditionParen = false;
      continue;
    }
    if (ch === "{") {
      if (templateBraceStack.length > 0) {
        templateBraceStack[templateBraceStack.length - 1] = templateBraceStack[templateBraceStack.length - 1]! + 1;
      }
      tokens.push({ kind: "punct", value: "{" });
      i++;
      prevClosedConditionParen = false;
      continue;
    }
    if (ch === "}") {
      if (templateBraceStack.length > 0) {
        const depth = templateBraceStack[templateBraceStack.length - 1]!;
        if (depth === 0) {
          templateBraceStack.pop();
          tokens.push({ kind: "punct", value: "}" });
          const seg = readTemplateSegment(code, i + 1);
          tokens.push({ kind: "template", value: seg.value, hasSubstitution: true });
          if (seg.endedWithSubstitution) {
            tokens.push({ kind: "punct", value: "${" });
            templateBraceStack.push(0);
          }
          i = seg.nextIndex;
          prevClosedConditionParen = false;
          continue;
        }
        templateBraceStack[templateBraceStack.length - 1] = depth - 1;
      }
      tokens.push({ kind: "punct", value: "}" });
      i++;
      prevClosedConditionParen = false;
      continue;
    }
    if ((ch >= "0" && ch <= "9") || (ch === "." && i + 1 < n && code[i + 1]! >= "0" && code[i + 1]! <= "9")) {
      const start = i;
      i++;
      while (i < n) {
        const cur = code[i]!;
        if (/[0-9A-Za-z_.]/.test(cur)) {
          if ((cur === "e" || cur === "E") && (code[i + 1] === "+" || code[i + 1] === "-")) {
            i += 2;
            continue;
          }
          i++;
          continue;
        }
        break;
      }
      tokens.push({ kind: "number", value: code.slice(start, i) });
      prevClosedConditionParen = false;
      continue;
    }
    if (isIdentifierStart(ch)) {
      const start = i;
      i++;
      while (i < n && isIdentifierPart(code[i]!)) i++;
      tokens.push({ kind: "id", value: code.slice(start, i) });
      prevClosedConditionParen = false;
      continue;
    }
    if (ch === "(") {
      const prev = tokens[tokens.length - 1];
      const beforePrev = tokens[tokens.length - 2];
      const isConditionParen = prev?.kind === "id" && conditionParenKeywords.has(prev.value) && !isDotPunct(beforePrev);
      parenConditionStack.push(isConditionParen);
      tokens.push({ kind: "punct", value: "(" });
      i++;
      prevClosedConditionParen = false;
      continue;
    }
    if (ch === ")") {
      prevClosedConditionParen = parenConditionStack.pop() ?? false;
      tokens.push({ kind: "punct", value: ")" });
      i++;
      continue;
    }
    if (ch === "?" && code[i + 1] === "." && !(i + 2 < n && code[i + 2]! >= "0" && code[i + 2]! <= "9")) {
      tokens.push({ kind: "punct", value: "?." });
      i += 2;
      prevClosedConditionParen = false;
      continue;
    }
    if (
      (ch === "+" && code[i + 1] === "+")
      || (ch === "-" && code[i + 1] === "-")
      || (ch === "=" && code[i + 1] === ">")
      || (ch === "/" && code[i + 1] === "=")
    ) {
      tokens.push({ kind: "punct", value: code.slice(i, i + 2) });
      i += 2;
      prevClosedConditionParen = false;
      continue;
    }
    tokens.push({ kind: "punct", value: ch });
    i++;
    prevClosedConditionParen = false;
  }

  return tokens;
}

function validateBundleTokens(
  jsBody: string,
  errors: string[],
  checkSpecifier: (specifier: string, kind: string) => void,
): void {
  const tokens = tokenizeJs(jsBody);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    const prev = tokens[i - 1];
    const prev2 = tokens[i - 2];
    const next = tokens[i + 1];
    const next2 = tokens[i + 2];
    const next3 = tokens[i + 3];
    const next4 = tokens[i + 4];

    if (tok.kind === "id" && tok.value === "import" && !isDotPunct(prev)) {
      if (next?.kind === "punct" && next.value === "(") {
        if (next2?.kind === "string" && next3?.kind === "punct" && next3.value === ")") {
          checkSpecifier(next2.value, "dynamic import");
        } else {
          errors.push("Dynamic import() must use a single static node:* string literal specifier.");
        }
      } else if (isDotPunct(next) && next2?.kind === "id" && next2.value === "meta") {
        if (
          next3?.kind !== "punct" || next3.value !== "."
          || next4?.kind !== "id" || !["url", "filename", "dirname"].includes(next4.value)
        ) {
          errors.push("Forbidden import.meta reference (only direct import.meta.url, import.meta.filename, and import.meta.dirname are allowed for Node 24 compatibility).");
        }
      }
    } else if (tok.kind === "id" && (tok.value === "createRequire" || /^__require\d*$/.test(tok.value))) {
      errors.push(`Standalone ESM bundle must not use CommonJS require shims (${tok.value}).`);
    } else if (tok.kind === "id" && tok.value === "require" && !isDotPunct(prev)) {
      if (
        (next?.kind === "punct" && next.value === "(")
        || (next?.kind === "punct" && next.value === "?." && next2?.kind === "punct" && next2.value === "(")
      ) {
        errors.push("Standalone ESM bundle must not call CommonJS require().");
      } else if (
        isDotPunct(next)
        && next2?.kind === "id"
        && (
          (next3?.kind === "punct" && next3.value === "(")
          || (next3?.kind === "punct" && next3.value === "?." && next4?.kind === "punct" && next4.value === "(")
        )
      ) {
        errors.push(`Standalone ESM bundle must not call require.${next2.value}().`);
      }
    } else if (tok.kind === "id" && globalObjectNames.has(tok.value) && !isDotPunct(prev)) {
      if (isDotPunct(next) && next2?.kind === "id" && next2.value === "Bun") {
        errors.push(`Forbidden Bun runtime reference: ${tok.value}.Bun.`);
      } else if (
        (next?.kind === "punct" && next.value === "[" && next2?.kind === "string" && next2.value === "Bun")
        || (next?.kind === "punct" && next.value === "?." && next2?.kind === "punct" && next2.value === "[" && next3?.kind === "string" && next3.value === "Bun")
      ) {
        errors.push(`Forbidden Bun runtime reference: ${tok.value}["Bun"].`);
      }
    } else if (tok.kind === "id" && tok.value === "process" && !isDotPunct(prev) && isDotPunct(next) && next2?.kind === "id") {
      if (next2.value === "isBun") {
        errors.push("Forbidden Bun runtime reference: process.isBun.");
      } else if (next2.value === "versions" && isDotPunct(next3) && next4?.kind === "id" && next4.value === "bun") {
        errors.push("Forbidden Bun runtime reference: process.versions.bun.");
      }
    } else if (tok.kind === "id" && tok.value === "Bun") {
      const isPropertyAccessName = isDotPunct(prev);
      const isObjectPropertyKey =
        prev?.kind === "punct"
        && (prev.value === "{" || prev.value === ",")
        && next?.kind === "punct"
        && next.value === ":";
      if (!isPropertyAccessName && !isObjectPropertyKey) {
        errors.push("Forbidden Bun runtime reference: Bun global.");
      }
    } else if (tok.kind === "string") {
      const isImportExportSpecifier =
        (prev?.kind === "id" && (prev.value === "from" || prev.value === "import"))
        || (prev?.kind === "punct" && prev.value === "(" && prev2?.kind === "id" && prev2.value === "import");
      if (!isImportExportSpecifier) {
        if (tok.value === "bun") {
          errors.push('Forbidden Bun runtime reference: "bun" literal.');
        } else if (tok.value.startsWith("bun:")) {
          errors.push(`Forbidden Bun runtime reference: "${tok.value}" literal.`);
        }
      }
    } else if (tok.kind === "template") {
      if (!tok.hasSubstitution) {
        if (tok.value === "bun") {
          errors.push('Forbidden Bun runtime reference: "bun" literal.');
        } else if (tok.value.startsWith("bun:")) {
          errors.push(`Forbidden Bun runtime reference: "${tok.value}" literal.`);
        }
      } else if (tok.value.includes("bun:")) {
        errors.push('Forbidden Bun runtime reference: "bun:" in template literal.');
      }
    }
  }
}

export interface BuildCliOptions {
  readonly packageRoot?: string;
  readonly outDir?: string;
}

export interface BundleValidationResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly imports: readonly string[];
}

export interface BuildCliResult {
  readonly outDir: string;
  readonly outFile: string;
  readonly relativePath: string;
  readonly bytes: number;
  readonly imports: readonly string[];
}

function isSupportedNodeBuiltin(specifier: string): boolean {
  return specifier.startsWith("node:") && specifier !== "node:bun" && isBuiltin(specifier);
}

export function validateCliBundleSource(source: string): BundleValidationResult {
  const errors: string[] = [];
  const imports = new Set<string>();

  if (source.startsWith("\uFEFF")) {
    errors.push("Bundle must not start with a UTF-8 BOM before the shebang.");
  }
  if (!source.startsWith(POSIX_NODE_SHEBANG)) {
    errors.push('Bundle must start with exact POSIX Node shebang "#!/usr/bin/env node\\n".');
  } else {
    const afterFirstLine = source.slice(POSIX_NODE_SHEBANG.length);
    if (afterFirstLine.startsWith("#!")) {
      errors.push("Bundle must not contain duplicate shebang lines.");
    }
  }
  if (source.includes("\r")) {
    errors.push("Bundle must use strict LF (\\n) line endings; found CR (\\r).");
  }
  if (!source.endsWith("\n")) {
    errors.push("Bundle must end with an LF newline.");
  }

  const checkSpecifier = (specifier: string, kind: string): void => {
    if (specifier === "bun" || specifier.startsWith("bun:")) {
      errors.push(`Forbidden Bun module ${kind}: "${specifier}".`);
      return;
    }
    if (!specifier.startsWith("node:")) {
      errors.push(`Non-builtin module ${kind} is forbidden (only node:* imports allowed): "${specifier}".`);
      return;
    }
    if (!isSupportedNodeBuiltin(specifier)) {
      errors.push(`Unknown or unsupported Node builtin ${kind}: "${specifier}".`);
      return;
    }
    imports.add(specifier);
  };

  const jsBody = source.startsWith(POSIX_NODE_SHEBANG) ? source.slice(POSIX_NODE_SHEBANG.length) : source;
  try {
    const transpiler = new Bun.Transpiler({ loader: "js" });
    for (const entry of transpiler.scanImports(jsBody)) {
      if (entry.kind === "require-call" || entry.kind === "require-resolve") {
        errors.push(`Standalone ESM bundle must not use CommonJS ${entry.kind}: "${entry.path}".`);
      } else {
        checkSpecifier(entry.path, entry.kind);
      }
    }
  } catch (error) {
    errors.push(`Bundle JavaScript syntax check failed: ${error instanceof Error ? error.message : String(error)}`);
  }

  validateBundleTokens(jsBody, errors, checkSpecifier);

  const uniqueErrors = Array.from(new Set(errors));
  return {
    ok: uniqueErrors.length === 0,
    errors: uniqueErrors,
    imports: Array.from(imports).sort(),
  };
}

export function assertValidCliBundle(source: string): { readonly imports: readonly string[] } {
  const result = validateCliBundleSource(source);
  if (!result.ok) {
    throw new Error(`Invalid CLI bundle:\n${result.errors.map((err) => `  - ${err}`).join("\n")}`);
  }
  return { imports: result.imports };
}

function normalizeBundleSource(raw: string): string {
  const withoutBom = raw.replace(/^\uFEFF/, "");
  const lfOnly = withoutBom.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const withoutLeadingShebangs = lfOnly.replace(/^(?:#![^\n]*\n)+/, "");
  const withoutLeadingBanner = withoutLeadingShebangs.startsWith(CLI_LICENSE_BANNER)
    ? withoutLeadingShebangs.slice(CLI_LICENSE_BANNER.length)
    : withoutLeadingShebangs;
  const withHeader = `${POSIX_NODE_SHEBANG}${CLI_LICENSE_BANNER}${withoutLeadingBanner}`;
  return withHeader.endsWith("\n") ? withHeader : `${withHeader}\n`;
}

export async function buildCliBundle(options: BuildCliOptions = {}): Promise<BuildCliResult> {
  const packageRoot = resolve(options.packageRoot ?? defaultPackageRoot);
  const outDir = resolve(options.outDir ?? join(packageRoot, CLI_BUILD_DIR_NAME));
  const entryPath = join(packageRoot, CLI_ENTRY_RELATIVE_PATH);
  const outFile = join(outDir, CLI_BUNDLE_FILENAME);

  if (outDir === packageRoot) {
    throw new Error("CLI build output directory must not equal packageRoot.");
  }

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const buildResult = await Bun.build({
    entrypoints: [entryPath],
    target: "node",
    format: "esm",
    splitting: false,
    minify: false,
    sourcemap: "none",
  });

  if (!buildResult.success) {
    const details = buildResult.logs.map((log) => log.message).join("\n");
    throw new Error(`Bun.build failed for ${entryPath}${details ? `:\n${details}` : ""}`);
  }
  if (buildResult.outputs.length !== 1) {
    throw new Error(`Expected exactly 1 standalone CLI bundle output, received ${buildResult.outputs.length}.`);
  }

  const rawText = await buildResult.outputs[0]!.text();
  const normalized = normalizeBundleSource(rawText);
  const { imports } = assertValidCliBundle(normalized);

  writeFileSync(outFile, normalized, { encoding: "utf8", mode: 0o755 });
  if (process.platform !== "win32") {
    chmodSync(outFile, 0o755);
  }

  const emittedEntries = readdirSync(outDir);
  if (emittedEntries.length !== 1 || emittedEntries[0] !== CLI_BUNDLE_FILENAME) {
    throw new Error(`Expected ${outDir} to contain only ${CLI_BUNDLE_FILENAME}, found: ${emittedEntries.join(", ")}`);
  }

  return {
    outDir,
    outFile,
    relativePath: CLI_BUNDLE_RELATIVE_PATH,
    bytes: Buffer.byteLength(normalized, "utf8"),
    imports,
  };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length > 0) {
    console.error("Usage: bun scripts/build-cli.ts");
    process.exitCode = 2;
  } else {
    try {
      const built = await buildCliBundle();
      console.log(`PASS built ${built.relativePath} (${built.bytes} bytes, ${built.imports.length} node:* imports).`);
    } catch (error) {
      console.error(`FAIL build-cli: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    }
  }
}
