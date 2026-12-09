# CStacked

CStacked is a portable collection of 34 skills in the Agent Skills format, guided
by Celestial's taste. Its source groups 30 workflows under Engineering and
`edit-prose` under Communication. The collection router (`cstacked`),
cross-cutting presentation skill (`focused-response`), and shared-preferences
entrypoint (`cstacked-preferences`) remain at the collection level. Stable skill
IDs and installed host paths do not include the source category.

## License and attribution

The written skills, references, README content, and adapter documentation are
licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) by
Celestial-0. You may use, adapt, and redistribute them, including commercially,
provided that you credit CStacked and Celestial-0, link to the license, and
indicate changes. Each skill includes a local `NOTICE.md` so the attribution
travels with standalone skill installations.

Suggested attribution:

> Adapted from [CStacked by Celestial-0](https://github.com/Celestial-0/CStacked),
> licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
> Changes: describe your changes here.

The source repository's TypeScript/Bun scripts, tests, workflows, and other
source-code tooling are licensed under the MIT License. See [LICENSE.md](LICENSE.md)
for the complete arrangement. The attribution requirement applies when sharing
the licensed skill material or an adaptation; merely running a skill to produce
unrelated output does not by itself make that output an adaptation.

## Install from npm

The npm distribution targets `cstacked@0.0.1`. The commands below
apply after an approved public release; preparing this checkout does not publish it.

From the project where you want to use the skills:

```sh
npm install --save-dev cstacked@0.0.1
npx --yes skills@1.10.1 add ./node_modules/cstacked --list
npx --yes skills@1.10.1 add ./node_modules/cstacked --skill '*' --agent codex --yes --copy
npx --yes skills@1.10.1 list --agent codex --json
```

**npm supplies a local package directory; it does not install skills into an
agent host.** The separate `skills add` command installs the collection for the
selected host. Replace `codex` with your target agent. The commands above use
project-local copy mode; installed skills need no build step or running CStacked
process.

To select a smaller set, replace `--skill '*'` with skill names, for example:

```sh
npx --yes skills@1.10.1 add ./node_modules/cstacked --skill cstacked setup-project-workflow --agent codex --yes --copy
```

The router checks specialist availability at handoff and reports missing skills.
Installing all 34 provides the complete current collection.

To refresh copied skills after updating the npm dependency, run the same `add`
command again. Keep the CLI version aligned with the tested release when
reproducing these installation checks.

## Use a source checkout or local archive

From your target project, pass the absolute path of a CStacked source checkout
to the same installer:

```sh
npx --yes skills@1.10.1 add /absolute/path/to/CStacked --skill '*' --agent codex --yes --copy
```

For a locally prepared npm archive, install that archive instead of the registry
package, then use the same package directory shown above:

```sh
npm install --save-dev /absolute/path/to/cstacked-0.0.1.tgz --ignore-scripts
npx --yes skills@1.10.1 add ./node_modules/cstacked --skill '*' --agent codex --yes --copy
```

## Installed resources and behavior

The package contains all 34 skill directories, their local references and
existing per-skill notices, and [optional host adapters](adapters/README.md).
The [merge-pr adapter guide](adapters/merge-pr-invocation.md) explains the supplied
host-specific fragments. Apply and verify those fragments for the named host;
the `skills` CLI does not universally install adapters.

Skills require no particular model, provider, hook, or tool API. Installation
enables neither optional continuing response preference and installs no hook.
`focused-response` and `edit-prose` activate only when requested, stop
independently, and depend on available current conversation context for
persistence. Exact-output requirements take priority without resetting them.
Engineering content, evidence, authority, and completeness come first.

Delivery defaults to merge-ready. Readiness requests route to `prepare-pr`.
Only an explicit invocation of `merge-pr` naming one PR selects that workflow;
see its [skill entrypoint](skills/engineering/merge-pr/SKILL.md) and adapter guide for the
current-user and verification requirements.

The npm archive is tested with `skills@1.10.1` using Codex project-local
copy mode on Windows: nested source discovery of all 34 skills, flat installed
skill IDs, copied file bytes, and local
reference resolution after removing both source directories. These checks do
not establish native invocation or workflow behavior, global installs, other
operating systems, or other CLI/host versions.

Source maintainers can find the original collection overview, materializer,
validators, and evaluation instructions in `DEVELOPMENT.md` in a source checkout.
The npm archive excludes development scripts, tests, internal documentation,
evaluation records, and canonical shared-reference sources; every installed
skill already contains the local copies it needs.
