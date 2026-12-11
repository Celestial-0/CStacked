import { buildScopedRequest, parseScopedArgs } from "../../shell/arguments.ts";
import type { CliCommand } from "../../shell/command.ts";
import { EXIT_FAILURE, EXIT_SUCCESS } from "../../shell/options.ts";
import {
  assertNotCancelled,
  createTerminal,
  formatProtectedNotice,
  runWithProtectedConfirmation,
} from "../../shell/terminal.ts";
import { uninstallSkills, type ProtectedUninstallGroup, type UninstallSkillsResult } from "./index.ts";

const UNINSTALL_HELP = [
  "Usage: cstacked uninstall [options]",
  "",
  "Remove CStacked-owned skill placements and update the installation manifest.",
  "",
  "Options:",
  "  -a, --agent <target>     Filter by agent target (universal, codex, claude-code, opencode, cursor); repeatable",
  "  -d, --dir <path>         Custom destination directory (cannot combine with --global or --agent)",
  "  -g, --global             Uninstall from global installation instead of the current project",
  "  -s, --skill <id>         Filter by skill ID(s); repeatable or comma-separated",
  "  -c, --category <name>    Filter by category (engineering, communication, root); repeatable or comma-separated",
  "  -f, --force              Authorize removing locally edited or unknown placements",
  "  -y, --yes                Run non-interactively without authorizing removal of edited or unknown placements",
  "  -h, --help               Show help",
  "",
].join("\n");

function formatProtectedUninstallGroupNotice(group: ProtectedUninstallGroup): string {
  const targetLabels = Array.from(new Set(group.placements.flatMap((placement) =>
    placement.existingPlacement ? placement.existingPlacement.agentTargets : [],
  )));
  const labelSuffix = targetLabels.length > 0 ? ` [${targetLabels.join(", ")}]` : "";
  return formatProtectedNotice(
    `Protected removal required for Target group ${group.targetGroup.physicalSkillsDir}${labelSuffix}:`,
    group.placements,
  );
}

function formatUninstallReport(result: UninstallSkillsResult): string {
  const removed = result.placements.filter((placement) => placement.action === "removed");
  const dissociated = result.placements.filter((placement) => placement.action === "dissociated");
  const pruned = result.placements.filter((placement) => placement.action === "pruned");
  const lines: string[] = [`Uninstalled CStacked placements (${result.scope} scope):`];
  if (result.placements.length === 0) {
    lines.push("  No matching CStacked placements found to uninstall.");
  } else {
    const summaryParts: string[] = [];
    if (removed.length > 0 || (dissociated.length === 0 && pruned.length === 0)) summaryParts.push(`${removed.length} removed`);
    if (dissociated.length > 0) summaryParts.push(`${dissociated.length} dissociated`);
    if (pruned.length > 0) summaryParts.push(`${pruned.length} pruned`);
    lines.push(`  Placements: ${summaryParts.join(", ")}`);
    for (const placement of result.placements) {
      if (placement.action === "removed") {
        lines.push(`    - ${placement.skillId} (removed) from ${placement.destinationDir}`);
      } else if (placement.action === "dissociated") {
        lines.push(
          `    - ${placement.skillId} (dissociated [${placement.removedAgentTargets.join(", ")}], kept [${placement.remainingAgentTargets.join(", ")}]) at ${placement.destinationDir}`,
        );
      } else {
        lines.push(`    - ${placement.skillId} (pruned missing manifest entry) from ${placement.destinationDir}`);
      }
    }
  }
  if (result.manifest !== null) lines.push(`  Manifest: ${result.manifestPath}`);
  for (const backupDir of result.backupDirs) lines.push(`  Backup: ${backupDir}`);
  lines.push("");
  return lines.join("\n");
}

export const uninstallCommand: CliCommand = {
  name: "uninstall",
  summary: "Remove CStacked skills and update the installation manifest",
  help: UNINSTALL_HELP,
  async run(argv, { options, writeOut, writeErr }) {
    const parsed = parseScopedArgs("uninstall", argv, { allowForceAndYes: true });
    if (parsed.help) {
      writeOut(UNINSTALL_HELP);
      return EXIT_SUCCESS;
    }

    const { scopeOptions } = buildScopedRequest(options, parsed);
    assertNotCancelled(options.signal);
    const terminal = createTerminal(options);
    const outcome = await runWithProtectedConfirmation<ProtectedUninstallGroup, UninstallSkillsResult>({
      enabled: !parsed.force && !parsed.yes && terminal.interactive,
      ask: terminal.ask,
      writeOut,
      writeErr,
      formatNotice: formatProtectedUninstallGroupNotice,
      formatPrompt: (group) =>
        `Remove ${group.placements.length} protected placement(s) in ${group.targetGroup.physicalSkillsDir}? [y/N]: `,
      cancelMessage: "Uninstall cancelled.",
      run: (confirmProtectedGroup) =>
        uninstallSkills({
          ...scopeOptions,
          force: parsed.force,
          signal: options.signal,
          transactionHooks: options.transactionHooks,
          now: options.now,
          confirmProtectedGroup,
        }),
    });
    if (!outcome.ok) return EXIT_FAILURE;
    writeOut(formatUninstallReport(outcome.result));
    return EXIT_SUCCESS;
  },
};
