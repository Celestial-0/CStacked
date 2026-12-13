# CStacked

CStacked is a portable collection of 34 skills in the Agent Skills format, guided
by Celestial's taste. Its source groups 30 workflows under `engineering` and
`edit-prose` under `communication`. The collection router (`cstacked`),
cross-cutting presentation skill (`focused-response`), and shared-preferences
entrypoint (`cstacked-preferences`) remain at the collection level (`root`).
Stable skill IDs and installed host paths do not include the source category.

## License and attribution

CStacked uses a split license (`(MIT AND CC-BY-4.0)`):

- **Skills and written content (CC BY 4.0):** The written skills, references,
  README content, and reference-only adapter documentation are licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) by Yash Kumar Singh
  (Celestial-0). You may use, adapt, and redistribute them, including
  commercially, provided that you credit CStacked and Yash Kumar Singh
  (Celestial-0), link to the license, and indicate changes. Each skill includes
  a local `NOTICE.md` so the attribution travels with standalone skill
  installations.
- **CLI executable, TypeScript source, and repository tooling (MIT):** The
  published `cstacked` CLI executable (`dist/cstacked.mjs`), TypeScript source
  code, scripts, tests, workflows, and other repository tooling are licensed
  under the MIT License.

Suggested attribution for written skill content:

