import { createInterface } from "node:readline/promises";
import { EngineError, InstallationCancelledError, listAgentTargets, type AgentTargetId } from "../index.ts";
import type { CliOptions } from "./options.ts";

export interface Terminal {
  readonly interactive: boolean;
  readonly ask: (question: string) => Promise<string | null>;
}

export function assertNotCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new InstallationCancelledError();
}

function parsePromptTargetSelection(rawAnswer: string, defaultTarget: AgentTargetId): AgentTargetId[] {
  const trimmed = rawAnswer.trim();
  if (trimmed.length === 0) return [defaultTarget];
  const targets = listAgentTargets();
  if (trimmed.toLowerCase() === "all") return targets.map((target) => target.id);
  const selected: AgentTargetId[] = [];
  for (const token of trimmed.split(",").map((part) => part.trim())) {
    if (token.length === 0) throw new EngineError("usage", `Invalid agent target selection "${rawAnswer}".`);
    if (/^[1-9][0-9]*$/.test(token)) {
      const found = targets[Number(token) - 1];
      if (!found) {
        throw new EngineError(
          "usage",
          `Selection "${token}" is out of range. Choose 1-${targets.length} or a target name (${targets.map((target) => target.id).join(", ")}).`,
        );
      }
      selected.push(found.id);
      continue;
    }
    const found = targets.find((target) => target.id === token);
    if (!found) {
      throw new EngineError(
        "usage",
        `Unknown agent target "${token}". Supported targets: ${targets.map((target) => target.id).join(", ")}.`,
      );
    }
    selected.push(found.id);
  }
  return Array.from(new Set(selected));
}

async function defaultPromptLine(question: string, signal?: AbortSignal): Promise<string | null> {
  if (signal?.aborted) return null;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  let interrupted = false;
  const onInterrupt = (): void => {
    interrupted = true;
    rl.close();
  };
  rl.once("SIGINT", onInterrupt);
  signal?.addEventListener("abort", onInterrupt, { once: true });
  try {
    const answer = signal ? await rl.question(question, { signal }) : await rl.question(question);
    return interrupted || signal?.aborted ? null : answer;
  } catch {
    return null;
  } finally {
    rl.off("SIGINT", onInterrupt);
    signal?.removeEventListener("abort", onInterrupt);
    rl.close();
  }
}

async function promptWithSignal(
  ask: (question: string) => Promise<string | null>,
  question: string,
  signal?: AbortSignal,
): Promise<string | null> {
  assertNotCancelled(signal);
  if (!signal) return ask(question);
  return new Promise<string | null>((resolvePromise, rejectPromise) => {
    const onAbort = (): void => rejectPromise(new InstallationCancelledError());
    signal.addEventListener("abort", onAbort, { once: true });
    ask(question).then(
      (answer) => {
        signal.removeEventListener("abort", onAbort);
        if (signal.aborted) rejectPromise(new InstallationCancelledError());
        else resolvePromise(answer);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        rejectPromise(signal.aborted ? new InstallationCancelledError() : error);
      },
    );
  });
}

export function createTerminal(options: CliOptions): Terminal {
  const ask = options.promptLine ?? ((question: string) => defaultPromptLine(question, options.signal));
  return {
    interactive: options.isInteractive ?? Boolean(process.stdin.isTTY && process.stdout.isTTY),
    ask: (question: string) => promptWithSignal(ask, question, options.signal),
  };
}

export async function promptAgentTargets(options: {
  readonly scope: "project" | "global";
  readonly defaultTarget: AgentTargetId;
  readonly header: string;
  readonly prompt: string;
  readonly ask: (question: string) => Promise<string | null>;
  readonly writeOut: (text: string) => void;
}): Promise<readonly AgentTargetId[] | null> {
  const menuLines = [
    options.header,
    ...listAgentTargets().map((target, index) => {
      const relDir = options.scope === "global" ? `~/${target.globalRelativeDir}` : target.projectRelativeDir;
      return `  ${index + 1}. ${target.id} (${relDir})`;
    }),
    "",
  ];
  options.writeOut(menuLines.join("\n"));
  const answer = await options.ask(options.prompt);
  return answer === null ? null : parsePromptTargetSelection(answer, options.defaultTarget);
}

export function formatProtectedNotice(
  header: string,
  placements: readonly { readonly skillId: string; readonly classification: string; readonly reason: string }[],
): string {
  const lines: string[] = [header];
  for (const placement of placements) {
    lines.push(`  - ${placement.skillId} [${placement.classification}]: ${placement.reason}`);
  }
  lines.push("");
  return lines.join("\n");
}

export async function runWithProtectedConfirmation<
  TGroup extends {
    readonly targetGroup: { readonly physicalSkillsDir: string };
    readonly placements: readonly unknown[];
  },
  TResult,
>(options: {
  readonly enabled: boolean;
  readonly ask: (question: string) => Promise<string | null>;
  readonly writeOut: (text: string) => void;
  readonly writeErr: (text: string) => void;
  readonly formatNotice: (group: TGroup) => string;
  readonly formatPrompt: (group: TGroup) => string;
  readonly cancelMessage: string;
  readonly run: (confirmProtectedGroup?: (group: TGroup) => Promise<boolean>) => Promise<TResult>;
}): Promise<{ readonly ok: true; readonly result: TResult } | { readonly ok: false }> {
  let cancelledProtectedPrompt = false;
  const confirmProtectedGroup = options.enabled ? async (group: TGroup): Promise<boolean> => {
    options.writeOut(options.formatNotice(group));
    const answer = await options.ask(options.formatPrompt(group));
    if (answer === null) {
      cancelledProtectedPrompt = true;
      return false;
    }
    return ["y", "yes"].includes(answer.trim().toLowerCase());
  } : undefined;
  try {
    return { ok: true, result: await options.run(confirmProtectedGroup) };
  } catch (error) {
    if (error instanceof InstallationCancelledError) throw error;
    if (cancelledProtectedPrompt) {
      options.writeErr(`${options.cancelMessage}\n`);
      return { ok: false };
    }
    throw error;
  }
}
