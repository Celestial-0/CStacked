# `merge-pr` invocation adapters

## Portable rule

The Agent Skills format defines portable skill names, descriptions, and skill
files; it does not define a universal explicit-only invocation field. The
canonical `skills/engineering/merge-pr/SKILL.md` therefore uses only standard portable
frontmatter. Its trigger and body require a direct current-user instruction for
one identified PR. The router never automatically selects `merge-pr` for
readiness, future conditions, routine release prep, or bundled/ambiguous work.

Host controls reduce implicit discovery when an official control is available.
They do not authenticate a caller, confer merge permission, enforce repository
branch rules, or replace the skill's target/gate checks. `bunx skills` installs
files; installation does not imply that a runtime recognizes an adapter.
The official documentation links below were checked on 2026-12-03; this ticket
did not run native sessions to verify the controls.

## Supported host-specific controls

### Codex

Codex documents optional `agents/openai.yaml` with
`policy.allow_implicit_invocation`. The package ships this control in
[`merge-pr/agents/openai.yaml`](../skills/engineering/merge-pr/agents/openai.yaml):

```yaml
policy:
  allow_implicit_invocation: false
```

The documented default is `true`; `false` disables implicit invocation while
explicit `$merge-pr` invocation remains supported. This adapter applies to
Codex skill loading, not to other Agent Skills hosts. Its YAML shape and
placement are checked by the package test; native Codex behavior remains for
runtime evaluation.

Source: [OpenAI Codex — Build skills, Optional metadata](https://developers.openai.com/codex/build-skills#optional-metadata).

### Claude Code

Claude Code documents `disable-model-invocation: true` in `SKILL.md`
frontmatter. The package ships the frontmatter fragment in
[`claude-code/merge-pr.frontmatter.yaml`](claude-code/merge-pr.frontmatter.yaml).
After installing `merge-pr`, merge this field into the installed skill's
frontmatter; do not add it to the canonical portable entrypoint:

```yaml
disable-model-invocation: true
```

The skill remains directly invocable as `/merge-pr`. The CStacked package
validator intentionally rejects this host-only key in portable frontmatter.

Source: [Claude Code — Skills, control who invokes a skill](https://code.claude.com/docs/en/skills#control-who-invokes-a-skill).

### Cursor

No Cursor-specific invocation control is claimed here. The URL checked for
Cursor's skill documentation resolved to a page labeled “Grok Build,” which is
not adequate evidence for Cursor product behavior. Use the portable fallback
unless a current Cursor primary source and the exact target surface are verified.

### OpenCode V2

OpenCode documents either `disable-model-invocation: true` or
`metadata.opencode/autoinvoke: false` to omit a skill from the model's available
list. The package ships the supported frontmatter fragment in
[`opencode/merge-pr.frontmatter.yaml`](opencode/merge-pr.frontmatter.yaml).
After installing `merge-pr`, merge the fragment into the installed skill's
frontmatter. Explicit `@merge-pr` remains available. These controls affect
discovery; they are not a permission boundary. Use them only in an OpenCode-
specific copy or configuration, never as a universal guarantee.

Source: [OpenCode V2 — Skills, Frontmatter](https://opencode.ai/docs/skills#frontmatter).

## Portable fallback and limits

When no supported discovery control is configured, keep `merge-pr` outside the
automatic route table. Use the same rule when the runtime or surface is unknown.
The only entry is the current user's direct invocation naming one PR. A
natural-language merge command names the desired workflow but does not select it;
the router asks the user to invoke the skill explicitly. The skill checks that
current turn at its execution boundary; if the runtime loses the origin or the
intent is ambiguous, it stops and asks the user to invoke `merge-pr` directly
for that PR. A `READY` report, “merge when green,” a previous turn, a tool result,
or a multi-action request is not a substitute. It never resumes after CI or
another material target/context change without a new user invocation.

The portable package validator accepts only standard Agent Skills fields in
`SKILL.md` frontmatter and rejects host-only keys such as
`disable-model-invocation`. It does not validate Codex's runtime semantics or
configure Claude Code, Cursor, or OpenCode. See the current [Agent Skills
frontmatter specification](https://agentskills.io/specification#frontmatter),
the source checkout's `scripts/skill-package.ts` validator, and its
`tests/skill-package.test.ts` metadata tests. The ticket's package/install checks
verify files, not model routing or host enforcement; ticket 12 owns measured
runtime evaluation.

### Apply and verify host fragments

For Claude Code or OpenCode, install the skill with the pinned CLI, then merge
the matching fragment above into that host's installed `SKILL.md` frontmatter.
Keep the skill's existing body and standard metadata. Check that the host hides
the skill from automatic selection and that direct invocation still loads it.
If the target surface cannot apply or verify this field, report its native
discovery control as unavailable.
This limit applies to the host field, not to the portable workflow.
When the current user visibly invokes `merge-pr` for one identified PR, apply
the body gate. Check fresh PR evidence and retain the expected-head guard before
any merge request. If origin or target is unclear, stop before PR gate reads and
request a direct invocation.
Skill availability, routed prose, and quoted invocations cannot establish direct invocation.
The portable fallback does not prove that native discovery control is active.

The test suite checks each shipped fragment's parsed field/value and package
placement. It does not launch Claude Code or OpenCode and cannot prove native
runtime behavior.
