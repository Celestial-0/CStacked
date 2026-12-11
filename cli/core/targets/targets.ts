import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { AGENT_TARGET_IDS } from "../constants.ts";
import { EngineError } from "../errors.ts";
import { compareUtf8 } from "../inventory/index.ts";
import {
  canonicalPathForComparison,
  formatManifestSkillsDir,
  pathsEqualOrOverlap,
  resolveManifestPath,
  resolveMetadataDir,
  type InstallationScope,
} from "./paths.ts";

export type AgentTargetId = (typeof AGENT_TARGET_IDS)[number];
export type PlacementTargetId = AgentTargetId | "custom";

export interface AgentTargetDefinition {
  readonly id: AgentTargetId;
  readonly label: string;
  readonly projectRelativeDir: string;
  readonly globalRelativeDir: string;
}

export interface TargetGroup {
  readonly physicalSkillsDir: string;
  readonly canonicalSkillsDir: string;
  readonly manifestSkillsDir: string;
  readonly agentTargets: readonly PlacementTargetId[];
  readonly observedSkillsDirs: readonly string[];
}

export interface ScopeContext {
  readonly scope: InstallationScope;
  readonly scopeAnchor: string;
  readonly projectDir: string;
  readonly homeDir: string;
  readonly metadataDir: string;
  readonly manifestPath: string;
  readonly targetGroups: readonly TargetGroup[];
}

export interface ScopeAndSelectionOptions {
  readonly packageRoot: string;
  readonly scope: InstallationScope;
  readonly projectDir?: string;
  readonly homeDir?: string;
  readonly customDir?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly agentTargets?: readonly AgentTargetId[];
  readonly skillIds?: readonly string[];
  readonly categories?: readonly string[];
}

export interface MaintenanceScopeOptions extends ScopeAndSelectionOptions {}

export const AGENT_TARGET_CATALOG: readonly AgentTargetDefinition[] = Object.freeze([
  Object.freeze({
    id: "universal",
    label: "Universal (.agents/skills)",
    projectRelativeDir: ".agents/skills",
    globalRelativeDir: ".agents/skills",
  }),
  Object.freeze({
    id: "codex",
    label: "Codex (.agents/skills)",
    projectRelativeDir: ".agents/skills",
    globalRelativeDir: ".agents/skills",
  }),
  Object.freeze({
    id: "claude-code",
    label: "Claude Code (.claude/skills)",
    projectRelativeDir: ".claude/skills",
    globalRelativeDir: ".claude/skills",
  }),
  Object.freeze({
    id: "opencode",
    label: "OpenCode (.agents/skills)",
    projectRelativeDir: ".agents/skills",
    globalRelativeDir: ".agents/skills",
  }),
  Object.freeze({
    id: "cursor",
    label: "Cursor (.agents/skills)",
    projectRelativeDir: ".agents/skills",
    globalRelativeDir: ".agents/skills",
  }),
]);

const agentTargetSet = new Set<string>(AGENT_TARGET_IDS);

export function listAgentTargets(): readonly AgentTargetDefinition[] {
  return AGENT_TARGET_CATALOG;
}

export function isAgentTargetId(value: unknown): value is AgentTargetId {
  return typeof value === "string" && agentTargetSet.has(value);
}

export function isPlacementTargetId(value: unknown): value is PlacementTargetId {
  return value === "custom" || isAgentTargetId(value);
}

export function resolveAgentSkillsDir(
  target: AgentTargetId,
  scope: "project" | "global",
  projectDir: string,
  homeDir: string,
  env: Readonly<Record<string, string | undefined>>,
): string {
  if (target === "claude-code") {
    if (scope === "project") {
      return join(projectDir, ".claude", "skills");
    }
    const claudeConfigDir = env.CLAUDE_CONFIG_DIR?.trim();
    if (claudeConfigDir) {
      return join(resolve(homeDir, claudeConfigDir), "skills");
    }
    return join(homeDir, ".claude", "skills");
  }
  const base = scope === "project" ? projectDir : homeDir;
  return join(base, ".agents", "skills");
}

