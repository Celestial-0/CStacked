import type { InstallSkillsOptions } from "../index.ts";

export const EXIT_SUCCESS = 0 as const;
export const EXIT_FAILURE = 1 as const;
export const EXIT_USAGE = 2 as const;

export interface CliOptions {
  readonly packageRoot: string;
  readonly cwd?: string;
  readonly homeDir?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly isInteractive?: boolean;
  readonly promptLine?: (question: string) => Promise<string | null>;
  readonly stdout?: (chunk: string) => void;
  readonly stderr?: (chunk: string) => void;
  readonly signal?: AbortSignal;
  readonly transactionHooks?: InstallSkillsOptions["transactionHooks"];
  readonly now?: () => Date;
}
