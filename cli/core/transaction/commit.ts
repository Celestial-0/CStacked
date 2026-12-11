import {
  manifestsSemanticallyEqual,
  mergeInstallationManifest,
  writeInstallationManifestAtomic,
  type InstallationManifest,
  type InstallationPlacement,
  type ManifestReadResult,
} from "../manifest/index.ts";
import type { ScopeContext } from "../targets/index.ts";
import {
  executeSkillTransaction,
  type InstallTransactionHooks,
  type SkillTransactionResult,
  type SkillWriteOperation,
} from "./transaction.ts";

export function commitPlacementUpdates(
  plan: { readonly scopeContext: ScopeContext; readonly manifestState: ManifestReadResult },
  manifestUpdates: readonly InstallationPlacement[],
  operations: readonly SkillWriteOperation[],
  nowDate: Date,
  options: { readonly signal?: AbortSignal; readonly transactionHooks?: InstallTransactionHooks },
): SkillTransactionResult & { readonly manifest: InstallationManifest } {
  const existingManifest = plan.manifestState.status === "ok" ? plan.manifestState.manifest : null;
  const nextManifest = mergeInstallationManifest(
    existingManifest,
    manifestUpdates,
    plan.scopeContext.scope,
    plan.scopeContext.scopeAnchor,
    nowDate.toISOString(),
  );
  const needsManifestCommit =
    operations.length > 0 || !manifestsSemanticallyEqual(existingManifest, nextManifest);

  const txResult = executeSkillTransaction({
    metadataDir: plan.scopeContext.metadataDir,
    manifestPath: plan.scopeContext.manifestPath,
    operations,
    commitManifest: needsManifestCommit
      ? () => {
          writeInstallationManifestAtomic(plan.scopeContext.manifestPath, nextManifest);
        }
      : undefined,
    now: () => nowDate,
    signal: options.signal,
    hooks: options.transactionHooks,
  });

  return {
    ...txResult,
    manifest: needsManifestCommit ? nextManifest : existingManifest ?? nextManifest,
  };
}