export function allGlobalProtectedRoots(
  homeDir: string,
  env: Readonly<Record<string, string | undefined>>,
): readonly string[] {
  const roots = [
    join(homeDir, ".agents", "skills"),
    join(homeDir, ".claude", "skills"),
    resolveMetadataDir("global", homeDir),
  ];
  const claudeConfigDir = env.CLAUDE_CONFIG_DIR?.trim();
  if (claudeConfigDir) {
    roots.push(join(resolve(homeDir, claudeConfigDir), "skills"));
  }
  return roots;
}

export function assertProjectScopeDistinctFromGlobal(options: {
  readonly projectDir?: string;
  readonly homeDir?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
}): void {
  const env = options.env ?? (options.homeDir !== undefined ? {} : process.env);
  const projectDir = resolve(options.projectDir ?? process.cwd());
  const resolvedHomeDir = resolve(
    options.homeDir ??
      (options.env ? (options.env.HOME || options.env.USERPROFILE) : undefined) ??
      homedir(),
  );

  if (canonicalPathForComparison(projectDir) === canonicalPathForComparison(resolvedHomeDir)) {
    throw new EngineError(
      "operational",
      `Project directory "${projectDir}" physically collides with global home directory "${resolvedHomeDir}". Run from a project directory or pass --global.`,
    );
  }
  const metadataDir = resolveMetadataDir("project", projectDir);
  for (const globalRoot of allGlobalProtectedRoots(resolvedHomeDir, env)) {
    if (pathsEqualOrOverlap(metadataDir, globalRoot)) {
      throw new EngineError(
        "operational",
        `Project metadata directory "${metadataDir}" physically collides with global installation path "${globalRoot}".`,
      );
    }
  }
}

