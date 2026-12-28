import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, delimiter, dirname, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { renderCharts } from "./charts.ts";
import { buildCleanEnv, copyLakeDirectory, detectLakePackage, insideDirectory, prepareLakePackages, runSupervisedProcess, withDisposableWorkspace } from "./isolate.ts";
import type { DisposableWorkspace } from "./isolate.ts";
import { VERIFIED_LEAN_VERSIONS, assertSafeLakeCommand, resolveLocalToolchain } from "./preflight.ts";
import type { VersionProbe } from "./preflight.ts";
import { runLeanCheckerReplay } from "./replay.ts";
import type { ReplayRunner } from "./replay.ts";
import { evaluateFactsDocument, SAVED_FACTS_NOTICE, writeAuditOutputs } from "./report.ts";
import { AUDIT_FORMAT_VERSION, EXIT_CODES, validateFactsDocument } from "./schema.ts";
import type { ExitCode, FactsDocument, ReplayEvidence, ToolchainEvidence } from "./schema.ts";
import { analyzeTrust } from "./trust.ts";
import { applyViewOverlay, loadAndValidateView } from "./view.ts";

export interface CliResult {
  readonly exitCode: ExitCode;
  readonly stdout: string;
  readonly stderr: string;
  readonly outDir?: string;
}

export interface ParsedAuditArgs {
  readonly mode: "help" | "facts" | "lean";
  readonly targetPath?: string;
  readonly factsPath?: string;
  readonly theorem?: string;
  readonly outDir?: string;
  readonly viewPath?: string;
  readonly noCharts?: boolean;
  readonly promise?: string;
  readonly harm?: string;
  readonly assumptions: readonly string[];
  readonly contractNotes?: string;
}

export interface ExtractorResult {
  readonly ok: boolean;
  readonly facts?: unknown;
  readonly command: string;
  readonly error?: string;
  readonly timedOut?: boolean;
  readonly cancelled?: boolean;
}

export interface ExtractorRequest {
  readonly workspace: DisposableWorkspace;
  readonly toolchain: ToolchainEvidence;
  readonly theorem: string;
  readonly env: Readonly<Record<string, string>>;
  readonly signal?: AbortSignal;
  readonly onChildSpawned?: (pid: number) => void;
}

export type AuditExtractor = (request: ExtractorRequest) => Promise<ExtractorResult>;

export interface AuditRunRuntimeOptions {
  readonly environment?: {
    readonly env?: Readonly<Record<string, string | undefined>>;
    readonly platform?: NodeJS.Platform;
    readonly verifiedVersions?: readonly string[];
    readonly probeVersion?: VersionProbe;
  };
  readonly adapters?: {
    readonly extractor?: AuditExtractor;
    readonly replay?: ReplayRunner;
    readonly renderCharts?: typeof renderCharts;
  };
  readonly execution?: {
    readonly signal?: AbortSignal;
    readonly registerCleanup?: (cleanup: () => void) => void;
    readonly onChildSpawned?: (pid: number) => void;
  };
}

export interface AuditRunRuntime {
  run(args: readonly string[]): Promise<CliResult>;
}

export interface AuditRuntimeDeps {
  readonly runtime?: AuditRunRuntime;
}

export function createAuditRunRuntime(options: AuditRunRuntimeOptions = {}): AuditRunRuntime {
  return {
    async run(args) {
      try {
        return await runAuditWithAdapters(args, options);
      } catch (error) {
        return { exitCode: EXIT_CODES.BLOCKED, stdout: "", stderr: `BLOCKED: ${error instanceof Error ? error.message : String(error)}\n` };
      }
    },
  };
}

const productionRuntime = createAuditRunRuntime();

export function runLeanAudit(args: readonly string[], deps: AuditRuntimeDeps = {}): Promise<CliResult> {
  return (deps.runtime ?? productionRuntime).run(args);
}

export const USAGE = `Usage:
  lean-audit.ts --file <target.lean> --theorem <name> [options]
  lean-audit.ts --facts <facts.json> [options]
  lean-audit.ts --help
Options: [--out <dir>] [--no-charts | --view <file.ts>] [--promise <text>] [--harm <text>] [--assumption <text>] [--contract-notes <text>]
With --facts, the audit checks only the saved evidence.
To check the current source, use --file with --theorem.
For --out, select a new or empty directory. Do not write beside the target .lean file.
Without --out, the audit creates a temporary directory.`;

