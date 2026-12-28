+++
title = "Split license & attribution."
description = "CStacked uses two licenses (MIT AND CC-BY-4.0). Check the license for each file you share or adapt."
weight = 6

[extra]
slug = "license"
palette_title = "License & attribution"
palette_sub = "CC BY 4.0 for written skills and MIT for the CLI and audit scripts"
palette_search = "license attribution cc by mit notice lean audit scripts"
source = "LICENSE.md"
footer_label = "Explore catalog"
footer_link_label = "Browse all 34 skills"
footer_link_path = "/skills/"
footer_link_icon = "arrow-12"
+++

## Written skills and docs (CC BY 4.0) {#cc-by}

The [Creative Commons Attribution 4.0 license](https://creativecommons.org/licenses/by/4.0/) covers written skills, Markdown references, README content and adapter documentation. This includes `SKILL.md` and the written [Lean audit guide](@/docs/lean-audit.md).

You can use, adapt and share this material commercially. Keep the skill's `NOTICE.md`. Credit CStacked and Yash Kumar Singh (Celestial-0), link to the license and identify your changes. Do not imply endorsement.

## CLI and tooling (MIT) {#mit}

The MIT License covers the `cstacked` executable (`dist/cstacked.mjs`), TypeScript source, scripts, tests and repository workflows. It also covers the TypeScript (`.ts`, `.d.ts`) and Lean (`.lean`) files in the `scripts/` directory of `formal-verification`. See the [skill notice](https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/formal-verification/NOTICE.md).

Include the copyright and permission notices in all copies or substantial portions of the software.

## Suggested attribution {#attribution}

{% <docs.terminal label="If you redistribute or modify skill text, adapt this attribution" sigil="" copy="Copy"> %}
Adapted from CStacked (https://github.com/Celestial-0/CStacked) by Yash Kumar Singh (Celestial-0), licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: describe your changes here.
{% </docs.terminal> %}

Merely running a skill to produce unrelated software output does not make that output an adaptation. Read the complete arrangement in [LICENSE.md on GitHub](https://github.com/Celestial-0/CStacked/blob/main/LICENSE.md).
