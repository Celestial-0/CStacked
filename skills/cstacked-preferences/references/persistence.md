# Persistent preference changes

Use this procedure only when the user requests a persistent CStacked preference
change. Preserve the host hierarchy, current request, and project conventions.

## Source and scope

1. Identify the requested preference and installation scope. Include the projects,
   hosts, and project or global installation roots that the request covers.
   Inspect their installed CStacked skills through the supported inventory command.
   Keep inaccessible roots unverified.
2. Locate the source checkout for those installations. Confirm its provenance
   against the installation records when available. Verify its `package.json`,
    `scripts/skill-package.ts`, and `shared-references.json`.
   The canonical baseline is `references/celestials-taste.md` at that package root.
   Each installed skill's `references/celestials-taste.md` is a generated copy.
   If the source is unavailable or ambiguous, request the source checkout path.
   Keep persistence incomplete until the source is identified and readable.
3. Read the canonical baseline and affected installed copies. Preserve existing
   preferences and unrelated work. Identify local changes before any refresh.
   Resolve a conflicting local preference within the request's authority.
   Ask for a decision only when that conflict prevents a safe scoped change.

## Apply and verify

1. Edit only the requested preference in canonical `references/celestials-taste.md`.
   Use `shared-references.json` to identify every dependent skill.
   From the source package root, run `bun run materialize` and `bun run validate`.
   Run the applicable package checks. Retain the changed source and generated copies.
2. Match those dependent skills against the installed inventory in scope.
   Name every installation that needs a refresh. Include installed specialists,
   even when they do not invoke `cstacked-preferences`. A partial installation needs
   only its affected installed skills; do not install absent skills without scope.
3. Inspect the source package's refresh instructions in `README.md`.
   For the pinned local-source workflow, run this command from each consumer project:

   ```sh
   bunx skills@1.10.1 add <absolute-package-root> --skill <affected-installed-ids> --agent <host> --yes --copy
   ```

   Select each verified installation root and host. Use the documented global
   option only for a global installation within the request's scope.
   Local-source `update` does not refresh these copies.
   The `add` command overwrites selected installed directories.
   Preserve custom guidance through a scoped merge when an overwrite would lose it.
   Resolve an unsafe overwrite before running the command.
4. Read the installed copies after refresh. Compare each affected defaults file
   with the intended canonical bytes, including any explicitly retained local
   variation. Check that unrelated installed content remains intact.
   Repeat materialization against unchanged source. Require zero changed copies.
   Keep failed or unreadable installations incomplete.
5. Report the canonical source, changed preference, materialization result, and
   exact refreshed installation roots and skill IDs. List omitted, stale, failed,
   and unverified installations separately. Report a selective refresh as partial
   when another affected installation in scope remains stale or unverified.
   State the actual partial installation when only some collection skills exist.
   Do not claim collection-wide or cross-host persistence from narrower checks.
