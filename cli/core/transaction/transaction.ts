import { CSTACKED_METADATA_DIRNAME, CSTACKED_BACKUPS_DIRNAME, CSTACKED_STAGING_PREFIX } from "../constants.ts";
import {
  EngineError,
  InstallationCancelledError,
  type BackupEntryKind,
  type TransactionBackupRecord,
  type TransactionRollbackFailure,
  TransactionRollbackError,
  assertNotCancelled,
} from "../errors.ts";
import { createHash, randomBytes } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  rmdirSync,
} from "node:fs";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
  parse,
} from "node:path";
import { errorCode, inspectSkillTree, type DiscoveredSkill } from "../inventory/index.ts";

export interface StagedSkillEvent {
  readonly skillId: string;
  readonly destinationDir: string;
  readonly stagedDir: string;
  readonly expectedDigest: string;
  readonly storageRoot: string;
}

export interface BackupEntryEvent {
  readonly skillId: string;
  readonly destinationDir: string;
  readonly backupPath: string;
  readonly backupDir: string;
}

export interface SwapSkillEvent {
  readonly skillId: string;
  readonly destinationDir: string;
  readonly stagedDir: string;
  readonly backupPath: string | null;
}

export interface VerifyInstalledEvent {
  readonly skillId: string;
  readonly destinationDir: string;
  readonly expectedDigest: string;
}

export interface CommitManifestEvent {
  readonly manifestPath: string;
}

export interface RestoreBackupEvent {
  readonly skillId: string;
  readonly destinationDir: string;
  readonly backupPath: string;
  readonly backupDir: string;
}

export interface InstallTransactionHooks {
  readonly afterStageSkill?: (event: StagedSkillEvent) => void;
  readonly beforeBackupEntry?: (event: BackupEntryEvent) => void;
  readonly beforeSwapSkill?: (event: SwapSkillEvent) => void;
  readonly beforeVerifyInstalled?: (event: VerifyInstalledEvent) => void;
  readonly beforeCommitManifest?: (event: CommitManifestEvent) => void;
  readonly beforeRestoreBackup?: (event: RestoreBackupEvent) => void;
}

export interface SkillWriteOperation {
  readonly kind: "write";
  readonly skillId: string;
  readonly sourceSkillDir: string;
  readonly skill: DiscoveredSkill;
  readonly expectedDigest: string;
  readonly destinationDir: string;
  readonly physicalSkillsDir: string;
  readonly manifestSkillsDir: string;
  readonly expectExisting: boolean;
}

export interface SkillRemoveOperation {
  readonly kind: "remove";
  readonly skillId: string;
  readonly destinationDir: string;
  readonly physicalSkillsDir: string;
  readonly manifestSkillsDir: string;
}

export type SkillTransactionOperation = SkillWriteOperation | SkillRemoveOperation;

export interface ExecuteSkillTransactionOptions {
  readonly metadataDir: string;
  readonly manifestPath: string;
  readonly operations: readonly SkillTransactionOperation[];
  readonly commitManifest?: () => void;
  readonly now?: () => Date;
  readonly signal?: AbortSignal;
  readonly hooks?: InstallTransactionHooks;
}

export interface SkillTransactionResult {
  readonly backups: readonly TransactionBackupRecord[];
  readonly backupDirs: readonly string[];
}

type JournalEntry =
  | {
      readonly kind: "backed-up";
      readonly backup: TransactionBackupRecord;
    }
  | {
      readonly kind: "placed";
      readonly skillId: string;
      readonly destinationDir: string;
    };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}


export function formatCompactUtcTimestamp(date: Date): string {
  const iso = date.toISOString();
  // 2026-12-11T08:30:00.123Z -> 20261211T083000123Z (Windows + POSIX safe, lexicographically sortable)
  return iso.replace(/[-:.]/g, "");
}

function deepestExistingPath(targetPath: string): string {
  let cursor = resolve(targetPath);
  while (true) {
    try {
      lstatSync(cursor);
      return cursor;
    } catch (error) {
      if (errorCode(error) !== "ENOENT") {
        return cursor;
      }
      const parent = dirname(cursor);
      if (parent === cursor) {
        return cursor;
      }
      cursor = parent;
    }
  }
}

