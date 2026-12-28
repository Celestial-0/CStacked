import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkDependencyAxioms, checkProofTree } from "./consistency.ts";
import { EXIT_CODES } from "./schema.ts";
import type {
  AuditVerdict,
  ChartBudget,
  FactsDocument,
  OutsideTcbEntry,
  VerdictExitCode,
} from "./schema.ts";
import { analyzeTrust, formatDoubtPath, isCoreStdlibCompilerAttr } from "./trust.ts";
import type { TrustAnalysis } from "./trust.ts";

export const SAVED_FACTS_NOTICE = "Saved facts only. The audit did not run Lean or leanchecker. The audit did not check the current source.";

export interface RenderedCharts {
  readonly lemmasMermaid: string;
  readonly proofMermaid?: string;
  readonly lemmaBudget: ChartBudget;
  readonly proofBudget?: ChartBudget;
  readonly partialCoverageNotes?: readonly string[];
}

export function proofCoverageNotes(facts: FactsDocument): string[] {
  const notes = new Set<string>();
  for (const root of facts.proofRoots) {
    if (root.partialCoverageNote) notes.add(root.partialCoverageNote);
  }
  for (const decl of facts.declarations) {
    if (decl.hasTermModePortion) notes.add(`Declaration ${decl.name} contains term-mode proof portions omitted from tactic steps.`);
  }
  for (const node of facts.proofNodes) {
    if (node.partialCoverage) notes.add(`Step ${node.id} (${node.label}) omits term-mode details.`);
  }
  return [...notes];
}

export function buildOutsideTcbChecklist(facts: FactsDocument): readonly OutsideTcbEntry[] {
  const metaDecls = facts.declarations.filter((d) => d.isMeta).map((d) => d.name);
  const metaDetail = metaDecls.length > 0
    ? `Meta declarations (${metaDecls.length}): ${metaDecls.toSorted().join(", ")}. Meta code and initializers run during elaboration, outside the kernel proof check.`
    : "The extractor reported no meta declarations. Lean initializers can still run during elaboration, outside the kernel proof check.";
  const stdlibCompilerAttrs = facts.declarations
    .flatMap((d) =>
      d.escapes
        .filter((e) => isCoreStdlibCompilerAttr(d, e))
        .map((e) => `${d.name} (${e} in ${d.moduleName ?? "Init"})`),
    )
    .toSorted();
  const kernelDetail = stdlibCompilerAttrs.length > 0
    ? `A clean audit assumes that the Lean kernel, elaborator, compiler, host OS, and hardware work correctly. The kernel checks the imported Init definitions in this list. Their runtime compiler attributes do not cause a trust finding. ${stdlibCompilerAttrs.join(", ")}.`
    : "A clean audit assumes that the Lean kernel, elaborator, compiler, host OS, and hardware work correctly.";

  const viewEntry: OutsideTcbEntry = facts.snapshot.viewDigest || facts.request.viewPath
    ? {
        id: "view-execution",
        title: "Executed --view TypeScript overlay",
        status: "disclosed",
        detail: `The audit ran ${facts.request.viewPath ?? "<view>"} (digest: ${facts.snapshot.viewDigest ?? "unavailable"}). The overlay runs outside the Lean trusted computing base. The audit checks the overlay format and rejects attempts to hide protected nodes.`,
      }
    : {
        id: "view-execution",
        title: "Executed --view TypeScript overlay",
        status: "not-applicable",
        detail: "This report uses no --view overlay.",
      };

  const replay = facts.replay;
  const replayEntry: OutsideTcbEntry = {
    id: "replay-availability",
    title: "Separate kernel replay (leanchecker --fresh)",
    status: replay.simulated || replay.status === "unavailable" || replay.status === "failed" ? "missing" : "disclosed",
    detail: facts.inputMode === "facts"
      ? `Recorded result: ${replay.status}${replay.simulated ? " (simulated)" : ""}. No replay ran for this report.`
      : replay.simulated || facts.evidenceKind !== "live-lean"
        ? `Test evidence only. Replay status: ${replay.status}.`
        : replay.detail ?? `Separate leanchecker --fresh replay status: ${replay.status}.`,
  };

  return [
    {
      id: "meta-and-initializers",
      title: "Meta declarations and initializers",
      status: "disclosed",
      detail: metaDetail,
    },
    {
      id: "plugins",
      title: "Lean plugins and native shared libraries",
      status: "disclosed",
      detail: "Any loaded Lean plugins execute native code outside the kernel proof check.",
    },
    {
      id: "lake-scripts",
      title: "Lake configuration and build scripts",
      status: "disclosed",
      detail: "Lakefiles and build scripts execute outside the Lean kernel during package preparation.",
    },
    {
      id: "lean-kernel-and-compiler",
      title: "Lean kernel, elaborator, compiler, and host OS",
      status: "disclosed",
      detail: kernelDetail,
    },
    {
      id: "statement-vs-intent",
      title: "Formal statement vs. human intent",
      status: "disclosed",
      detail: "The kernel checks the proof against the formal statement. Compare the statement with the intended result. Check implicit arguments, coercions, and notation.",
    },
    viewEntry,
    replayEntry,
  ];
}

