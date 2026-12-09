# Technical research checklist

## Bound the question

Record the exact question, decision affected, product/API and versions, runtime or
platform, date of the requested behavior, target project context, and exclusions.
Inspect available manifests, lockfiles, configuration, and source before asking
for facts that may already be present. When versions differ, answer per version.

For a supported range, record its minimum version and any upper limit.
Cite the release boundaries, including patch boundaries, that change the recommendation.
Use official version-specific primary sources for those boundaries.
If evidence covers only part of the range, limit the claim to the versions that evidence supports.
Label supplied hypothetical version evidence as a fixture. Keep its conclusions separate from factual product claims.

For each material unresolved precondition, name the relevant component, exact observation, and decision threshold.
Observe the component that the application actually uses.
For SQLite, run `SELECT sqlite_version()` through the application's database connection when safe access is available.
An unrelated shell version cannot establish the application-linked engine version.
Keep applicability conditional when the required observation is unavailable.
Give the reader the check and threshold needed to resolve it.
Preserve useful supported conclusions. Keep checks within authorized access and the research scope.

## Source order and citation

1. Official documentation for the exact product/API version.
2. Official release notes, migration guides, standards, or maintained source at a
   relevant tag/commit.
3. Official issue or support records only for behavior not resolved by published
   contracts. Label reports and maintainer answers by their actual status.
4. Secondary material only as a lead or clearly labeled context, not a replacement
   for available primary evidence.

Place the direct source link beside every decision-relevant claim. Point to the
exact version, section, release, commit, or relevant excerpt when available. State
what the source establishes and what it does not establish. Record retrieval date
for time-sensitive material. If a source is unavailable, record the attempted
location and the access limit instead of inventing a citation.

## Evidence ledger and result

```text
Question and affected decision:
Target context, version(s), platform, and date:
Supported range and cited decision-changing release boundaries, or narrower evidenced versions:
Search coverage: source families, query terms/areas, retrieval date:
SOURCE FACTS: claim — direct citation — supported scope
INFERENCE: conclusion — facts used — assumptions
UNCERTAINTY / CONFLICT: alternatives — sources/versions — effect
Material unresolved precondition: component — exact observation — decision threshold — affected conclusion
Recommendation: bounded action or no supported choice; rationale and limits
Coverage limits: unchecked sources, inaccessible material, stale/version gaps
Next skill + input artifact:
```

Search only enough to answer the bounded question. State the actual sources and
areas checked; do not say “all documentation”, “exhaustive”, or “current” without
evidence for that scope and date. A search ranking or snippet is not a source.
Preserve disagreements and version differences rather than flattening them.

When a source fact settles design, hand it to `codebase-design` or the owning
`frame-problem` artifact. When the evidence changes agreed behavior, update the
problem/spec workflow before implementation; research alone changes no code.
