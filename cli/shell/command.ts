import type { CliOptions } from "./options.ts";

export interface CommandContext {
  readonly options: CliOptions;
  readonly writeOut: (chunk: string) => void;
  readonly writeErr: (chunk: string) => void;
}

export interface CliCommand {
  readonly name: string;
  readonly summary: string;
  readonly help: string;
  readonly run: (argv: readonly string[], context: CommandContext) => Promise<number> | number;
}
