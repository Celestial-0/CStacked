# Watch ownership

Use one monitor owner for the PR across parent and child sessions. A request to a
child to watch the same PR does not end the parent's watch or transfer ownership.
Follow the host's documented discovery, reuse, transfer, stop, and cleanup rules.
Use only capabilities available in the current environment.

## Before a start, replacement, resume, or handoff

1. Identify the designated owner and the requested signal, expiration, and stop
   condition. Include any known parent or child watch for the same PR.
2. Inspect existing watch state and ownership when the host exposes them. Record
   the watch identifier if available, actual owner, active state, and observation
   source. A proposed owner is not yet the active owner.
3. Reuse a suitable existing watch through the host's supported path. Keep its
   actual owner unless a supported transfer completes. Do not start another watch
   merely because work moved to a child or another session.
4. If ownership must change, use one of the supported transfer paths below. Verify
   authority for that path. Another owner's watch stays intact without authority
   to transfer or stop it.
5. Carry the last verified PR observation to the selected owner. Include its time,
   source, PR identity, head, base, checks, reviews, and other observed PR state.
   Keep supported event identifiers or cursors and prior reporting records.
   Keep unresolved coverage intervals. Record missing observation or event records
   explicitly. Preserve this record before a fresh read.

## Transfer paths

- If the host supports a native transfer of one active watch, use it under the
  host's ownership rules. Confirm the new owner and that the prior ownership
  ended. Record how prior ownership ended and that the same watch remains active.
  Do not start a second watch.
- Otherwise, have the prior owner or an authorized actor stop the prior watch.
  Confirm that it is inactive before the new owner starts a replacement. A stop
  request or a handoff message alone does not confirm a stop. Record the prior
  owner, stop result, and supporting observation. Then record the new owner and
  actual start result. If the stop fails or remains unknown, leave the replacement
  unstarted and report the blocker.

Keep the requested monitoring bounds through a handoff. Record the signal,
expiration, and stop condition that the new owner will use. Follow host cleanup
rules at completion. Stop only watches within your authority.

## Observation recovery

Apply these steps after a start, replacement, or resume. Use them after a transfer
when observation was interrupted. Keep the ownership gates above.

1. Confirm the actual watch state through supported controls. A requested start or
   resume does not establish an active watch.
2. Refresh current PR state. Record its time, source, head, and base separately
   from the carried observation. If the read fails, retain the last verified
   observation and label current PR state unknown.
3. Use host-supported replay or history to check the interval from the carried
   observation through the fresh read. Record the source and its supported coverage
   bounds. Reconcile each requested signal only where that source supplies evidence.
   If a fresh read fails, report coverage only through the supported history boundary.
   Keep the remaining interval open.
4. Report recovered events with their times and revisions when available. Separate
   historical failures and successful reruns from current CI state. Use retained
   event identifiers or reporting records to suppress duplicate reports. Record
   uncertain event identity when supported evidence cannot resolve a duplicate.
5. Mark each uncovered interval unverified. Keep recovered events separate from
   those intervals when history is partial. Equal endpoint states do not establish
   continuous coverage. Keep unresolved intervals through later handoffs and resumes.
6. If no prior observation exists, establish a fresh baseline from a successful read.
   Report earlier coverage as unknown. Retain the new observation and event records
   for the next recovery. A fresh baseline does not clear an existing coverage gap.

## Monitor lifecycle notices

Handle a stop, read failure, expiration, or uncertain watch state separately from
a PR event. Report the confirmed monitor state and the notice source. If a notice
does not establish a stop, report the watch state as uncertain.

Report the last verified PR observation with its time and source. Attempt a current
read only through available supported access. If it fails, label current PR state
unknown. Pending CI remains pending as of its observation. A stopped watch does
not establish failed CI or a failed PR.

Give a supported recovery action within the original signal, expiration, and stop
condition. Recheck ownership before a restart or replacement. Apply observation
recovery after activation. If the bounds have ended or recovery controls are
unavailable, give a one-time state check as the next step. Do not extend the watch
or invent a retry loop. Report missing access when even that check is unavailable.

## Missing controls or uncertain state

Report unsupported discovery, ownership inspection, transfer, or stop controls
explicitly. Do not infer that no watch exists from unavailable inspection. Do not
claim exclusive ownership without supporting evidence. If a known or suspected
prior watch cannot be safely reused, transferred, or confirmed stopped, leave the
replacement unstarted. Use BLOCKED for missing ownership or required state. Use
ISSUES when the supported capability cannot safely start the requested monitor.
Name the exact limit and next step, such as a supported handoff by the current
owner or a one-time state check. Add no watcher API, polling loop, or schedule.

Watch ownership does not grant authority to change code, post, merge, deploy, or
change permissions. Keep observed events separate from current PR state. Pass the
current head and fresh evidence to any authorized next action.
