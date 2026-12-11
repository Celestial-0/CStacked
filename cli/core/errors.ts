export type EngineErrorKind = "usage" | "operational";

export class EngineError extends Error {
  readonly kind: EngineErrorKind;

  constructor(kind: EngineErrorKind, message: string) {
    super(message);
    this.name = "EngineError";
    this.kind = kind;
  }
}

export class InstallationCancelledError extends EngineError {
  constructor(message = "Installation cancelled.") {
    super("operational", message);
    this.name = "InstallationCancelledError";
  }
}

export type BackupEntryKind = "directory" | "file" | "symlink" | "other";

export interface TransactionBackupRecord {
  readonly skillId: string;
  readonly destinationDir: string;
  readonly backupPath: string;
  readonly backupDir: string;
  readonly manifestSkillsDir: string;
  readonly entryKind: BackupEntryKind;
}

export interface TransactionRollbackFailure {
  readonly skillId: string;
  readonly destinationDir: string;
  readonly backupPath?: string;
  readonly backupDir?: string;
  readonly stage: "remove-placed" | "restore-backup";
  readonly message: string;
}

export class TransactionRollbackError extends EngineError {
  readonly primaryMessage: string;
  readonly rollbackFailures: readonly TransactionRollbackFailure[];
  readonly preservedBackups: readonly TransactionBackupRecord[];
  readonly backupDirs: readonly string[];

  constructor(options: {
    readonly primaryMessage: string;
    readonly rollbackFailures: readonly TransactionRollbackFailure[];
    readonly preservedBackups: readonly TransactionBackupRecord[];
    readonly backupDirs: readonly string[];
  }) {
    const lines: string[] = [
      `${options.primaryMessage} Rollback did not complete cleanly; preserved backups were left untouched.`,
    ];
    for (const failure of options.rollbackFailures) {
      lines.push(`Rollback failure (${failure.stage}) for "${failure.skillId}" at "${failure.destinationDir}": ${failure.message}`);
    }
    for (const backupDir of options.backupDirs) {
      lines.push(`Backup directory: ${backupDir}`);
    }
    for (const backup of options.preservedBackups) {
      lines.push(`Recovery backup for "${backup.skillId}": ${backup.backupPath} -> ${backup.destinationDir}`);
    }
    super("operational", lines.join("\n"));
    this.name = "TransactionRollbackError";
    this.primaryMessage = options.primaryMessage;
    this.rollbackFailures = options.rollbackFailures;
    this.preservedBackups = options.preservedBackups;
    this.backupDirs = options.backupDirs;
  }
}

export function assertNotCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new InstallationCancelledError();
  }
}
