import { buildScopedRequest, parseScopedArgs } from "../../shell/arguments.ts";
import type { CliCommand } from "../../shell/command.ts";
import { EXIT_FAILURE, EXIT_SUCCESS } from "../../shell/options.ts";
import {
  assertNotCancelled,
  createTerminal,
  formatProtectedNotice,
  runWithProtectedConfirmation,
} from "../../shell/terminal.ts";
import { restoreSkills, type ProtectedRestoreGroup, type RestoreSkillsResult } from "./index.ts";

const RESTORE_HELP = [
  "Usage: cstacked restore [options]",
  "",
  "Restore missing or locally edited managed CStacked skills back to the bundled version.",
  "",
  "Options:",
  "  -a, --agent <target>     Filter by agent target (universal, codex, claude-code, opencode, cursor); repeatable",
  "  -d, --dir <path>         Custom destination directory (cannot combine with --global or --agent)",
  "  -g, --global             Restore in global installation instead of the current project",
  "  -s, --skill <id>         Filter by skill ID(s); repeatable or comma-separated",
  "  -c, --category <name>    Filter by category (engineering, communication, root); repeatable or comma-separated",
  "  -f, --force              Authorize replacing locally edited managed skills",
  "  -y, --yes                Run non-interactively without authorizing replacement of edited skills",
  "  -h, --help               Show help",
  "",
].join("\n");

function formatProtectedRestoreGroupNotice(group: ProtectedRestoreGroup): string {
  const targetLabels = Array.from(new Set(group.placements.flatMap((placement) =>
    placement.existingPlacement ? placement.existingPlacement.agentTargets : group.targetGroup.agentTargets,
  )));
  return formatProtectedNotice(
    `Protected restore required for Target group ${group.targetGroup.physicalSkillsDir} [${targetLabels.join(", ")}]:`,
    group.placements,
  );
}

function formatRestoreReport(result: RestoreSkillsResult): string {
  const restored = result.placements.filter((placement) => placement.action === "restored");
  const unchangedCount = result.placements.length - restored.length;
  const lines: string[] = [
    `Restored ${restored.length} CStacked placement(s) (${result.scope} scope, v${result.packageVersion}):`,
  ];
  if (result.placements.length === 0) {
    lines.push("  No managed CStacked placements matched to restore.");
  } else {
    lines.push(`  Placements: ${restored.length} restored, ${unchangedCount} unchanged`);
    for (const placement of restored) {
      lines.push(`    - ${placement.skillId} (${placement.previousStatus} -> restored) at ${placement.destinationDir}`);
    }
  }
  if (result.skippedUnknown.length > 0) {
    lines.push(`  Skipped unknown (unmanaged): ${result.skippedUnknown.map((placement) => placement.skillId).join(", ")}`);
  }
  if (result.manifest !== null) lines.push(`  Manifest: ${result.manifestPath}`);
  for (const backupDir of result.backupDirs) lines.push(`  Backup: ${backupDir}`);
  lines.push("");
  return lines.join("\n");
}

export const restoreCommand: CliCommand = {
  name: "restore",
  summary: "Restore missing or edited managed CStacked skills to the bundled version",
  help: RESTORE_HELP,
  async run(argv, { options, writeOut, writeErr }) {
    const parsed = parseScopedArgs("restore", argv, { allowForceAndYes: true });
    if (parsed.help) {
      writeOut(RESTORE_HELP);
      return EXIT_SUCCESS;
    }

    const { scopeOptions } = buildScopedRequest(options, parsed);
    assertNotCancelled(options.signal);
    const terminal = createTerminal(options);
    const outcome = await runWithProtectedConfirmation<ProtectedRestoreGroup, RestoreSkillsResult>({
      enabled: !parsed.force && !parsed.yes && terminal.interactive,
      ask: terminal.ask,
      writeOut,
      writeErr,
      formatNotice: formatProtectedRestoreGroupNotice,
      formatPrompt: (group) =>
        `Restore ${group.placements.length} edited placement(s) in ${group.targetGroup.physicalSkillsDir}? [y/N]: `,
      cancelMessage: "Restore cancelled.",
      run: (confirmProtectedGroup) =>
        restoreSkills({
          ...scopeOptions,
          force: parsed.force,
          signal: options.signal,
          transactionHooks: options.transactionHooks,
          now: options.now,
          confirmProtectedGroup,
        }),
    });
    if (!outcome.ok) return EXIT_FAILURE;
    writeOut(formatRestoreReport(outcome.result));
    return EXIT_SUCCESS;
  },
};
