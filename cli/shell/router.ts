import { installCommand } from "../features/install/command.ts";
import { listCommand } from "../features/list/command.ts";
import { restoreCommand } from "../features/restore/command.ts";
import { statusCommand } from "../features/status/command.ts";
import { uninstallCommand } from "../features/uninstall/command.ts";
import { EngineError, InstallationCancelledError, readPackageMetadata } from "../index.ts";
import { parseDisplayArgs } from "./arguments.ts";
import type { CliCommand } from "./command.ts";
import { EXIT_FAILURE, EXIT_SUCCESS, EXIT_USAGE, type CliOptions } from "./options.ts";
import { assertNotCancelled } from "./terminal.ts";

const COMMANDS: readonly CliCommand[] = [
  installCommand,
  listCommand,
  statusCommand,
  restoreCommand,
  uninstallCommand,
];

const COMMANDS_BY_NAME: ReadonlyMap<string, CliCommand> = new Map(
  COMMANDS.map((command) => [command.name, command]),
);

const COMMAND_COLUMN_WIDTH = Math.max(...COMMANDS.map((command) => command.name.length)) + 2;

const TOP_LEVEL_HELP = [
  "Usage: cstacked <command> [options]",
  "",
  "Commands:",
  ...COMMANDS.map((command) => `  ${command.name.padEnd(COMMAND_COLUMN_WIDTH, " ")}${command.summary}`),
  "",
  "Options:",
  "  -h, --help     Show help",
  "  -v, --version  Show package version",
  "",
].join("\n");

export async function runCli(argv: readonly string[], options: CliOptions): Promise<number> {
  const writeOut = options.stdout ?? ((chunk: string) => { process.stdout.write(chunk); });
  const writeErr = options.stderr ?? ((chunk: string) => { process.stderr.write(chunk); });

  try {
    assertNotCancelled(options.signal);
    const first = argv[0];
    if (first === undefined) {
      writeErr(`Error: missing command.\n\n${TOP_LEVEL_HELP}`);
      return EXIT_USAGE;
    }
    if (first.startsWith("-")) {
      const display = parseDisplayArgs(argv, true);
      if (display.help) {
        writeOut(TOP_LEVEL_HELP);
        return EXIT_SUCCESS;
      }
      if (display.version) {
        const metadata = readPackageMetadata(options.packageRoot);
        writeOut(`${metadata.name} ${metadata.version}\n`);
        return EXIT_SUCCESS;
      }
    }
    if (first === "help") {
      if (argv.length > 2) throw new EngineError("usage", `unexpected argument "${argv[2]}".`);
      const targetName = argv[1];
      if (targetName === undefined) {
        writeOut(TOP_LEVEL_HELP);
        return EXIT_SUCCESS;
      }
      const targetCommand = COMMANDS_BY_NAME.get(targetName);
      if (!targetCommand) {
        throw new EngineError("usage", `unknown command "${targetName}".`);
      }
      writeOut(targetCommand.help);
      return EXIT_SUCCESS;
    }

    const command = COMMANDS_BY_NAME.get(first);
    if (!command) {
      writeErr(`Error: unknown command "${first}".\n\n${TOP_LEVEL_HELP}`);
      return EXIT_USAGE;
    }

    return await command.run(argv.slice(1), { options, writeOut, writeErr });
  } catch (error) {
    if (error instanceof InstallationCancelledError) {
      writeErr(`${error.message}\n`);
      return EXIT_FAILURE;
    }
    if (error instanceof EngineError) {
      writeErr(`Error: ${error.message}\n`);
      return error.kind === "usage" ? EXIT_USAGE : EXIT_FAILURE;
    }
    writeErr(`Error: ${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT_FAILURE;
  }
}
