# Optional adapters (reference-only for `0.0.2`)

For `cstacked@0.0.2`, the host adapter files under `adapters/` are shipped as
**reference-only documentation**. Neither `cstacked install` nor `skills add`
automatically applies these fragments or mutates host application configuration
files.

Keep host-specific policy files, tool declarations, hooks, and integration notes
here when a runtime needs them. None are required by this foundation. Add an
adapter only with installation instructions and checks for the named runtime.

Portable skills keep their own behavior and authority rules. An adapter may
restrict a workflow or expose supported host features; it cannot grant user
approval or become the only enforcement of a consequential action's boundary.

For evidence-backed, host-specific explicit-invocation controls for `merge-pr`,
see [merge-pr invocation adapters](merge-pr-invocation.md), including the
shipped Claude Code and OpenCode frontmatter fragments. Apply and verify each
fragment manually after installation; the Codex setting is included with the
skill. The portable router and skill remain safe when an adapter is absent or
unsupported.
