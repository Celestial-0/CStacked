# CStacked CLI Architecture

`cli/` is the published Node `>=24.24.0` (`ES2025`, zero third-party runtime dependencies) runtime source for `cstacked`. It is organized as a nested feature-based architecture behind three root entrypoints:

- `cli/main.ts` — executable bootstrap bundled into `dist/cstacked.mjs` (sole owner of `import.meta.filename`).
- `cli/cli.ts` — importable CLI runner (`runCli`, `EXIT_SUCCESS`, `EXIT_FAILURE`, `EXIT_USAGE`, `CliOptions`).
- `cli/index.ts` — narrow programmatic engine facade exporting the 12 supported runtime symbols and public types.

## List supported agent targets

Import the engine functions and types from `cli/index.ts`. The example collects
the IDs of all supported agent targets. The documentation test uses the
TypeScript compiler to compare the example with the current engine API and target types.

```ts cstacked-check
import { listAgentTargets, type AgentTargetId } from "./index.ts";

const targetIds: AgentTargetId[] = listAgentTargets().map(({ id }) => id);
void targetIds;
```

## Layers

```text
cli/
├── core/        Deep domain & filesystem mechanics (no CLI/argv/stdout)
│   ├── constants.ts
│   ├── errors.ts
│   ├── inventory/       Ordinary tree walk, cstacked-skill-tree-v1 hashing, collection discovery/validation
│   ├── collection.ts    Bundled collection & package.json readers/selectors
│   ├── targets/         Agent target catalog, canonical paths, scope/collision validation
│   ├── manifest/        Schema v1 manifest read/merge/SemVer/atomic write
│   ├── transaction/     Staging, timestamped backups, atomic swap, rollback, manifest commit
│   └── reconciliation/  Ancestor security, destination classification, preflight stability, authorization, scope inspection
├── shell/       Shared CLI transport (no domain/filesystem rules)
│   ├── options.ts       CliOptions & exit codes
│   ├── command.ts       Declarative CliCommand contract & CommandContext
│   ├── arguments.ts     Shared node:util parseArgs & scope/agent validation
│   ├── terminal.ts      Interactive terminal I/O, cancellation, protected prompt loop
│   └── router.ts        Typed command registry, top-level help/version, dispatch
└── features/    Vertical feature slices (engine workflow + declarative CLI command)
    ├── list/
    ├── install/
    ├── status/
    ├── restore/
    └── uninstall/
```

## Dependency DAG

`tests/runtime-boundaries.test.ts` mechanically enforces zero import cycles across `cli/**/*.ts` and these strict layer rules:

1. `cli/core/` imports only lower-tier `cli/core/` public entries (`constants`/`errors`/`inventory` → `collection`/`targets` → `manifest` → `transaction` → `reconciliation`).
2. `cli/features/<name>/*` (non-`command.ts`) imports only its own feature files and `cli/core/` public entries — never sibling features or `cli/shell/`.
3. `cli/features/<name>/command.ts` imports only its own `./index.ts` and `cli/shell/` helpers (excluding `router.ts`) — never `cli/core/` directly.
4. `cli/shell/` imports only `cli/shell/`, `cli/index.ts`, and (in `router.ts`) `cli/features/*/command.ts`.
5. `cli/index.ts` imports only `cli/features/*/index.ts`, `cli/core/{collection,errors,targets/index,inventory/index}.ts` for runtime values, and `cli/core/` public entries for types.
6. `cli/cli.ts` imports only `cli/shell/router.ts` and `cli/shell/options.ts`.
7. `cli/main.ts` imports only `cli/cli.ts`.