export function isSameFilesystem(pathA: string, pathB: string): boolean {
  try {
    const statA = lstatSync(deepestExistingPath(pathA));
    const statB = lstatSync(deepestExistingPath(pathB));
    if (statA.dev !== 0 || statB.dev !== 0) {
      return statA.dev === statB.dev;
    }
  } catch {
    // Fall back to filesystem root comparison.
  }
  return parse(resolve(pathA)).root.toLowerCase() === parse(resolve(pathB)).root.toLowerCase();
}

function normalizePathKey(targetPath: string): string {
  const resolved = resolve(targetPath);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

export function resolveSiblingStorageRoot(physicalSkillsDir: string): string {
  const resolvedSkillsDir = resolve(physicalSkillsDir);
  const parent = dirname(resolvedSkillsDir);
  if (parent === resolvedSkillsDir) {
    throw new EngineError(
      "operational",
      `Cannot create sibling backup directory next to filesystem root "${resolvedSkillsDir}".`,
    );
  }
  const candidate = join(parent, CSTACKED_METADATA_DIRNAME);
  if (normalizePathKey(candidate) === normalizePathKey(resolvedSkillsDir)) {
    return join(parent, `.${basename(resolvedSkillsDir)}${CSTACKED_METADATA_DIRNAME}`);
  }
  return candidate;
}

export function resolveSiblingStagingParent(physicalSkillsDir: string): string {
  const resolvedSkillsDir = resolve(physicalSkillsDir);
  const parent = dirname(resolvedSkillsDir);
  if (parent === resolvedSkillsDir) {
    throw new EngineError(
      "operational",
      `Cannot create sibling staging directory next to filesystem root "${resolvedSkillsDir}".`,
    );
  }
  return parent;
}

export function resolveTransactionStorageRoot(physicalSkillsDir: string, metadataDir: string): string {
  const resolvedMetadata = resolve(metadataDir);
  const resolvedSkillsDir = resolve(physicalSkillsDir);
  if (isSameFilesystem(resolvedSkillsDir, resolvedMetadata)) {
    return resolvedMetadata;
  }
  return resolveSiblingStorageRoot(resolvedSkillsDir);
}

export function isPathStrictlyUnder(parentDir: string, candidatePath: string): boolean {
  const rel = relative(resolve(parentDir), resolve(candidatePath));
  if (!rel || rel === "." || isAbsolute(rel)) return false;
  return rel !== ".." && !rel.startsWith(`..${sep}`);
}

function isPathSameOrAncestor(ancestorCandidate: string, descendant: string): boolean {
  const normA = process.platform === "win32" ? resolve(ancestorCandidate).toLowerCase() : resolve(ancestorCandidate);
  const normD = process.platform === "win32" ? resolve(descendant).toLowerCase() : resolve(descendant);
  if (normA === normD) return true;
  const prefix = normA.endsWith(sep) ? normA : `${normA}${sep}`;
  return normD.startsWith(prefix);
}

function inspectExistingEntryKind(targetPath: string): "missing" | BackupEntryKind {
  try {
    const stat = lstatSync(targetPath);
    if (stat.isSymbolicLink()) return "symlink";
    if (stat.isDirectory()) return "directory";
    if (stat.isFile()) return "file";
    return "other";
  } catch (error) {
    if (errorCode(error) === "ENOENT") return "missing";
    throw error;
  }
}

export function ensureDirTracked(targetDir: string, createdDirs: string[]): void {
  const resolved = resolve(targetDir);
  const missing: string[] = [];
  let cursor = resolved;

  while (true) {
    try {
      const stat = lstatSync(cursor);
      if (stat.isSymbolicLink() || !stat.isDirectory()) {
        throw new EngineError("operational", `Path "${cursor}" exists and is not an ordinary directory.`);
      }
      break;
    } catch (error) {
      if (errorCode(error) !== "ENOENT") {
        throw error;
      }
      missing.push(cursor);
      const parent = dirname(cursor);
      if (parent === cursor) break;
      cursor = parent;
    }
  }

  for (let i = missing.length - 1; i >= 0; i--) {
    const dirToCreate = missing[i]!;
    mkdirSync(dirToCreate);
    createdDirs.push(dirToCreate);
  }
}

function createUniqueTimestampedDir(
  parentDir: string,
  timestampPrefix: string,
  createdDirs: string[],
): string {
  ensureDirTracked(parentDir, createdDirs);
  for (let attempt = 0; attempt < 32; attempt++) {
    const nonce = randomBytes(4).toString("hex");
    const candidate = join(parentDir, `${timestampPrefix}-${nonce}`);
    try {
      mkdirSync(candidate);
      createdDirs.push(candidate);
      return candidate;
    } catch (error) {
      if (errorCode(error) === "EEXIST") {
        continue;
      }
      throw error;
    }
  }
  throw new EngineError("operational", `Unable to allocate unique directory under "${parentDir}".`);
}

function resolveBackupEntryPath(
  backupDir: string,
  manifestSkillsDir: string,
  skillId: string,
  usedPaths: Set<string>,
): string {
  let candidate: string;
  const trimmed = manifestSkillsDir.trim();
  const isSafeRelative =
    trimmed !== "." &&
    trimmed.length > 0 &&
    !trimmed.startsWith("/") &&
    !/^[A-Za-z]:/.test(trimmed) &&
    !trimmed.includes("\\") &&
    trimmed.split("/").every((segment) => segment.length > 0 && segment !== "." && segment !== "..");

  if (trimmed === ".") {
    candidate = join(backupDir, skillId);
  } else if (isSafeRelative) {
    candidate = join(backupDir, ...trimmed.split("/"), skillId);
  } else {
    const hash = createHash("sha256").update(trimmed, "utf8").digest("hex").slice(0, 8);
    const safeName = basename(trimmed).replace(/[^a-zA-Z0-9._-]/g, "_") || "target";
    candidate = join(backupDir, "external", `${hash}-${safeName}`, skillId);
  }

  if (!isPathStrictlyUnder(backupDir, candidate)) {
    throw new EngineError("operational", `Computed backup path "${candidate}" escapes backup directory "${backupDir}".`);
  }

  const normalizedKey = process.platform === "win32" ? candidate.toLowerCase() : candidate;
  if (usedPaths.has(normalizedKey)) {
    const dedupeNonce = randomBytes(3).toString("hex");
    candidate = join(dirname(candidate), `${skillId}-${dedupeNonce}`);
  }
  usedPaths.add(process.platform === "win32" ? candidate.toLowerCase() : candidate);
  return candidate;
}

export function copyOrdinarySkillTree(
  sourceSkillDir: string,
  destinationSkillDir: string,
  skill: DiscoveredSkill,
): void {
  mkdirSync(destinationSkillDir, { recursive: true });

  for (const relDir of skill.directories) {
    mkdirSync(join(destinationSkillDir, ...relDir.split("/")), { recursive: true });
  }

  for (const relFile of skill.files) {
    const sourceFile = join(sourceSkillDir, ...relFile.split("/"));
    const targetFile = join(destinationSkillDir, ...relFile.split("/"));
    mkdirSync(dirname(targetFile), { recursive: true });
    const bytes = readFileSync(sourceFile);
    writeFileSync(targetFile, bytes);
  }
}

function tryRemoveEmptyDir(dirPath: string): void {
  try {
    rmdirSync(dirPath);
  } catch {
    // Ignore ENOENT, ENOTEMPTY, EEXIST, EPERM, EACCES when pruning empty parent dirs.
  }
}

function cleanupStagingDirs(stagingDirsByParent: ReadonlyMap<string, string>): void {
  for (const txStagingDir of stagingDirsByParent.values()) {
    try {
      rmSync(txStagingDir, { recursive: true, force: true });
    } catch {
      // Best-effort staging removal.
    }
  }
}

function cleanupCreatedEmptyDirs(createdDirs: readonly string[], protectedTargets: readonly string[]): void {
  for (let i = createdDirs.length - 1; i >= 0; i--) {
    const dir = createdDirs[i]!;
    if (protectedTargets.some((protectedPath) => isPathSameOrAncestor(dir, protectedPath))) {
      continue;
    }
    tryRemoveEmptyDir(dir);
  }
}

export function executeSkillTransaction(options: ExecuteSkillTransactionOptions): SkillTransactionResult {
  const nowDate = options.now ? options.now() : new Date();
  const timestampPrefix = formatCompactUtcTimestamp(nowDate);

  const createdDirs: string[] = [];
  const stagingDirsByParent = new Map<string, string>();
  const backupDirsByRoot = new Map<string, string>();
  const fallbackBackupRootsBySkillsDir = new Map<string, string>();
  const backupDirList: string[] = [];
  const backupRecords: TransactionBackupRecord[] = [];
  const usedBackupPaths = new Set<string>();
  const journal: JournalEntry[] = [];

  const getOrCreateStagingDir = (stagingParent: string): string => {
    const key = normalizePathKey(stagingParent);
    const existing = stagingDirsByParent.get(key);
    if (existing) return existing;
    const created = createUniqueTimestampedDir(
      stagingParent,
      `${CSTACKED_STAGING_PREFIX}${timestampPrefix}`,
      createdDirs,
    );
    stagingDirsByParent.set(key, created);
    return created;
  };

  const attemptBackupToStorageRoot = (
    op: SkillTransactionOperation,
    storageRoot: string,
  ): { readonly backupDir: string; readonly backupPath: string } => {
    const rootKey = normalizePathKey(storageRoot);
    const existingBackupDir = backupDirsByRoot.get(rootKey);
    const attemptCreatedDirs: string[] = [];
    let backupDir: string;
    try {
      if (existingBackupDir) {
        backupDir = existingBackupDir;
      } else {
        ensureDirTracked(storageRoot, attemptCreatedDirs);
        backupDir = createUniqueTimestampedDir(
          join(storageRoot, CSTACKED_BACKUPS_DIRNAME),
          timestampPrefix,
          attemptCreatedDirs,
        );
      }
    } catch (error) {
      cleanupCreatedEmptyDirs(attemptCreatedDirs, []);
      throw error;
    }
    const backupPath = resolveBackupEntryPath(backupDir, op.manifestSkillsDir, op.skillId, usedBackupPaths);
    const backupPathKey = normalizePathKey(backupPath);
    try {
      ensureDirTracked(dirname(backupPath), attemptCreatedDirs);
      options.hooks?.beforeBackupEntry?.({
        skillId: op.skillId,
        destinationDir: op.destinationDir,
        backupPath,
        backupDir,
      });
      renameSync(op.destinationDir, backupPath);
    } catch (error) {
      usedBackupPaths.delete(backupPathKey);
      cleanupCreatedEmptyDirs(attemptCreatedDirs, []);
      throw error;
    }
    createdDirs.push(...attemptCreatedDirs);
    if (!existingBackupDir) {
      backupDirsByRoot.set(rootKey, backupDir);
      backupDirList.push(backupDir);
    }
    return { backupDir, backupPath };
  };

  const backupExistingEntry = (
    op: SkillTransactionOperation,
  ): { readonly backupDir: string; readonly backupPath: string } => {
    const skillsDirKey = normalizePathKey(op.physicalSkillsDir);
    const primaryStorageRoot =
      fallbackBackupRootsBySkillsDir.get(skillsDirKey) ??
      resolveTransactionStorageRoot(op.physicalSkillsDir, options.metadataDir);
    try {
      return attemptBackupToStorageRoot(op, primaryStorageRoot);
    } catch (error) {
      if (errorCode(error) !== "EXDEV") {
        throw error;
      }
      const siblingStorageRoot = resolveSiblingStorageRoot(op.physicalSkillsDir);
      if (normalizePathKey(siblingStorageRoot) === normalizePathKey(primaryStorageRoot)) {
        throw error;
      }
      const fallback = attemptBackupToStorageRoot(op, siblingStorageRoot);
      fallbackBackupRootsBySkillsDir.set(skillsDirKey, siblingStorageRoot);
      return fallback;
    }
  };

  const stagedEntries = new Map<SkillWriteOperation, { readonly stagedDir: string; readonly stagingParent: string }>();

  try {
    assertNotCancelled(options.signal);

    const writeOps = options.operations.filter((op): op is SkillWriteOperation => op.kind === "write");

    // Phase 1: Stage every written skill tree into a true sibling temp dir next to physicalSkillsDir (same mount, outside skills/).
    for (let index = 0; index < writeOps.length; index++) {
      assertNotCancelled(options.signal);
      const op = writeOps[index]!;
      const stagingParent = resolveSiblingStagingParent(op.physicalSkillsDir);
      const txStagingDir = getOrCreateStagingDir(stagingParent);
      const stagedDir = join(txStagingDir, `${String(index).padStart(4, "0")}-${op.skillId}`);

      copyOrdinarySkillTree(op.sourceSkillDir, stagedDir, op.skill);

      const stagedInspection = inspectSkillTree(stagedDir);
      if (stagedInspection.status !== "ok" || stagedInspection.digest !== op.expectedDigest) {
        throw new EngineError(
          "operational",
          `Staged skill digest verification failed for "${op.skillId}" at "${stagedDir}".`,
        );
      }

      stagedEntries.set(op, { stagedDir, stagingParent });
      options.hooks?.afterStageSkill?.({
        skillId: op.skillId,
        destinationDir: op.destinationDir,
        stagedDir,
        expectedDigest: op.expectedDigest,
        storageRoot: stagingParent,
      });
    }

    // Phase 2: Move replaced/removed entries to timestamped scope-local backups (with EXDEV sibling fallback) and swap staged trees into place.
    for (const op of options.operations) {
      assertNotCancelled(options.signal);

      if (op.kind === "write") {
        ensureDirTracked(op.physicalSkillsDir, createdDirs);
      }

      const existingKind = inspectExistingEntryKind(op.destinationDir);
      if (op.kind === "write") {
        if (!op.expectExisting && existingKind !== "missing") {
          throw new EngineError(
            "operational",
            `Destination "${op.destinationDir}" appeared unexpectedly before write; aborting transaction.`,
          );
        }
        if (op.expectExisting && existingKind === "missing") {
          throw new EngineError(
            "operational",
            `Destination "${op.destinationDir}" disappeared unexpectedly before replacement; aborting transaction.`,
          );
        }
      }

      let backupRecord: TransactionBackupRecord | null = null;
      if (existingKind !== "missing") {
        const { backupDir, backupPath } = backupExistingEntry(op);

        backupRecord = {
          skillId: op.skillId,
          destinationDir: op.destinationDir,
          backupPath,
          backupDir,
          manifestSkillsDir: op.manifestSkillsDir,
          entryKind: existingKind,
        };
        backupRecords.push(backupRecord);
        journal.push({ kind: "backed-up", backup: backupRecord });
      }

      if (op.kind === "write") {
        const stagedDir = stagedEntries.get(op)!.stagedDir;
        options.hooks?.beforeSwapSkill?.({
          skillId: op.skillId,
          destinationDir: op.destinationDir,
          stagedDir,
          backupPath: backupRecord ? backupRecord.backupPath : null,
        });

        renameSync(stagedDir, op.destinationDir);
        journal.push({
          kind: "placed",
          skillId: op.skillId,
          destinationDir: op.destinationDir,
        });
      }
    }

    // Phase 3: Verify installed complete-tree content digests after moving staged directories into place.
    for (const op of writeOps) {
      assertNotCancelled(options.signal);
      options.hooks?.beforeVerifyInstalled?.({
        skillId: op.skillId,
        destinationDir: op.destinationDir,
        expectedDigest: op.expectedDigest,
      });

      const verified = inspectSkillTree(op.destinationDir);
      if (verified.status !== "ok" || verified.digest !== op.expectedDigest) {
        const detail =
          verified.status === "ok"
            ? `expected ${op.expectedDigest}, observed ${verified.digest}`
            : verified.status === "missing"
              ? "destination is missing after swap"
              : verified.issues.map((issue) => `${issue.path}: ${issue.message}`).join("; ");
        throw new EngineError(
          "operational",
          `Post-write digest verification failed for skill "${op.skillId}" at "${op.destinationDir}" (${detail}).`,
        );
      }
    }

    // Phase 4: Atomically commit the Installation manifest (when updates are needed).
    if (options.commitManifest) {
      assertNotCancelled(options.signal);
      options.hooks?.beforeCommitManifest?.({ manifestPath: options.manifestPath });
      ensureDirTracked(dirname(options.manifestPath), createdDirs);
      options.commitManifest();
    }

    // Phase 5: Commit succeeded — clean up temporary staging directories and retain backups for recovery.
    cleanupStagingDirs(stagingDirsByParent);

    return {
      backups: backupRecords,
      backupDirs: backupDirList,
    };
  } catch (primaryError) {
    const rollbackFailures: TransactionRollbackFailure[] = [];
    const unrestoredBackups: TransactionBackupRecord[] = [];
    const blockedDestinations = new Set<string>();

    // Reverse-order rollback of every placed directory and moved backup.
    for (let i = journal.length - 1; i >= 0; i--) {
      const entry = journal[i]!;

      if (entry.kind === "placed") {
        try {
          rmSync(entry.destinationDir, { recursive: true, force: true });
        } catch (error) {
          blockedDestinations.add(normalizePathKey(entry.destinationDir));
          rollbackFailures.push({
            skillId: entry.skillId,
            destinationDir: entry.destinationDir,
            stage: "remove-placed",
            message: errorMessage(error),
          });
        }
        continue;
      }

      const backup = entry.backup;
      const normalizedDest = normalizePathKey(backup.destinationDir);

      if (blockedDestinations.has(normalizedDest)) {
        unrestoredBackups.push(backup);
        rollbackFailures.push({
          skillId: backup.skillId,
          destinationDir: backup.destinationDir,
          backupPath: backup.backupPath,
          backupDir: backup.backupDir,
          stage: "restore-backup",
          message: "destination remained occupied after failed cleanup; backup left untouched",
        });
        continue;
      }

      try {
        options.hooks?.beforeRestoreBackup?.({
          skillId: backup.skillId,
          destinationDir: backup.destinationDir,
          backupPath: backup.backupPath,
          backupDir: backup.backupDir,
        });
        const currentKind = inspectExistingEntryKind(backup.destinationDir);
        if (currentKind !== "missing") {
          throw new Error(`destination "${backup.destinationDir}" is already occupied (${currentKind})`);
        }
        renameSync(backup.backupPath, backup.destinationDir);
      } catch (error) {
        unrestoredBackups.push(backup);
        rollbackFailures.push({
          skillId: backup.skillId,
          destinationDir: backup.destinationDir,
          backupPath: backup.backupPath,
          backupDir: backup.backupDir,
          stage: "restore-backup",
          message: errorMessage(error),
        });
      }
    }

    cleanupStagingDirs(stagingDirsByParent);

    // Protect any backup directories containing un-restored backups before pruning newly created empty dirs.
    const protectedTargets = unrestoredBackups.flatMap((backup) => [backup.backupPath, backup.backupDir]);
    cleanupCreatedEmptyDirs(createdDirs, protectedTargets);

    const primaryMessage = errorMessage(primaryError);
    if (rollbackFailures.length > 0) {
      const preservedDirs = Array.from(new Set(unrestoredBackups.map((backup) => backup.backupDir)));
      throw new TransactionRollbackError({
        primaryMessage,
        rollbackFailures,
        preservedBackups: unrestoredBackups,
        backupDirs: preservedDirs,
      });
    }

    if (primaryError instanceof InstallationCancelledError) {
      throw primaryError;
    }

    if (journal.length > 0) {
      throw new EngineError("operational", `${primaryMessage} Rolled back all changes cleanly.`);
    }

    if (primaryError instanceof EngineError) {
      throw primaryError;
    }
    throw new EngineError("operational", primaryMessage);
  }
}
