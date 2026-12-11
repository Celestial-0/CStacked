import { buildScopedRequest, parseScopedArgs } from "../../shell/arguments.ts";
import type { CliCommand } from "../../shell/command.ts";
import { EXIT_SUCCESS } from "../../shell/options.ts";
import { assertNotCancelled } from "../../shell/terminal.ts";
import { inspectStatus, type InspectStatusResult, type StatusPlacementReport } from "./index.ts";

const STATUS_HELP = [
  "Usage: cstacked status [options]",
  "",
  "Inspect installed CStacked skills in a project (default), global, or custom directory without modifying files.",
  "",
  "Options:",
  "  -a, --agent <target>     Filter by agent target (universal, codex, claude-code, opencode, cursor); repeatable",
  "  -d, --dir <path>         Custom destination directory (cannot combine with --global or --agent)",
  "  -g, --global             Inspect global installation instead of the current project",
  "  -s, --skill <id>         Filter by skill ID(s); repeatable or comma-separated",
  "  -c, --category <name>    Filter by category (engineering, communication, root); repeatable or comma-separated",
  "  -h, --help               Show help",
  "",
].join("\n");

function formatStatusPlacementLine(placement: StatusPlacementReport): string {
  const badge = `[${placement.status}]`.padEnd(10, " ");
  const targetSuffix = placement.agentTargets.length > 0 ? ` [${placement.agentTargets.join(", ")}]` : "";
  if (placement.status === "outdated") {
    const versionNote = placement.installedPackageVersion
      ? ` (v${placement.installedPackageVersion} -> v${placement.bundledPackageVersion})`
      : "";
    return `    ${badge} ${placement.skillId}${versionNote}${targetSuffix}`;
  }
  const versionNote = placement.installedPackageVersion ? ` (v${placement.installedPackageVersion})` : "";
  if (placement.status === "clean") {
    return `    ${badge} ${placement.skillId}${versionNote}${targetSuffix}`;
  }
  return `    ${badge} ${placement.skillId}${versionNote}${targetSuffix} - ${placement.reason}`;
}

function formatStatusReport(result: InspectStatusResult): string {
  const lines: string[] = [`CStacked status (${result.scope} scope, package v${result.packageVersion}):`];
  if (result.placements.length === 0) {
    lines.push("  No CStacked skill placements found.");
  } else {
    for (const placements of Map.groupBy(result.placements, (placement) => placement.skillsDir).values()) {
      lines.push(`  Target: ${placements[0]!.targetGroup.physicalSkillsDir}`);
      for (const item of placements) lines.push(formatStatusPlacementLine(item));
    }
    lines.push(
      `  Summary: ${result.counts.clean} clean, ${result.counts.outdated} outdated, ${result.counts.edited} edited, ${result.counts.missing} missing, ${result.counts.unknown} unknown`,
    );
  }
  lines.push(`  Manifest: ${result.manifestPath} (${result.manifestState.status === "ok" ? "present" : "missing"})`);
  lines.push("");
  return lines.join("\n");
}

export const statusCommand: CliCommand = {
  name: "status",
  summary: "Inspect installed CStacked skills and detect local drift",
  help: STATUS_HELP,
  run(argv, { options, writeOut }) {
    const parsed = parseScopedArgs("status", argv, { allowForceAndYes: false });
    if (parsed.help) {
      writeOut(STATUS_HELP);
      return EXIT_SUCCESS;
    }

    const { scopeOptions } = buildScopedRequest(options, parsed);
    assertNotCancelled(options.signal);
    writeOut(formatStatusReport(inspectStatus(scopeOptions)));
    return EXIT_SUCCESS;
  },
};
