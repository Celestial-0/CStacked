export function createCopyController({
  feedbackDurationMs = 1800,
  schedule = (fn, ms) => setTimeout(fn, ms),
  cancel = (handle) => clearTimeout(handle),
} = {}) {
  const states = new WeakMap();
  // All buttons share the clipboard and the live region. Each button has its own timer.
  let latestWrite = 0;

  function reset(target, onReset) {
    const previous = states.get(target);
    if (previous?.timer != null) cancel(previous.timer);
    states.delete(target);
    onReset?.(target);
  }

  function setValue(target, value, onReset) {
    const previous = states.get(target);
    if (previous && previous.value !== value) reset(target, onReset);
  }

  async function copy(target, value, {
    write,
    fallback,
    isAvailable = () => true,
    onReset,
    onResult,
    onAnnounce,
  }) {
    reset(target, onReset);
    if (!value) return;

    const request = ++latestWrite;
    const state = { value, timer: null };
    states.set(target, state);
    const isStale = () => request !== latestWrite || states.get(target) !== state || !isAvailable();

    let copied = false;
    let usedFallback = false;
    try {
      await write(value);
      copied = true;
    } catch {
      if (isStale()) return { stale: true, copied, usedFallback };
      usedFallback = true;
      try {
        copied = Boolean(fallback?.(value));
      } catch {
        copied = false;
      }
    }

    if (isStale()) return { stale: true, copied, usedFallback };

    const result = { copied, usedFallback, value };
    onResult?.(target, result);
    onAnnounce?.(result);
    state.timer = schedule(() => {
      if (states.get(target) !== state) return;
      states.delete(target);
      onReset?.(target);
    }, feedbackDurationMs);
    return { stale: false, copied, usedFallback };
  }

  return { setValue, reset, copy };
}