export function evaluateFactsDocument(input: FactsDocument): {
  readonly document: FactsDocument;
  readonly analysis: TrustAnalysis;
} {
  const analysis = analyzeTrust(input);
  const { check: axiomCheck, limits: dependencyLimits } = checkDependencyAxioms(input, analysis);
  const treeCheck = checkProofTree(input.proofGoals, input.proofNodes, input.proofRoots, input.proofEvidence?.finalStates ?? [], input.evidenceKind);
  const consistency = [axiomCheck, treeCheck] as const;

  const blockedReasons = [...input.blockedReasons, ...analysis.blockedReasons];
  if (input.snapshot.mutationDetected) {
    blockedReasons.push("An audited source or configuration file changed during execution.");
  }
  for (const check of consistency) {
    if (!check.passed) {
      blockedReasons.push(`Self-consistency check "${check.name}" failed: ${check.details.join(" ")}`);
    }
  }

  let verdict: AuditVerdict;
  let exitCode: VerdictExitCode;
  if (blockedReasons.length > 0) {
    verdict = "BLOCKED";
    exitCode = EXIT_CODES.BLOCKED;
  } else if (analysis.findings.length > 0 || input.replay.status === "rejected") {
    verdict = "ISSUES";
    exitCode = EXIT_CODES.ISSUES;
  } else {
    verdict = "PASS";
    exitCode = EXIT_CODES.PASS;
  }

  const outsideTcb = buildOutsideTcbChecklist({
    ...input,
    findings: analysis.findings,
    consistency,
  });

  const limits = [...new Set([...input.limits, ...dependencyLimits])];
  if (input.inputMode === "facts" && !limits.includes(SAVED_FACTS_NOTICE)) limits.unshift(SAVED_FACTS_NOTICE);
  if (input.evidenceKind !== "live-lean") {
    const label = input.evidenceKind === "offline-fixture"
      ? "Offline fixture evidence only. Lean did not run."
      : "Offline stub-command evidence only. Lean did not run.";
    if (!limits.includes(label)) limits.unshift(label);
  }
  if (input.replay.status === "unavailable") {
    const note = "The optional leanchecker --fresh replay was unavailable. The verdict uses elaboration evidence only.";
    if (!limits.includes(note)) limits.push(note);
  }

  // Keep the extractor's target, even on disagreement. A later --facts audit
  // needs both that name and the selector to detect the same inconsistency.
  const document: FactsDocument = {
    ...input,
    findings: analysis.findings,
    consistency,
    outsideTcb,
    limits,
    verdict,
    exitCode,
    blockedReasons: [...new Set(blockedReasons)],
  };

  return { document, analysis };
}

