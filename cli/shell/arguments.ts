import { parseArgs } from "node:util";
import {
  EngineError,
  listAgentTargets,
  type AgentTargetId,
  type InstallationScope,
  type MaintenanceScopeOptions,
} from "../index.ts";
import type { CliOptions } from "./options.ts";

export interface ParsedScopedArgs {
  readonly help: boolean;
  readonly global: boolean;
  readonly yes: boolean;
  readonly force: boolean;
  readonly customDir?: string;
  readonly agents: readonly string[];
  readonly skills: readonly string[];
  readonly categories: readonly string[];
}

export interface ScopedCommandRequest {
  readonly scope: InstallationScope;
  readonly validatedAgents: readonly AgentTargetId[];
  readonly scopeOptions: MaintenanceScopeOptions;
}

export function parseDisplayArgs(args: readonly string[], allowVersion = false): { help: boolean; version: boolean } {
  try {
    const { values } = parseArgs({
      args: [...args],
      strict: true,
      allowPositionals: false,
      options: {
        help: { type: "boolean", short: "h" },
        ...(allowVersion ? { version: { type: "boolean" as const, short: "v" } } : {}),
      },
    });
    if (values.help && values.version) {
      throw new EngineError("usage", "Cannot combine --help with --version.");
    }
    return { help: values.help ?? false, version: values.version === true };
  } catch (error) {
    if (error instanceof EngineError) throw error;
    throw new EngineError("usage", error instanceof Error ? error.message : String(error));
  }
}

function splitListOptionValue(flagName: string, rawValue: string): string[] {
  if (rawValue.trim().length === 0) {
    throw new EngineError("usage", `Option "${flagName}" requires a non-empty value.`);
  }
  return rawValue.split(",").map((part) => {
    const trimmed = part.trim();
    if (trimmed.length === 0) {
      throw new EngineError("usage", `Option "${flagName}" contains an empty value in "${rawValue}".`);
    }
    return trimmed;
  });
}

export function parseScopedArgs(
  commandName: string,
  args: readonly string[],
  options: { readonly allowForceAndYes: boolean },
): ParsedScopedArgs {
  try {
    const { values } = parseArgs({
      args: [...args],
      strict: true,
      allowPositionals: false,
      options: {
        help: { type: "boolean", short: "h" },
        global: { type: "boolean", short: "g" },
        agent: { type: "string", short: "a", multiple: true },
        skill: { type: "string", short: "s", multiple: true },
        category: { type: "string", short: "c", multiple: true },
        dir: { type: "string", short: "d", multiple: true },
        ...(options.allowForceAndYes ? {
          force: { type: "boolean" as const, short: "f" },
          yes: { type: "boolean" as const, short: "y" },
        } : {}),
      },
    });
    if (values.dir && values.dir.length > 1) {
      throw new EngineError("usage", 'Option "--dir" may only be specified once.');
    }
    const customDir = values.dir?.[0];
    if (customDir !== undefined && customDir.trim().length === 0) {
      throw new EngineError("usage", 'Option "--dir" requires a non-empty path.');
    }
    return {
      help: values.help ?? false,
      global: values.global ?? false,
      yes: values.yes === true,
      force: values.force === true,
      customDir,
      agents: (values.agent ?? []).flatMap((value) => splitListOptionValue("--agent", value)),
      skills: (values.skill ?? []).flatMap((value) => splitListOptionValue("--skill", value)),
      categories: (values.category ?? []).flatMap((value) => splitListOptionValue("--category", value)),
    };
  } catch (error) {
    if (error instanceof EngineError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    throw new EngineError("usage", `${message} (command "${commandName}")`);
  }
}

export function validateScopeAndAgents(parsed: ParsedScopedArgs): {
  readonly scope: InstallationScope;
  readonly validatedAgents: readonly AgentTargetId[];
} {
  if (parsed.customDir !== undefined && parsed.global) {
    throw new EngineError("usage", "Cannot combine --dir with --global.");
  }
  if (parsed.customDir !== undefined && parsed.agents.length > 0) {
    throw new EngineError("usage", "Cannot combine --dir with --agent.");
  }
  const targets = listAgentTargets();
  const validatedAgents = parsed.agents.map((rawAgent) => {
    const target = targets.find((target) => target.id === rawAgent);
    if (!target) {
      throw new EngineError(
        "usage",
        `Unknown agent target "${rawAgent}". Supported targets: ${targets.map((target) => target.id).join(", ")}.`,
      );
    }
    return target.id;
  });
  const scope = parsed.customDir !== undefined ? "custom" : parsed.global ? "global" : "project";
  return { scope, validatedAgents };
}

export function buildScopedRequest(options: CliOptions, parsed: ParsedScopedArgs): ScopedCommandRequest {
  const { scope, validatedAgents } = validateScopeAndAgents(parsed);
  return {
    scope,
    validatedAgents,
    scopeOptions: {
      packageRoot: options.packageRoot,
      scope,
      projectDir: options.cwd,
      homeDir: options.homeDir,
      customDir: parsed.customDir,
      env: options.env,
      agentTargets: scope === "custom" ? undefined : validatedAgents,
      skillIds: parsed.skills,
      categories: parsed.categories,
    },
  };
}