export function resolveScopeContext(options: {
  readonly scope: InstallationScope;
  readonly projectDir?: string;
  readonly homeDir?: string;
  readonly customDir?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly agentTargets?: readonly AgentTargetId[];
}): ScopeContext {
  const env = options.env ?? (options.homeDir !== undefined ? {} : process.env);
  const projectDir = resolve(options.projectDir ?? process.cwd());
  const resolvedHomeDir = resolve(
    options.homeDir ??
      (options.env ? (options.env.HOME || options.env.USERPROFILE) : undefined) ??
      homedir(),
  );

  if (options.scope === "custom") {
    if (options.agentTargets && options.agentTargets.length > 0) {
      throw new EngineError("usage", "Cannot combine --dir with --agent; choose either custom directory or named agent targets.");
    }
    const rawCustomDir = options.customDir?.trim();
    if (!rawCustomDir) {
      throw new EngineError("usage", "--dir requires a non-empty destination directory path.");
    }
    const physicalCustomDir = resolve(projectDir, rawCustomDir);
    if (dirname(physicalCustomDir) === physicalCustomDir) {
      throw new EngineError("usage", `Custom destination directory cannot be a filesystem root: ${physicalCustomDir}`);
    }
    const metadataDir = resolveMetadataDir("custom", physicalCustomDir);
    const manifestPath = resolveManifestPath("custom", physicalCustomDir);

    // Reject physical collisions with global roots, home directory, or project metadata directory.
    if (canonicalPathForComparison(physicalCustomDir) === canonicalPathForComparison(resolvedHomeDir)) {
      throw new EngineError(
        "operational",
        `Custom directory "${physicalCustomDir}" collides with the global home directory "${resolvedHomeDir}".`,
      );
    }
    const projectMetadataDir = resolveMetadataDir("project", projectDir);
    if (pathsEqualOrOverlap(physicalCustomDir, projectMetadataDir) || pathsEqualOrOverlap(metadataDir, projectMetadataDir)) {
      throw new EngineError(
        "operational",
        `Custom directory "${physicalCustomDir}" collides with CStacked metadata directory "${projectMetadataDir}".`,
      );
    }
    for (const globalRoot of allGlobalProtectedRoots(resolvedHomeDir, env)) {
      if (pathsEqualOrOverlap(physicalCustomDir, globalRoot) || pathsEqualOrOverlap(metadataDir, globalRoot)) {
        throw new EngineError(
          "operational",
          `Custom directory "${physicalCustomDir}" physically collides with global installation path "${globalRoot}".`,
        );
      }
    }

    const group: TargetGroup = {
      physicalSkillsDir: physicalCustomDir,
      canonicalSkillsDir: canonicalPathForComparison(physicalCustomDir),
      manifestSkillsDir: ".",
      agentTargets: ["custom"],
      observedSkillsDirs: [physicalCustomDir],
    };

    return {
      scope: "custom",
      scopeAnchor: physicalCustomDir,
      projectDir,
      homeDir: resolvedHomeDir,
      metadataDir,
      manifestPath,
      targetGroups: [group],
    };
  }

  if (options.customDir !== undefined) {
    throw new EngineError("usage", `Cannot combine --dir with ${options.scope} installation scope.`);
  }

  const requestedTargets = options.agentTargets ?? [];
  if (requestedTargets.length === 0) {
    throw new EngineError("usage", "At least one agent target must be specified.");
  }
  for (const target of requestedTargets) {
    if (!isAgentTargetId(target)) {
      throw new EngineError(
        "usage",
        `Unknown agent target "${String(target)}". Supported targets: ${AGENT_TARGET_IDS.join(", ")}.`,
      );
    }
  }

  const scope = options.scope;
  const scopeAnchor = scope === "project" ? projectDir : resolvedHomeDir;
  const metadataDir = resolveMetadataDir(scope, scopeAnchor);
  const manifestPath = resolveManifestPath(scope, scopeAnchor);

  const placements = requestedTargets.map((target) => {
    const physicalSkillsDir = resolveAgentSkillsDir(target, scope, projectDir, resolvedHomeDir, env);
    return { target, physicalSkillsDir, canonicalSkillsDir: canonicalPathForComparison(physicalSkillsDir) };
  });
  const grouped = Map.groupBy(placements, (placement) => placement.canonicalSkillsDir);
  const targetGroups: TargetGroup[] = Array.from(grouped, ([canonicalSkillsDir, entries]) => {
    // Keep the first requested spelling of a physical directory while recording every observed path.
    const physicalSkillsDir = entries[0]!.physicalSkillsDir;
    return {
      physicalSkillsDir,
      canonicalSkillsDir,
      manifestSkillsDir: formatManifestSkillsDir(scopeAnchor, physicalSkillsDir),
      agentTargets: Array.from(new Set(entries.map((entry) => entry.target))).toSorted(compareUtf8),
      observedSkillsDirs: Array.from(new Set(entries.map((entry) => entry.physicalSkillsDir))).toSorted(compareUtf8),
    };
  }).toSorted((a, b) => compareUtf8(a.manifestSkillsDir, b.manifestSkillsDir));

  if (options.scope === "project") {
    assertProjectScopeDistinctFromGlobal({ projectDir, homeDir: resolvedHomeDir, env });
    const globalRoots = allGlobalProtectedRoots(resolvedHomeDir, env);
    for (const globalRoot of globalRoots) {
      for (const group of targetGroups) {
        if (pathsEqualOrOverlap(group.physicalSkillsDir, globalRoot)) {
          throw new EngineError(
            "operational",
            `Project destination "${group.physicalSkillsDir}" physically collides with global installation path "${globalRoot}".`,
          );
        }
      }
    }
  }

  return {
    scope: options.scope,
    scopeAnchor,
    projectDir,
    homeDir: resolvedHomeDir,
    metadataDir,
    manifestPath,
    targetGroups,
  };
}
