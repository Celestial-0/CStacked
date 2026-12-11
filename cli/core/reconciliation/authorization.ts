import { EngineError, InstallationCancelledError, assertNotCancelled } from "../errors.ts";

function raceWithAbortSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    promise.catch(() => {});
    return Promise.reject(new InstallationCancelledError());
  }
  return new Promise<T>((resolvePromise, rejectPromise) => {
    const onAbort = (): void => {
      rejectPromise(new InstallationCancelledError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolvePromise(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        rejectPromise(error);
      },
    );
  });
}

export async function authorizeProtectedGroups<
  TGroup extends {
    readonly placements: readonly {
      readonly skillId: string;
      readonly classification: string;
      readonly destinationDir: string;
      readonly reason: string;
    }[];
  },
>(options: {
  readonly protectedGroups: readonly TGroup[];
  readonly force?: boolean;
  readonly confirmProtectedGroup?: (group: TGroup) => boolean | Promise<boolean>;
  readonly signal?: AbortSignal;
  readonly requiredMessage: (summary: string) => string;
  readonly declinedMessage: string;
}): Promise<boolean> {
  if (options.protectedGroups.length === 0 || options.force) {
    return false;
  }
  if (!options.confirmProtectedGroup) {
    const summary = options.protectedGroups
      .flatMap((group) =>
        group.placements.map(
          (item) => `${item.skillId} [${item.classification}] at "${item.destinationDir}" (${item.reason})`,
        ),
      )
      .join("; ");
    throw new EngineError("operational", options.requiredMessage(summary));
  }

  for (const group of options.protectedGroups) {
    assertNotCancelled(options.signal);
    const approved = await raceWithAbortSignal(
      Promise.resolve(options.confirmProtectedGroup(group)),
      options.signal,
    );
    assertNotCancelled(options.signal);
    if (!approved) {
      throw new EngineError("operational", options.declinedMessage);
    }
  }
  return true;
}
