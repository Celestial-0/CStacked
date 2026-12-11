import { buildScopedRequest, parseScopedArgs } from "../../shell/arguments.ts";
import type { CliCommand } from "../../shell/command.ts";
import { EXIT_FAILURE, EXIT_SUCCESS, EXIT_USAGE } from "../../shell/options.ts";
import {
  assertNotCancelled,
  createTerminal,
  formatProtectedNotice,
  promptAgentTargets,
  runWithProtectedConfirmation,
  type Terminal,
} from "../../shell/terminal.ts";
import {
  installSkills,
  prepareInstall,
  type InstallSkillsOptions,
  type InstallSkillsResult,
  type ProtectedTargetGroup,
} from "./index.ts";

const INSTALL_HELP = [
  "Usage: cstacked install [options]",
  "",
  "Install CStacked skills into a project (default), global, or custom directory.",
  "",
  "Options:",
  "  -a, --agent <target>     Agent target (universal, codex, claude-code, opencode, cursor); repeatable",
  "  -d, --dir <path>         Custom destination directory (cannot combine with --global or --agent)",
  "  -g, --global             Install globally for the current user instead of the current project",
  "  -s, --skill <id>         Select specific skill ID(s); repeatable or comma-separated",
  "  -c, --category <name>    Select category (engineering, communication, root); repeatable or comma-separated",
  "  -f, --force              Authorize protected replacement of edited or unknown skills",
  "  -y, --yes                Accept non-destructive prompts without authorizing protected replacement",
  "  -h, --help               Show help",
  "",
].join("\n");

function formatProtectedGroupNotice(group: ProtectedTargetGroup): string {
  return formatProtectedNotice(
    `Protected replacement required for Target group ${group.targetGroup.physicalSkillsDir} [${group.targetGroup.agentTargets.join(", ")}]:`,
    group.placements,
  );
}

function formatInstallReport(result: InstallSkillsResult): string {
  const uniqueSkills = new Set(result.placements.map((placement) => placement.skillId));
  const installedCount = result.placements.filter((placement) => placement.action === "installed").length;
  const upgradedCount = result.placements.filter((placement) => placement.action === "upgraded").length;
  const adoptedCount = result.placements.filter((placement) => placement.action === "adopted").length;
  const replacedCount = result.placements.filter((placement) => placement.action === "replaced").length;
  const unchangedCount = result.placements.filter((placement) => placement.action === "unchanged").length;
  const lines: string[] = [
    `Installed ${uniqueSkills.size} CStacked skill(s) (${result.scope} scope, v${result.packageVersion}):`,
  ];
  for (const group of result.targetGroups) {
    lines.push(`  Target: ${group.physicalSkillsDir} [${group.agentTargets.join(", ")}]`);
  }
  const summaryParts: string[] = [];
  if (installedCount > 0 || (upgradedCount === 0 && adoptedCount === 0 && replacedCount === 0)) {
    summaryParts.push(`${installedCount} installed`);
  }
  if (upgradedCount > 0) summaryParts.push(`${upgradedCount} upgraded`);
  if (adoptedCount > 0) summaryParts.push(`${adoptedCount} adopted`);
  if (replacedCount > 0) summaryParts.push(`${replacedCount} replaced`);
  summaryParts.push(`${unchangedCount} unchanged`);
  lines.push(`  Placements: ${summaryParts.join(", ")}`);
  lines.push(`  Manifest: ${result.manifestPath}`);
  for (const backupDir of result.backupDirs) lines.push(`  Backup: ${backupDir}`);
  lines.push("");
  return lines.join("\n");
}

async function resolveInstallAgentTargets(options: {
  readonly scope: InstallSkillsOptions["scope"];
  readonly validatedAgents: NonNullable<InstallSkillsOptions["agentTargets"]>;
  readonly yes: boolean;
  readonly terminal: Terminal;
  readonly writeOut: (text: string) => void;
  readonly writeErr: (text: string) => void;
}): Promise<
  | { readonly ok: true; readonly agentTargets: InstallSkillsOptions["agentTargets"] }
  | { readonly ok: false; readonly exitCode: number }
> {
  if (options.scope === "custom") {
    return { ok: true, agentTargets: undefined };
  }
  if (options.validatedAgents.length > 0) {
    return { ok: true, agentTargets: options.validatedAgents };
  }
  if (options.yes) {
    return { ok: true, agentTargets: ["universal"] };
  }
  if (!options.terminal.interactive) {
    options.writeErr(
      "Error: No agent target specified in non-interactive mode. Pass --agent <target>, --dir <path>, or --yes to install for the universal target.\n",
    );
    return { ok: false, exitCode: EXIT_USAGE };
  }
  const selected = await promptAgentTargets({
    scope: options.scope,
    defaultTarget: "universal",
    header: `Select agent target(s) for ${options.scope} installation (comma-separated numbers or names, Enter for universal):`,
    prompt: "Agent target(s) [universal]: ",
    ask: options.terminal.ask,
    writeOut: options.writeOut,
  });
  if (selected === null) {
    options.writeErr("Installation cancelled.\n");
    return { ok: false, exitCode: EXIT_FAILURE };
  }
  return { ok: true, agentTargets: selected };
}

export const installCommand: CliCommand = {
  name: "install",
  summary: "Install CStacked skills into a project, global, or custom directory",
  help: INSTALL_HELP,
  async run(argv, { options, writeOut, writeErr }) {
    const parsed = parseScopedArgs("install", argv, { allowForceAndYes: true });
    if (parsed.help) {
      writeOut(INSTALL_HELP);
      return EXIT_SUCCESS;
    }

    const { scope, validatedAgents, scopeOptions } = buildScopedRequest(options, parsed);
    const mutationRequest = {
      ...scopeOptions,
      force: parsed.force,
      signal: options.signal,
      transactionHooks: options.transactionHooks,
      now: options.now,
    };

    assertNotCancelled(options.signal);
    const terminal = createTerminal(options);
    prepareInstall(mutationRequest);

    const resolvedAgents = await resolveInstallAgentTargets({
      scope,
      validatedAgents,
      yes: parsed.yes,
      terminal,
      writeOut,
      writeErr,
    });
    if (!resolvedAgents.ok) return resolvedAgents.exitCode;

    assertNotCancelled(options.signal);
    const outcome = await runWithProtectedConfirmation<ProtectedTargetGroup, InstallSkillsResult>({
      enabled: !parsed.force && !parsed.yes && terminal.interactive,
      ask: terminal.ask,
      writeOut,
      writeErr,
      formatNotice: formatProtectedGroupNotice,
      formatPrompt: (group) =>
        `Replace ${group.placements.length} protected placement(s) in ${group.targetGroup.physicalSkillsDir}? [y/N]: `,
      cancelMessage: "Installation cancelled.",
      run: (confirmProtectedGroup) =>
        installSkills({
          ...mutationRequest,
          agentTargets: resolvedAgents.agentTargets,
          confirmProtectedGroup,
        }),
    });
    if (!outcome.ok) return EXIT_FAILURE;
    writeOut(formatInstallReport(outcome.result));
    return EXIT_SUCCESS;
  },
};