function leanCode(text: string): string {
  const code = text.replace(/\r?\n/g, " ").trim();
  if (!code.includes("`")) return `\`${code}\``;
  const longest = [...code.matchAll(/`+/g)].reduce((max, [run]) => Math.max(max, run.length), 0);
  const fence = "`".repeat(longest + 1);
  return `${fence} ${code} ${fence}`;
}

function formatBudgetLine(label: string, budget: ChartBudget | undefined): string {
  if (!budget) return `- ${label}: not generated`;
  const override = budget.doubtOverride ? " (the chart exceeds the limit to show all protected nodes)" : "";
  const viewHidden = budget.viewHidden > 0 ? `, view-hidden ${budget.viewHidden}` : "";
  return `- ${label}: drawn ${budget.drawn} / hidden ${budget.hidden} / total ${budget.total} (nominal cap ${budget.nominalCap}${viewHidden})${override}`;
}

export function renderReportMarkdown(facts: FactsDocument, charts?: RenderedCharts): string {
  const byName = new Map(facts.declarations.map((d) => [d.name, d]));
  const targetDecl = byName.get(facts.target);
  const lines: string[] = [];
  const saved = facts.inputMode === "facts";

  // 1. Verdict (contract-first)
  lines.push(`# Lean 4 Trust Audit Report: ${facts.target || facts.request.theorem || "(unresolved)"}`);
  lines.push("");
  if (saved) lines.push(`> **${SAVED_FACTS_NOTICE}**`, "");
  lines.push(`**Verdict:** ${facts.verdict} (exit code ${facts.exitCode})`);
  lines.push(`**${saved ? "Recorded evidence kind" : "Evidence kind"}:** ${facts.evidenceKind}`);
  if (facts.blockedReasons.length > 0) {
    lines.push("");
    lines.push("### Blocked reasons");
    for (const reason of facts.blockedReasons) lines.push(`- ${reason}`);
  }
  lines.push("");

  // 2. Stated contract and harm
  lines.push("## 1. Stated contract and harm");
  lines.push("");
  lines.push(`- **Target theorem:** ${facts.target || facts.request.theorem || "(none)"}`);
  if (facts.request.targetPath) lines.push(`- **${saved ? "Recorded source file" : "Source file"}:** ${leanCode(facts.request.targetPath)}`);
  if (facts.target !== facts.request.theorem) lines.push(`- **Requested selector:** ${leanCode(facts.request.theorem)}`);
  lines.push(`- **Stated promise:** ${facts.request.promise ?? "(not supplied)"}`);
  const replayLimit = facts.replay.simulated ? " (simulated, no kernel check)" : facts.evidenceKind !== "live-lean"
    ? " (recorded offline evidence only)"
    : facts.replay.status === "unavailable" ? " (no separate kernel check ran)" : "";
  lines.push(`- **${saved ? "Recorded kernel replay" : "Kernel replay"}:** ${facts.replay.status}${replayLimit}. See section 6 for details.`);
  const first = facts.findings[0];
  if (first) {
    const scope = first.category === "replay-rejection"
      ? "Replay covers the module and its imports. The failing declaration can be outside the theorem's dependencies."
      : `Shortest path: ${leanCode(formatDoubtPath(first.path))}.`;
    lines.push(`- **First finding of ${facts.findings.length}:** ${first.category}. ${scope}`);
    if (first.path.length > 1) {
      lines.push("  Each link identifies a dependency. `proof` follows a theorem body. `via def` follows a type, constructor or definition.");
    }
  }
  lines.push(`- **Harm if false:** ${facts.request.harm ?? "(not supplied)"}`);
  lines.push(`- **Contract notes:** ${facts.request.contractNotes ?? "(none)"}`);
  lines.push(`- **Stated assumptions:** ${facts.request.assumptions.length > 0 ? facts.request.assumptions.join(" · ") : "(none supplied)"}`);
  lines.push("");

  // 3. Statement and fidelity note
  lines.push("## 2. Statement and fidelity note");
  lines.push("");
  lines.push(`- **Pretty-printed statement:** ${targetDecl?.statement ? leanCode(targetDecl.statement) : "(unavailable)"}`);
  if (targetDecl?.rawStatement) {
    lines.push(`- **Raw source statement:** ${leanCode(targetDecl.rawStatement)}`);
  }
  if (targetDecl?.span) {
    lines.push(`- **Declaration span:** ${targetDecl.span.file}:${targetDecl.span.line}:${targetDecl.span.column}`);
  }
  if (targetDecl?.docstring) {
    lines.push(`- **Docstring:** ${targetDecl.docstring}`);
  }
  lines.push("- **Fidelity note:** Compare the raw source statement with the stated contract. The printed statement can hide implicit arguments, coercions, instance choices, and custom notation. Different names for bound variables can still give equivalent statements.");
  lines.push("");

  // 4. Plain-language proof outline
  lines.push("## 3. Proof outline");
  lines.push("");
  if (facts.proofRoots.length === 0) {
    lines.push("- The audit record contains no proof root or checked term.");
  } else {
    for (const root of facts.proofRoots) {
      lines.push(`- **${root.declaration}** (${root.kind} root \`${root.id}\`, ${root.coverage} coverage)`);
    }
  }
  lines.push("");
  lines.push("### Observed Lean proof-state evidence");
  lines.push("");
  if (facts.proofGoals.length === 0 && facts.proofNodes.length === 0) {
    lines.push("- The audit record contains no goal transitions.");
  } else {
    for (const goal of facts.proofGoals) {
      const hypotheses = goal.hypotheses.length > 0 ? ` · hypotheses: ${goal.hypotheses.join(", ")}` : " · hypotheses: (none)";
      lines.push(`- Goal \`${goal.id}\` (${goal.status}, root \`${goal.rootId}\`): ${leanCode(goal.statement)}${hypotheses}`);
    }
    for (const node of facts.proofNodes) {
      const before = node.goalsBefore.length > 0 ? node.goalsBefore.join(", ") : "(none)";
      const after = node.goalsAfter.length > 0 ? node.goalsAfter.join(", ") : "(none)";
      const closed = node.transitionEvidence && node.transitionEvidence.closedMVars.length > 0
        ? ` · closed: ${node.transitionEvidence.closedMVars.join(", ")}`
        : "";
      const evidence = node.transitionEvidence ? ` · evidence: ${node.transitionEvidence.source}` : node.termEvidence ? ` · evidence: ${node.termEvidence.source}` : "";
      const action = leanCode(node.termEvidence?.expression ?? node.label);
      lines.push(`- Step \`${node.id}\` ${action} (${node.status}, root \`${node.rootId}\`, parent \`${node.parentId ?? "none"}\`): ${before} → ${after}${closed}${evidence}`);
    }
    for (const finalState of facts.proofEvidence?.finalStates ?? []) {
      const open = finalState.finalOpenMVars.length > 0 ? finalState.finalOpenMVars.join(", ") : "(none)";
      lines.push(`- Final root \`${finalState.rootId}\` (${finalState.source}) · open metavariables: ${open}`);
    }
  }
  const mutualGroups = [...new Set(facts.declarations.map((d) => d.mutualGroup).filter((g): g is string => Boolean(g)))].toSorted();
  if (mutualGroups.length > 0) {
    lines.push(`- **Mutual groups:** ${mutualGroups.join(", ")}`);
  }
  for (const note of charts?.partialCoverageNotes ?? proofCoverageNotes(facts)) {
    lines.push(`- **Partial coverage:** ${note}`);
  }
  lines.push("");

  // 5. Outside-the-TCB checklist
  lines.push("## 4. Outside-the-TCB checklist");
  lines.push("");
  lines.push("The Lean kernel is part of the trusted computing base (TCB). This checklist also identifies code that runs outside the kernel proof check.", "");
  for (const entry of facts.outsideTcb) {
    lines.push(`- **${entry.title}** (${entry.status}): ${entry.detail}`);
  }
  lines.push("");

  // 6. Trust ledger and shortest doubt paths
  lines.push("## 5. Trust ledger and shortest doubt paths");
  lines.push("");
  lines.push(`- **Collected axioms:** ${facts.collectedAxioms.length > 0 ? facts.collectedAxioms.map((a) => `\`${a}\``).join(", ") : "(none)"}`);
  lines.push(`- **Dependency coverage:** ${facts.dependencyCoverage?.status ?? "unspecified"}.`);
  if (facts.dependencyCoverage?.summarizedImports.length) {
    lines.push(`- **Summarized imports:** ${facts.dependencyCoverage.summarizedImports.join(", ")}.`);
  }
  for (const check of facts.consistency) {
    const status = check.passed ? "PASS" : "FAIL";
    const suffix = check.details.length > 0 ? ` — ${check.details.join(" ")}` : "";
    lines.push(`- **Consistency (${check.name}):** ${status}${suffix}`);
  }
  lines.push("");
  if (facts.findings.length === 0) {
    lines.push("The audit recorded no trust findings for the target theorem or its dependencies.");
  } else {
    lines.push("| ID | Category | Declaration | Location | Detail | Shortest path |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const f of facts.findings) {
      const loc = f.span ? `${f.span.file}:${f.span.line}:${f.span.column}` : "(unknown)";
      const cells = f.category === "replay-rejection"
        ? [f.id, f.category, "Module and imports", "See checker output", f.detail, "—"]
        : [f.id, f.category, leanCode(f.declaration), loc, f.detail, leanCode(formatDoubtPath(f.path))];
      const row = cells.map((cell) => cell.replace(/\r\n?|\n/g, "<br>").replaceAll("|", "\\|"));
      lines.push(`| ${row.join(" | ")} |`);
    }
  }
  lines.push("");

  // 7. Kernel replay lane (strictly separate from elaboration)
  lines.push("## 6. Separate kernel replay (`leanchecker --fresh`)");
  lines.push("");
  lines.push("Replay checks the module and its imports in a new environment with the same Lean kernel. It skips unsafe and partial declarations.", "");
  lines.push(`- **${saved ? "Recorded status" : "Status"}:** ${facts.replay.status}${replayLimit}`);
  if (facts.replay.command) lines.push(`- **Command:** \`${facts.replay.command}\``);
  if (facts.replay.version) lines.push(`- **Version:** ${facts.replay.version}`);
  if (facts.replay.detail) lines.push(`- **Detail:** ${facts.replay.detail}`);
  if (facts.replay.output) {
    lines.push("- **Output:**");
    lines.push("```text");
    lines.push(facts.replay.output.trimEnd());
    lines.push("```");
  }
  lines.push("");

  // 8. Provenance, digests, and commands
  lines.push("## 7. Provenance, digests, and commands");
  lines.push("");
  if (saved) lines.push("The toolchain, source hashes, and commands in this section come from the saved audit.", "");
  lines.push(`- **Platform:** ${facts.toolchain.os} / ${facts.toolchain.arch}`);
  lines.push(`- **Toolchain resolution:** ${facts.toolchain.resolutionSource} (allowlist: ${facts.toolchain.allowlistStatus})`);
  if (facts.toolchain.toolchainPin) lines.push(`- **lean-toolchain pin:** ${facts.toolchain.toolchainPin} (${facts.toolchain.toolchainDigest ?? "no digest"})`);
  if (facts.toolchain.leanVersion) lines.push(`- **Lean version:** ${facts.toolchain.leanVersion} (${facts.toolchain.leanPath ?? "path unknown"})`);
  if (facts.toolchain.lakeVersion) lines.push(`- **Lake version:** ${facts.toolchain.lakeVersion} (${facts.toolchain.lakePath ?? "path unknown"})`);
  lines.push(`- **Isolation mode:** ${facts.snapshot.isolationMode} (cleanup: ${facts.snapshot.cleanupStatus})`);
  if (facts.snapshot.gitRevision) lines.push(`- **Git revision:** \`${facts.snapshot.gitRevision}\``);
  if (facts.snapshot.viewDigest) lines.push(`- **--view SHA-256 digest:** \`${facts.snapshot.viewDigest}\``);
  for (const [file, hash] of Object.entries(facts.snapshot.fileHashes)) {
    lines.push(`- **Source hash (${file}):** \`${hash}\``);
  }
  if (facts.commands.length > 0) {
    lines.push("- **Commands:**");
    for (const cmd of facts.commands) lines.push(`  - \`${cmd}\``);
  }
  lines.push("");

  // 9. Chart budgets
  lines.push("## 8. Chart budgets");
  lines.push("");
  lines.push(formatBudgetLine("Lemma chart (`lemmas.mmd`)", charts?.lemmaBudget ?? facts.lemmaBudget));
  lines.push(formatBudgetLine("Proof chart (`proof.mmd`)", charts?.proofBudget ?? facts.proofBudget));
  if (charts) lines.push("The charts give no evidence for hidden nodes.");
  lines.push("");

  // 10. Raw scoped diagnostics & limits
  lines.push("## 9. Raw scoped diagnostics and limits");
  lines.push("");
  if (facts.diagnostics.length === 0) {
    lines.push("- The audit record contains no diagnostics.");
  } else {
    for (const diag of facts.diagnostics) {
      const loc = diag.span ? `${diag.span.file}:${diag.span.line}:${diag.span.column} ` : "";
      lines.push(`- [${diag.severity}] ${loc}${diag.message}`);
    }
  }
  if (facts.limits.length > 0) {
    lines.push("");
    lines.push("### Limits");
    for (const limit of facts.limits) lines.push(`- ${limit}`);
  }
  lines.push("");

  // 11. Charts (always AFTER contract, checklist, trust ledger, replay, digests, budgets)
  if (charts) {
    lines.push("## 10. Charts");
    lines.push("");
    lines.push("### Lemma dependency chart");
    lines.push("");
    lines.push("```mermaid");
    lines.push(charts.lemmasMermaid.trimEnd());
    lines.push("```");
    if (charts.proofMermaid) {
      lines.push("");
      lines.push("### Proof-step chart");
      lines.push("");
      lines.push("```mermaid");
      lines.push(charts.proofMermaid.trimEnd());
      lines.push("```");
    }
    lines.push("");
  }

  return `${lines.join("\n")}\n`;
}

export function writeAuditOutputs(
  outDir: string,
  facts: FactsDocument,
  charts?: RenderedCharts,
): readonly string[] {
  mkdirSync(outDir, { recursive: true });
  const written: string[] = [];

  const finalFacts: FactsDocument = charts
    ? {
        ...facts,
        lemmaBudget: charts.lemmaBudget,
        proofBudget: charts.proofBudget,
      }
    : facts;

  const factsPath = join(outDir, "facts.json");
  writeFileSync(factsPath, `${JSON.stringify(finalFacts, null, 2)}\n`, "utf8");
  written.push(factsPath);

  const reportPath = join(outDir, "report.md");
  writeFileSync(reportPath, renderReportMarkdown(finalFacts, charts), "utf8");
  written.push(reportPath);

  if (charts) {
    const lemmasPath = join(outDir, "lemmas.mmd");
    writeFileSync(lemmasPath, `${charts.lemmasMermaid.trimEnd()}\n`, "utf8");
    written.push(lemmasPath);
    if (charts.proofMermaid) {
      const proofPath = join(outDir, "proof.mmd");
      writeFileSync(proofPath, `${charts.proofMermaid.trimEnd()}\n`, "utf8");
      written.push(proofPath);
    }
  }

  return written;
}
