+++
title = "formal-verification"
description = "The skill can model a property within explicit bounds, audit an existing Lean 4 theorem, or reassess saved audit evidence."
weight = 18

[extra]
id = "formal-verification"
category = "Verify"
source_group = "engineering"
icon = "proof"
keywords = "Lean 4 Lean4 Lake proof audit lean-audit --file --theorem --facts saved evidence trust findings axioms sorry TLA+ model checking Mermaid charts"
summary = "The skill can model a property within explicit bounds, audit an existing Lean 4 theorem, or reassess saved audit evidence."
when = "Use a model to check if two workers can claim the same job. For a Lean audit, check that your copy includes scripts/lean-audit.ts. CStacked v0.0.3 does not include the Lean audit scripts. Supply the .lean file, theorem name and promise for a source check. Supply facts.json to reassess an earlier audit without Lean. Saved facts give no new evidence about the current source."
output = "A model report maps transitions to code and records bounds, assumptions, trigger reachability and counterexamples. A Lean audit gives you report.md and facts.json. Read the trust findings and check kernel replay (leanchecker --fresh) separately from elaboration. Replay skips unsafe and partial declarations. If replay is unavailable, the audit can return PASS when all other checks pass. If the kernel rejects a declaration in the module or its imports, the result is ISSUES unless BLOCKED takes precedence. If the checker crashes or times out, the result is BLOCKED."
example = "Use formal-verification to audit Demo.addZero in Demo.lean. Check that adding zero on the right preserves each natural number. Give me the report, saved facts and kernel replay status."
authority = "A bounded check cannot prove that the entire system is correct. Use only trusted code. For a source audit, use local Lean v4.37.1 and Lake. Both must report the same Lean version and match any lean-toolchain pin. The audit returns BLOCKED if a tool is missing or the version is unsupported. The agent does not install tools automatically."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/formal-verification/SKILL.md"
install_cmd = "bunx {pkg_spec} install --skill formal-verification --agent universal"
+++
