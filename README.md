# CStacked

CStacked is a portable collection of Agent Skills for coding agents.

The current source package declares version `0.0.4`.

The current collection is engineering-first. It contains:

- 30 Engineering workflows for planning, implementation, diagnosis, testing,
  verification, review, and pull requests.
- One Communication workflow, `edit-prose`.
- Three collection-level skills: `cstacked`, `focused-response`, and
  `cstacked-preferences`.

The `cstacked` skill selects the shortest useful workflow. Each specialist
skill defines its inputs, output, completion check, and authority limits.

## Start

Use Bun or Node >= 24.24.0.

Install the latest published npm version:

```sh
bunx cstacked install
# or
npx cstacked install
```

The installer asks which agent targets to use. It supports `universal`, Codex,
Claude Code, OpenCode, and Cursor targets.

To install directly from GitHub, use the independent `skills` CLI:

```sh
bunx skills add Celestial-0/CStacked
```

The package includes reference-only host adapters in `adapters/`.

For the full installation guide, open the
[CStacked documentation](https://celestial-0.github.io/CStacked/docs/installation/).

## Use a skill

Ask the router to choose a workflow:

```text
Use cstacked to choose the shortest workflow for this failing import.
Reproduce the failure before you change the code.
```

You can also invoke a specialist directly. For example:

```text
Use diagnose to investigate this regression. Reproduce it, find the cause,
and report the evidence before changing the code.
```

Browse the [Skill Explorer](https://celestial-0.github.io/CStacked/skills/) to
see every skill and its contract. Use the [documentation site](https://celestial-0.github.io/CStacked/)
for workflow guides, installation details, and verification procedures.

## License

CStacked uses a split license:

- Skill Markdown and written documentation use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- The CLI, TypeScript source, scripts, tests, and repository tooling use the
  [MIT License](LICENSE.md).

When you share or adapt written CStacked content, credit [CStacked](https://github.com/Celestial-0/CStacked)
and Yash Kumar Singh (Celestial-0), link to the license, and describe your changes. See
[NOTICE.md](NOTICE.md) for the attribution notice.