> Adapted from [CStacked](https://github.com/Celestial-0/CStacked) by Yash Kumar
> Singh (Celestial-0), licensed under
> [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
> Changes: describe your changes here.

See [LICENSE.md](LICENSE.md) for the complete arrangement. The attribution
requirement applies when sharing the licensed skill material or an adaptation;
merely running a skill to produce unrelated output does not by itself make that
output an adaptation.

## Install

`cstacked@0.0.3` supports two independent installation routes for the same
34-skill CStacked collection. The commands below apply after an approved public
release; preparing this checkout does not publish it.

### Native CStacked CLI (npm)

Requires **Node >= 24.24.0** or **Bun**. The `cstacked` CLI ships with zero
runtime dependencies, sends no telemetry, and installs self-contained skill
copies without adding `cstacked` to your project dependencies.

```sh
bunx cstacked install
# or
npx cstacked install
```

By default, `cstacked install` performs a project installation and prompts for
agent targets (`universal`, `codex`, `claude-code`, `opencode`, `cursor`).

Commands and common options:

```sh
# Inspect all 34 bundled skills grouped by category without writing files
bunx cstacked list

# Non-interactive project installation to the universal .agents/skills directory
bunx cstacked install --yes

# Global installation for specific agent targets
bunx cstacked install --global --agent codex --agent claude-code

# Custom destination directory for any agent
bunx cstacked install --dir ./my-agent/skills

# Install a subset by skill ID or category (engineering, communication, root)
bunx cstacked install --category root --skill tdd --agent universal

# Check installation state (clean, outdated, edited, missing, unknown) without writing
bunx cstacked status
bunx cstacked status --global --agent claude-code

# Restore missing or modified tracked skills from the bundled collection
bunx cstacked restore --skill tdd
bunx cstacked restore --force --agent universal

# Uninstall tracked skills (supports --global, --agent, --dir, --skill, --category)
bunx cstacked uninstall --skill tdd
bunx cstacked uninstall --dir ./my-agent/skills --force
```

Scope and filter flags (`--global`, `--agent`, `--dir`, `--skill`, `--category`)
apply consistently across `install`, `status`, `restore`, and `uninstall`.
`--yes` accepts non-destructive defaults (such as the default `universal` target
in project or global scope) without bypassing overwrite or removal safeguards.
`--force` explicitly authorizes replacing, restoring, or removing protected
placements (`edited`, `unknown`, or version downgrades); CStacked writes
timestamped backups outside discoverable skill roots before replacing or
removing protected entries.

Installed skills remain completely self-contained after ephemeral `bunx`/`npx`
package caches are removed. CStacked stores its scope-local installation
manifest outside discoverable skill directories and leaves any upstream `skills`
lockfiles untouched.

### Direct GitHub route (`skills` CLI)

If you already use the official `skills` CLI ecosystem, you can install the
exact same 34 skills directly from GitHub:

```sh
bunx skills add Celestial-0/CStacked
# or
npx skills add Celestial-0/CStacked
```

Native `cstacked` and `skills add Celestial-0/CStacked` are independent writers
that produce identical skill trees and do not share lockfiles or installation
metadata. Subsequent `cstacked` runs detect external installations or edits by
comparing on-disk skill trees against scope-local installation baselines:
untracked trees that match the bundled skill byte-for-byte can be adopted
without rewriting disk on `cstacked install`, while modified or diverging
external edits are reported as `edited` or `unknown` and require explicit
confirmation or `--force` before `cstacked` replaces or removes them.

## Use a source checkout or local archive

From a source checkout, build the standalone CLI executable (`dist/cstacked.mjs`
is generated at build/pack time and gitignored) and invoke it directly under
Node or Bun:

```sh
bun install --frozen-lockfile --ignore-scripts
bun run build
node dist/cstacked.mjs list
node dist/cstacked.mjs install --yes
```

For a locally packed npm archive (`cstacked-0.0.3.tgz`), install it with scripts
disabled in an isolated consumer or invoke its `cstacked` binary directly:

```sh
npm install --no-save /absolute/path/to/cstacked-0.0.3.tgz --ignore-scripts
npx --no-install cstacked list
```

## Installed resources and behavior

The package ships all 34 skill directories with their local references and
per-skill notices, the standalone CLI executable (`dist/cstacked.mjs`), and
[reference-only host adapters](adapters/README.md). For `0.0.3`, files under
`adapters/` are **reference-only documentation**: `cstacked install` does not
automatically mutate host application configuration files or apply adapter
frontmatter overrides. See the
[merge-pr adapter guide](adapters/merge-pr-invocation.md) for manual
host-specific instructions.

Skills require no particular model, provider, hook, or tool API. Installation
enables neither optional continuing response preference and installs no hook.
`focused-response` and `edit-prose` activate only when requested, stop
independently, and depend on available current conversation context for
persistence. Exact-output requirements take priority without resetting them.
Engineering content, evidence, authority, and completeness come first.

Delivery defaults to merge-ready. Readiness requests route to `prepare-pr`.
Only an explicit invocation of `merge-pr` naming one PR selects that workflow;
see its [skill entrypoint](skills/engineering/merge-pr/SKILL.md) and adapter
guide for the current-user and verification requirements.

The npm archive excludes development scripts, tests, internal workflows,
evaluation records, and canonical shared-reference sources; every installed
skill already contains the local copies it needs.

## Documentation website

The Zola site in `documentation/` is configured for
<https://celestial-0.github.io/CStacked/>. The
[Pages workflow](.github/workflows/pages.yml) checks documentation parity,
runs the documentation tests, and builds the site on pull requests and pushes
to `main`. Pushes to `main` deploy the generated site to GitHub Pages. The
workflow can also be run manually from `main`.

Before the first deployment, open the repository's
[Pages settings](https://github.com/Celestial-0/CStacked/settings/pages) and set
**Build and deployment → Source** to **GitHub Actions**. The workflow uses the
`github-pages` environment and the built-in `GITHUB_TOKEN`; no personal access
token is needed.

For a local preview, install Zola **0.22.0** and use Bun **1.4.5**:

```sh
bun install --frozen-lockfile --ignore-scripts
bun run docs:check
zola --root documentation serve
```

Generated files in `documentation/public/` are gitignored. If collection data
changes, run `bun run docs:sync` and include the updated documentation data in
the same commit.

## npm releases

The [npm release workflow](.github/workflows/release.yml) publishes automatically
when a new stable version tag such as `v0.0.3` is pushed. The tag must match
`package.json` and point to a commit already on `main`. It runs the package
checks, verifies the exact archive under both supported Node versions and Bun,
then publishes that archive to npm with provenance and the `latest` dist-tag.

Configure the `npm` GitHub environment and npm trusted publisher for
`Celestial-0/CStacked`, workflow `release.yml`, environment `npm`, with permission
to run `npm publish`. Allow `v*` tags in the environment's deployment rules. The
package must already exist on npm, and the version being released must be unused.
Once the matching version is committed to `main`, create and push the tag:

```sh
git tag -a v0.0.3 -m "Release 0.0.3"
git push origin v0.0.3
```
