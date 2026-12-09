---
name: create-tickets
description: >-
  Decomposes an accepted specification into useful, dependency-linked delivery
  tickets. Use when the specification exists and its ticket graph is missing.
---

# Create tickets

## Contract

- Trigger: an accepted specification needs an implementable breakdown.
- Inputs: the full specification and evidence links, plus the target project's
  tracker, identifier, numbering, filename, blocker, status, and storage rules.
- Output: one ticket per useful delivery slice in the project's established
  tracker, with an explicit output, acceptance and verification checks, and
  blocker edges.

Read [Celestial's taste](references/celestials-taste.md) and the
[ticket guide](references/tickets.md).

## Build the ticket graph

1. Read the full accepted spec and inspect the project's actual tracker rules.
   Apply the ticket guide's accepted-contract check before decomposition.
   Use `setup-project-workflow` if numbering, storage, blocker syntax, or
   verification conventions are unknown. Keep the spec as the source of scope.
2. Split work into independently useful, demonstrable slices. Each ticket
   states its goal, included scope, output, acceptance checks, and verification
   approach. Use the local issue template and local identifier, filename, and
   status conventions. For caller migrations, apply the ticket guide's conditional
   migration slices and retirement checks.
3. Add a blocker edge only when a prerequisite genuinely gates the ticket.
   List every blocker using the local syntax, including an explicit local
   equivalent of `none` for an unblocked ticket. Number tickets in dependency
   order only when that is the project's rule.
4. Apply the ticket guide's graph checks to references, cycles, and the ready
   frontier. Preserve real tracker dependencies outside the selected folder.
   Verify their identity and completion through a tracker-aware validator or
   direct tracker inspection. Use the flat-folder checker only within its
   supported scope. Record manual checks and their limits. Apply the guide's
   acceptance coverage check before saving the graph.
5. Save one ticket per local tracker record. Keep the spec and tickets as
   separate artifacts. Do not implement the tickets or silently revise the
   accepted spec.

## Completion and failure

PASS means every ticket follows local conventions and has observable acceptance
and verification checks tied to its scope. The graph covers material accepted
behavior without added scope, unverified references, or cycles. A verified open
prerequisite can remain in a valid graph. Keep its dependent tickets blocked.
For a multi-ticket graph, name `implement-spec` and pass the spec plus the ticket
directory or tracker links. For one ready ticket, name `implement-ticket` and
pass that ticket and its verification context.

Use ISSUES when the graph is usable but an explicitly labeled non-blocking
assumption remains. Use BLOCKED when the spec has a scope conflict, a required
decision is open, a required reference cannot be verified, or tracker
conventions/storage are unavailable. Preserve the spec, identify the exact gap,
and name `write-spec`, `frame-problem`, or
`setup-project-workflow` with the relevant artifact as input. Do not invent a
universal tracker path or publish an ambiguous graph.
