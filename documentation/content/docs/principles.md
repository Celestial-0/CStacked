+++
title = "Principles & authority boundaries."
description = "Celestial’s taste is a shared baseline. Project conventions, live evidence, and task authority always govern execution."
weight = 5

[extra]
slug = "principles"
palette_title = "Principles & boundaries"
palette_sub = "Evidence before certainty, authority boundaries, optional preferences"
palette_search = "principles boundaries authority evidence adapters"
source = "README.md"
footer_label = "Legal & attribution"
footer_link_label = "License & attribution"
footer_link_path = "/docs/license/"
footer_link_icon = "arrow-12"
+++

## Portable Agent Skills format {#portable}

Skills require no particular model, provider, hook, or tool API. Every installed copy bundles its local references and `NOTICE.md` attribution.

## Evidence before certainty {#evidence}

Diagnosis separates observed signals and supported causes from unresolved hypotheses. Reviews report concrete file/behavior evidence separately for intent and repository standards. Unavailable checks stay explicit rather than assumed green.

## Actions stay inside task authority {#authority}

Discovery never authorizes repository setup edits. Reviewing code never authorizes product fixes. Drafting a PR or review comment never authorizes publishing it. Reassessing an older PR never silently merges it.

## Readiness vs merging {#readiness}

Automatic delivery ends at merge readiness via `prepare-pr`. Only a direct invocation of `merge-pr` naming one PR invokes merge execution after fresh guarded checks. See the reference-only [merge-pr invocation adapter guide](https://github.com/Celestial-0/CStacked/blob/main/adapters/merge-pr-invocation.md) for manual host setup notes.

## Optional communication modes {#preferences}

`focused-response` and `edit-prose` activate only when requested and stop independently. Exact-output format rules always take priority, and installation activates neither preference.