export function parseAuditArgs(args: readonly string[]): { readonly ok: true; readonly value: ParsedAuditArgs } | { readonly ok: false; readonly error: string } {
  try {
    const { values, tokens } = parseArgs({
      args: [...args],
      strict: true,
      allowPositionals: false,
      tokens: true,
      options: {
        help: { type: "boolean" },
        file: { type: "string" },
        facts: { type: "string" },
        theorem: { type: "string" },
        out: { type: "string" },
        view: { type: "string" },
        "no-charts": { type: "boolean" },
        promise: { type: "string" },
        harm: { type: "string" },
        assumption: { type: "string", multiple: true },
        "contract-notes": { type: "string" },
      },
    });

    const seen = new Set<string>();
    for (const token of tokens) {
      if (token.kind !== "option") continue;
      if (token.name === "help") continue;
      if (token.name !== "assumption" && seen.has(token.name)) {
        return { ok: false, error: `Duplicate option --${token.name}.` };
      }
      if (token.name !== "no-charts" && (typeof token.value !== "string" || token.value.length === 0 || token.value.startsWith("--"))) {
        return { ok: false, error: `Supply a non-empty value for --${token.name}. Do not start the value with --.` };
      }
      seen.add(token.name);
    }

    if (values.help) {
      if (args.length !== 1) return { ok: false, error: "Use --help without other options." };
      return { ok: true, value: { mode: "help", assumptions: [] } };
    }

    if (values.file && values.facts) {
      return { ok: false, error: "Select only one input mode. Use --file for source or --facts for saved evidence." };
    }
    if (values.facts && values.theorem) {
      return { ok: false, error: "With --facts, do not use --theorem. The saved facts specify the theorem." };
    }

    if (values.view && values["no-charts"]) {
      return { ok: false, error: "To use --view, remove --no-charts." };
    }
    if (values.view && !values.view.toLowerCase().endsWith(".ts")) {
      return { ok: false, error: "For --view, select a .ts file that uses erasable TypeScript syntax." };
    }

    if (values.facts) {
      return {
        ok: true,
        value: {
          mode: "facts",
          factsPath: values.facts,
          noCharts: values["no-charts"],
          outDir: values.out,
          viewPath: values.view,
          promise: values.promise,
          harm: values.harm,
          assumptions: values.assumption ?? [],
          contractNotes: values["contract-notes"],
        },
      };
    }

    if (!values.file) {
      return { ok: false, error: "Use --file <target.lean> or --facts <facts.json>." };
    }
    if (!values.file.toLowerCase().endsWith(".lean")) {
      return { ok: false, error: "For --file, select a file with the .lean extension." };
    }
    if (!values.theorem || !values.theorem.trim()) {
      return { ok: false, error: "With --file, specify the theorem name with --theorem <name>." };
    }

    return {
      ok: true,
      value: {
        mode: "lean",
        targetPath: values.file,
        noCharts: values["no-charts"],
        theorem: values.theorem.trim(),
        outDir: values.out,
        viewPath: values.view,
        promise: values.promise,
        harm: values.harm,
        assumptions: values.assumption ?? [],
        contractNotes: values["contract-notes"],
      },
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export interface PreparedOutputDir {
  readonly path: string;
  readonly isTemp: boolean;
}

export function prepareOutputDir(
  requestedOutDir: string | undefined,
  targetPath: string | undefined,
): { readonly ok: true; readonly value: PreparedOutputDir } | { readonly ok: false; readonly error: string } {
  if (requestedOutDir === undefined) {
    const tempPath = mkdtempSync(join(tmpdir(), "lean-audit-out-"));
    return { ok: true, value: { path: tempPath, isTemp: true } };
  }

  const resolvedOut = resolve(requestedOutDir);
  if (targetPath !== undefined) {
    const targetDir = dirname(resolve(targetPath));
    const sameDirectory = process.platform === "win32"
      ? resolvedOut.toLowerCase() === targetDir.toLowerCase()
      : resolvedOut === targetDir;
    if (sameDirectory) {
      return {
        ok: false,
        error: `The audit cannot write output beside the target .lean file (${resolvedOut}). Select a different directory.`,
      };
    }
  }

  let stat: ReturnType<typeof lstatSync> | undefined;
  try {
    stat = lstatSync(resolvedOut);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      return { ok: false, error: `Cannot inspect --out directory ${resolvedOut}: ${code ?? String(error)}` };
    }
  }

  if (stat !== undefined) {
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      return { ok: false, error: `The output path ${resolvedOut} is not an ordinary directory. Select a new or empty directory.` };
    }
    const entries = readdirSync(resolvedOut);
    if (entries.length > 0) {
      return { ok: false, error: `The output directory ${resolvedOut} is not empty (entry count: ${entries.length}). Select a new or empty directory.` };
    }
  } else {
    mkdirSync(resolvedOut, { recursive: true });
  }

  return { ok: true, value: { path: resolvedOut, isTemp: false } };
}

export function signalExitCode(signal: "SIGINT" | "SIGTERM"): typeof EXIT_CODES.SIGINT | typeof EXIT_CODES.SIGTERM {
  return signal === "SIGINT" ? EXIT_CODES.SIGINT : EXIT_CODES.SIGTERM;
}

async function prepareLakeModule(sourceRoot: string, request: ExtractorRequest, commands: string[]) {
  const { workspace, toolchain, env, signal, onChildSpawned } = request;
  const args = ["--no-build", "--no-cache", "--keep-toolchain", ...prepareLakePackages(sourceRoot, workspace), "env"];
  const safe = assertSafeLakeCommand(args);
  if (!safe.ok) throw new Error(safe.error);
  commands.push(`${toolchain.lakePath} ${args.join(" ")}`);
  const result = await runSupervisedProcess(toolchain.lakePath!, args, {
    cwd: workspace.path, env: { ...env, GIT_ALLOW_PROTOCOL: "" }, signal, onChildSpawned, timeoutMs: 120000,
  });
  if (result.timedOut || result.cancelled || result.truncated || result.error || result.exitCode !== 0) {
    const detail = result.timedOut ? "timed out" : result.cancelled ? "cancelled" : result.error ?? result.stderr.trim();
    throw new Error(`Cannot resolve the local Lake environment: ${detail || "incomplete output"}`);
  }
  // Only use the search paths. Do not import arbitrary environment variables or
  // let the package's PATH select a different Lean executable.
  const paths = (key: string) => {
    const lines = result.stdout.split(/\r?\n/).filter((line) => line.startsWith(`${key}=`));
    if (lines.length !== 1) throw new Error(`Expected one Lake ${key} entry.`);
    return lines[0]!.slice(key.length + 1).split(delimiter).filter(Boolean).map((p) => resolve(workspace.path, p))
      .filter((p) => !toolchain.sysroot || !insideDirectory(toolchain.sysroot, p));
  };
  const libraries = paths("LEAN_PATH");
  // Lake 5.0 lists dependency libraries before the root package library.
  const library = libraries.at(-1);
  if (!library) throw new Error("Lake did not report a package library directory.");
  for (const dir of libraries) copyLakeDirectory(sourceRoot, workspace, dir);
  const sources = paths("LEAN_SRC_PATH").filter((dir) => insideDirectory(workspace.path, dir) && insideDirectory(dir, workspace.targetPath));
  const source = sources.sort((a, b) => b.length - a.length)[0] ?? workspace.path;
  return { source, library, env: { ...env, LEAN_PATH: libraries.join(delimiter) } };
}

async function runDefaultLeanExtractor({ workspace, toolchain, theorem, env, signal, onChildSpawned }: ExtractorRequest): Promise<ExtractorResult> {
  const extractorPath = join(import.meta.dirname, "Extract.lean");
  const factsOutPath = join(workspace.tempDir, "extracted-facts.json");
  // Run from the copy root so Lean's locations use the same paths as the source hashes.
  const args = ["--run", extractorPath, workspace.targetRelative, theorem, factsOutPath];
  const binary = toolchain.leanPath!;
  const command = `${binary} ${args.join(" ")}`;
  const res = await runSupervisedProcess(binary, args, {
    cwd: workspace.path,
    env,
    timeoutMs: 120000,
    signal,
    onChildSpawned,
  });
  if (res.timedOut || res.cancelled) {
    return {
      ok: false,
      command,
      timedOut: res.timedOut,
      cancelled: res.cancelled,
      error: res.timedOut ? "Lean extraction timed out." : "Lean extraction was cancelled.",
    };
  }
  if (res.error) {
    return { ok: false, command, error: res.error };
  }
  try {
    const raw = JSON.parse(readFileSync(factsOutPath, "utf8")) as unknown;
    return { ok: res.exitCode === 0 || res.exitCode === 2, facts: raw, command, error: res.exitCode === 0 || res.exitCode === 2 ? undefined : res.stderr || res.stdout };
  } catch (error) {
    return {
      ok: false,
      command,
      error: `Extractor did not produce readable format: ${AUDIT_FORMAT_VERSION} JSON (exit ${res.exitCode ?? "null"}): ${error instanceof Error ? error.message : String(error)} ${res.stderr.trim()}`.trim(),
    };
  }
}

async function finalizeAndWrite(
  rawFacts: FactsDocument,
  opts: ParsedAuditArgs,
  out: PreparedOutputDir,
  render = renderCharts,
): Promise<CliResult> {
  const header = out.isTemp ? `Output directory: ${out.path}\n` : "";

  const loadedView = opts.viewPath ? await loadAndValidateView(opts.viewPath) : undefined;
  if (loadedView && !loadedView.ok) {
    return {
      exitCode: EXIT_CODES.BLOCKED,
      stdout: header,
      stderr: `BLOCKED: ${loadedView.error}\n`,
      outDir: out.path,
    };
  }

  const saved = opts.mode === "facts";
  const limits = [...rawFacts.limits];
  if (saved && (rawFacts.request.viewPath || rawFacts.snapshot.viewDigest)) {
    limits.push(`Previous report view: ${rawFacts.request.viewPath ?? "unknown"} (${rawFacts.snapshot.viewDigest ?? "no digest"}).`);
  }
  const enriched: FactsDocument = {
    ...rawFacts,
    inputMode: saved ? "facts" : "file",
    limits,
    lemmaBudget: undefined,
    proofBudget: undefined,
    request: {
      ...rawFacts.request,
      targetPath: opts.targetPath ?? rawFacts.request.targetPath,
      promise: opts.promise ?? rawFacts.request.promise,
      harm: opts.harm ?? rawFacts.request.harm,
      assumptions: opts.assumptions.length > 0 ? opts.assumptions : rawFacts.request.assumptions,
      outDir: out.path,
      viewPath: loadedView?.value.path,
      contractNotes: opts.contractNotes ?? rawFacts.request.contractNotes,
    },
    snapshot: { ...rawFacts.snapshot, viewDigest: loadedView?.value.digest },
  };

  const evaluated = evaluateFactsDocument(enriched);
  let overlay;
  if (loadedView?.ok) {
    const applied = applyViewOverlay(evaluated.document, evaluated.analysis, loadedView.value);
    if (!applied.ok) {
      return {
        exitCode: EXIT_CODES.BLOCKED,
        stdout: header,
        stderr: `BLOCKED: ${applied.error}\n`,
        outDir: out.path,
      };
    }
    overlay = applied.overlay;
  }

  let chartResult: ReturnType<typeof renderCharts> | undefined;
  // There is no reliable root for either diagram if target selection failed.
  if (!opts.noCharts && evaluated.analysis.resolution.ok) {
    try {
      chartResult = render(evaluated.document, evaluated.analysis, overlay);
    } catch (error) {
      chartResult = { ok: false, code: "render-failed", error: error instanceof Error ? error.message : String(error) };
    }
  }
  if (chartResult && !chartResult.ok && chartResult.code !== "render-failed") {
    return {
      exitCode: EXIT_CODES.BLOCKED,
      stdout: header,
      stderr: `BLOCKED: Chart rendering failed (${chartResult.code}): ${chartResult.error}\n`,
      outDir: out.path,
    };
  }
  const warning = chartResult && !chartResult.ok ? `Charts omitted because rendering failed: ${chartResult.error}` : undefined;
  const document = warning ? { ...evaluated.document, limits: [...evaluated.document.limits, warning] } : evaluated.document;
  const written = writeAuditOutputs(out.path, document, chartResult?.ok ? chartResult.charts : undefined);
  const messages = document.blockedReasons.map((r) => `BLOCKED: ${r}\n`);
  if (warning) messages.push(`Warning: ${warning}\n`);

  return {
    exitCode: document.exitCode,
    stdout: `${header}${saved ? SAVED_FACTS_NOTICE + "\n" : ""}Verdict: ${document.verdict} (exit code ${document.exitCode})\nArtifacts: ${written.map((p) => basename(p)).join(", ")}\n`,
    stderr: messages.join(""),
    outDir: out.path,
  };
}

async function runAuditWithAdapters(args: readonly string[], runtime: AuditRunRuntimeOptions): Promise<CliResult> {
  const { environment = {}, execution = {}, adapters = {} } = runtime;
  const parsed = parseAuditArgs(args);
  if (!parsed.ok) {
    return { exitCode: EXIT_CODES.BLOCKED, stdout: "", stderr: `BLOCKED: ${parsed.error}\n${USAGE}\n` };
  }
  const opts = parsed.value;
  if (opts.mode === "help") {
    return { exitCode: EXIT_CODES.PASS, stdout: `${USAGE}\n`, stderr: "" };
  }

  const out = prepareOutputDir(opts.outDir, opts.targetPath);
  if (!out.ok) {
    return { exitCode: EXIT_CODES.BLOCKED, stdout: "", stderr: `BLOCKED: ${out.error}\n` };
  }
  const header = out.value.isTemp ? `Output directory: ${out.value.path}\n` : "";

  if (opts.mode === "facts" && opts.factsPath !== undefined) {
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(resolve(opts.factsPath), "utf8")) as unknown;
    } catch (error) {
      return {
        exitCode: EXIT_CODES.BLOCKED,
        stdout: header,
        stderr: `BLOCKED: Cannot read facts JSON (${opts.factsPath}): ${error instanceof Error ? error.message : String(error)}\n`,
        outDir: out.value.path,
      };
    }
    const validated = validateFactsDocument(raw);
    if (!validated.ok) {
      return {
        exitCode: EXIT_CODES.BLOCKED,
        stdout: header,
        stderr: `BLOCKED: Invalid format: ${AUDIT_FORMAT_VERSION} facts document:\n${validated.errors.map((e) => `- ${e}`).join("\n")}\n`,
        outDir: out.value.path,
      };
    }
    return finalizeAndWrite(validated.value, opts, out.value, adapters.renderCharts);
  }

  // Live or stub-command Lean mode.
  const absTarget = resolve(opts.targetPath!);
  try {
    const stat = lstatSync(absTarget);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      return { exitCode: EXIT_CODES.BLOCKED, stdout: header, stderr: `BLOCKED: Target ${absTarget} must be an ordinary .lean file.\n`, outDir: out.value.path };
    }
  } catch (error) {
    return {
      exitCode: EXIT_CODES.BLOCKED,
      stdout: header,
      stderr: `BLOCKED: Cannot access target .lean file ${absTarget}: ${error instanceof Error ? error.message : String(error)}\n`,
      outDir: out.value.path,
    };
  }

  const pkg = detectLakePackage(absTarget);
  const preflight = resolveLocalToolchain({
    toolchainPath: pkg.toolchainPath,
    env: environment.env,
    platform: environment.platform,
    verifiedVersions: environment.verifiedVersions ?? VERIFIED_LEAN_VERSIONS,
    probeVersion: environment.probeVersion,
  });
  if (!preflight.ok) {
    return {
      exitCode: EXIT_CODES.BLOCKED,
      stdout: header,
      stderr: `${preflight.reasons.map((r) => `BLOCKED: ${r}`).join("\n")}\n`,
      outDir: out.value.path,
    };
  }

  const wsOutcome = await withDisposableWorkspace(
    pkg.root,
    absTarget,
    async (workspace): Promise<FactsDocument> => {
      const toolchain = preflight.evidence;
      const commands: string[] = [];
      const cleanEnv = buildCleanEnv(environment.env ?? process.env, {
        sysroot: toolchain.sysroot,
        tempDir: workspace.tempDir,
      });
      const { signal, onChildSpawned } = execution;
      const request = { workspace, toolchain, theorem: opts.theorem!, env: cleanEnv, signal, onChildSpawned };
      const standaloneLib = join(workspace.tempDir, "olean");
      const { source, library, env } = pkg.isLakePackage
        ? await prepareLakeModule(pkg.root, request, commands)
        : { source: dirname(workspace.targetPath), library: standaloneLib, env: { ...cleanEnv, LEAN_PATH: standaloneLib } };
      const stem = relative(source, workspace.targetPath).slice(0, -".lean".length);
      const parts = stem.split(sep);
      if (parts.some((part) => !part || part.includes(".")) || stem.startsWith("-")) {
        throw new Error(`Cannot identify a unique Lean module for ${workspace.targetRelative}.`);
      }
      const moduleName = parts.join(".");
      const olean = join(library, `${stem}.olean`);
      // Lean resolves the first directory containing the module's top-level name.
      // Keep sibling imports there, but never replay another package or a stale target.
      for (const path of env.LEAN_PATH.split(delimiter)) {
        if (path === library) break;
        if (existsSync(join(path, parts[0]!)) || existsSync(join(path, `${parts[0]}.olean`))) {
          throw new Error(`Lake dependency shadows target module ${moduleName}.`);
        }
      }
      for (const suffix of ["", ".server", ".private"]) rmSync(olean + suffix, { force: true });
      const extracted = await (adapters.extractor ?? runDefaultLeanExtractor)({ ...request, env });
      if (!extracted.ok || extracted.facts === undefined) throw new Error(extracted.error ?? "Extraction failed.");
      const validated = validateFactsDocument(extracted.facts);
      if (!validated.ok) throw new Error(`Extractor emitted invalid format: ${AUDIT_FORMAT_VERSION} JSON:\n${validated.errors.join("\n")}`);
      const facts = validated.value;
      if (facts.request.theorem !== opts.theorem) {
        throw new Error(`Extractor recorded theorem selector "${facts.request.theorem}" instead of "${opts.theorem}".`);
      }
      commands.push(...facts.commands, extracted.command);
      if (facts.blockedReasons.length || facts.moduleHeader) return { ...facts, commands };

      // Lean can expose proof errors through the InfoTree even though it cannot
      // produce an .olean. Only skip compilation for errors in the audited proof.
      if (facts.diagnostics.some((d) => d.severity === "error") && analyzeTrust(facts).findings.some(
        (f) => f.category === "open-goal" || f.category === "synthetic-sorry-error",
      )) {
        const replay: ReplayEvidence = {
          status: "unavailable",
          detail: "Lean reported elaboration errors in the proof or its dependencies. The audit did not compile the module for replay.",
        };
        return { ...facts, replay, commands };
      }

      const proc = { cwd: workspace.path, env, signal, onChildSpawned };
      if (toolchain.leancheckerPath && !adapters.replay) {
        mkdirSync(dirname(olean), { recursive: true });
        const args = ["-R", source, "-o", olean, workspace.targetPath];
        const command = `${toolchain.leanPath} ${args.join(" ")}`;
        commands.push(command);
        const compile = await runSupervisedProcess(toolchain.leanPath!, args, { ...proc, timeoutMs: 120000 });
        if (compile.cancelled) throw new Error("Lean compilation was cancelled.");
        if (compile.exitCode !== 0 || compile.timedOut || compile.error || !existsSync(olean)) {
          const replay: ReplayEvidence = {
            status: "failed", command, version: toolchain.leanVersion,
            output: `${compile.stdout}\n${compile.stderr}`.trim(),
            detail: compile.error ?? (compile.timedOut ? "Lean compilation timed out." : "Lean failed to compile the target into an .olean file for leanchecker --fresh replay."),
          };
          return { ...facts, replay, commands };
        }
      }
      const replay = await runLeanCheckerReplay({ ...proc, toolchain, moduleName }, adapters.replay);
      if (signal?.aborted) throw new Error("Lean replay was cancelled.");
      if (replay.command) commands.push(replay.command);
      return { ...facts, replay, commands };
    },
    execution.registerCleanup,
  );

  if (!wsOutcome.ok || !wsOutcome.value || wsOutcome.cleanupStatus === "failed") {
    const reasons = [
      ...(wsOutcome.error ? [wsOutcome.error] : []),
      ...wsOutcome.mutations,
      ...(wsOutcome.cleanupStatus === "failed" ? [`The audit failed to remove the temporary workspace ${wsOutcome.workspacePath}.`] : []),
    ];
    return {
      exitCode: EXIT_CODES.BLOCKED,
      stdout: header,
      stderr: `${reasons.map((r) => `BLOCKED: ${r}`).join("\n")}\n`,
      outDir: out.value.path,
    };
  }

  const merged: FactsDocument = {
    ...wsOutcome.value,
    toolchain: preflight.evidence,
    limits: pkg.isLakePackage
      ? [...wsOutcome.value.limits, "Lake uses prebuilt imports. The audit did not check these imports against the current dependency sources."]
      : wsOutcome.value.limits,
    snapshot: {
      gitRevision: wsOutcome.gitRevision,
      isolationMode: "disposable-copy",
      cleanupStatus: wsOutcome.cleanupStatus,
      fileHashes: wsOutcome.fileHashes,
      mutationDetected: wsOutcome.mutations.length > 0,
    },
  };

  return finalizeAndWrite(merged, opts, out.value, adapters.renderCharts);
}
