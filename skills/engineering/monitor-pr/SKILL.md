---
name: monitor-pr
description: >-
  Checks a pull request's current CI and review state and uses an actually
  supported event-driven monitor when available. Use when asked to watch,
  monitor, or babysit PR activity.
---

# Monitor a pull request

## Contract

- Trigger: the user asks to watch, monitor, babysit, or wait for CI, reviews,
  comments, conflicts, or another pull request event.
- Inputs: PR identity, current head and base, signals to observe, current CI and
  review state, available target-platform event or watcher capabilities,
  supported frequency and expiration controls, ownership, and the requested next
  action. Include the last verified observation, its time, and prior event records
  when available.
- Output: an observed-state report and, only when supported and requested, a
  monitoring plan or active monitor that names the PR, signal, event or supported
  polling mode, frequency, expiration, owner, next action, and limits.
- Completion: the current state is separated from the future monitoring plan;
  every claimed check or event was actually observed; unsupported monitoring is
  reported with a clear next step. Report monitor state and unverified intervals
  separately from PR state.
- Failure: use BLOCKED when the PR, access, ownership, or required current state
  is unavailable. Use ISSUES when no supported monitor exists, a signal cannot be
  observed, or the requested monitoring cannot be started safely.

Read [Celestial's taste](references/celestials-taste.md).

## Inspect the actual monitoring path

1. Preserve the last verified PR observation before a fresh read. Keep its time,
   source, and event records. Resolve the PR and record the current head, base,
   status, checks, reviews, discussions, conflicts, and last observed event.
   Record the observation time and source. Read the target platform's
   current state through capabilities actually available in this environment.
   Do not infer green checks or reviewed status from a summary.
2. Inventory the real event-driven capability available to this session and
   target. Prefer its documented event signal. If the platform supports a
   bounded polling mode, record its supported frequency, expiration, and owner
   only when the user requested monitoring and that mode is available. Do not
   invent a watcher API, write a polling or sleep loop, or schedule unrequested
   polling.
3. Designate one monitor owner for the PR before starting or taking over a watch.
   Inspect or reuse an existing watch when the host supports it. Read
   [watch ownership and recovery](references/watch-ownership.md) before a start,
   replacement, resume, or handoff.
   Transfer the existing watch or confirm the prior watch stopped before starting
   a replacement under the host's documented ownership rules. Never stop another
   owner's watch without authority. Report unavailable ownership inspection.
4. If no supported monitor is available, state the exact missing capability and
   give a clear next step, such as asking the user to provide access to the
   platform's event mechanism or to request a one-time state check. Do not claim
   that the PR is being watched.
5. When a supported monitor is active, record its target, signal, start time or
   revision, cadence or event condition, expiration, ownership, and stop or
   handoff condition. On transfer, include the prior owner, prior stop or completed
   native transfer, new owner, and supporting observation. Apply the reference's
   observation recovery steps after a start, replacement, or resume. A wake-up or
   new event is evidence that something changed. It grants no permission to modify
   code, post, merge, deploy, or change permissions.
6. Distinguish a PR event from a monitor lifecycle notice. For a stopped or uncertain
   watch, use the reference's monitor lifecycle procedure. Report the last verified
   PR state and its time when a current read fails. For an observed PR event,
   report the exact event and current state. Then name the smallest next skill.
   Use `comment-pr` for an evidence-backed response,
   `update-pr` for an in-scope code update, and `prepare-pr` for a fresh
   merge-readiness check. Recheck authority before any action.

## Handoff

Return the observed PR state with its time and source. Report monitor state,
capability and ownership, signal, event or supported polling details, frequency,
expiration, recovered events, unverified intervals, next action, and limits.
For a PR event, hand off to `comment-pr`, `update-pr`, or `prepare-pr` with the
event evidence and current head. Monitoring itself grants no authority to post,
change, merge, or deploy. Check the destination and do not claim a monitor or event was available
when it was not.
