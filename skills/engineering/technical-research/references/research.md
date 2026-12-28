# Technical research checklist

## Bound the question

Record the exact question and the decision it affects.
Identify the product or API, versions, runtime or platform, and date of the requested behavior.
Give the project context and exclusions.
Before you contact the user for information, examine the available manifests, lockfiles, configuration, and source.
If versions differ, answer for each version.

For a supported range, record its minimum version and any upper limit.
Cite the release boundaries, including patch boundaries, that change the recommendation.
Use official version-specific primary sources for those boundaries.
If evidence covers only part of the range, limit the claim to the versions that evidence supports.
Label supplied hypothetical version evidence as a fixture. Keep its conclusions separate from factual product claims.

For each material unresolved precondition, name the relevant component, exact observation, and decision threshold.
Observe the component that the application actually uses.
For SQLite, run `SELECT sqlite_version()` through the application's database connection when safe access is available.
The version of an unrelated shell cannot identify the engine that the application uses.

If the necessary observation is unavailable, identify the condition that limits the conclusion.
Give the reader the check and threshold that resolve the uncertainty.
Keep conclusions that the evidence supports. Stay within the authorized access and research scope.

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

Stop the search when you have sufficient evidence for the question.
Identify the sources and areas you examined.
Use “all documentation”, “exhaustive”, or “current” only with evidence for the stated scope and date.
A search ranking or snippet is not a source. Record disagreements and version differences.

If a fact settles a design question, pass the fact to `codebase-design` or the existing `frame-problem` brief.
If a finding conflicts with agreed behavior, identify the conflict in the handoff.
Before implementation, resolve the conflict with the owner. Within your authority, update the affected brief or spec.
If you cannot make a required update, keep the affected implementation BLOCKED.

## Carry evidence across an owner decision

In the handoff, include the version, scope, and direct citation for each fact.
Keep open product choices separate from the facts. If the user requests a chat
draft, keep the record in chat. Otherwise, record each open choice in the
existing plan or `frame-problem` brief.

A recommendation does not show that the owner accepted the choice.
For a factual correction alone, no product decision is necessary.

1. Examine existing decisions first.
2. If a material product choice remains open, get a decision from the accountable owner.
3. Until you have the decision, hold the spec, tickets, and implementation that depend on it.
4. Even if the next phase is BLOCKED, keep the verified findings available.
5. Before you continue, make sure that the version, scope, and source still apply.
6. If the context changed, refresh only the affected facts.
7. Use valid evidence without a new search.
8. Record the owner's decision, its source, and its scope separately from the cited fact.
9. If the user requested a spec, continue `write-spec` with the cited facts and the owner's decision.

Create tickets only if you have an accepted spec and permission to create tickets.

For example, an API limit can rule out a single large request.
The product owner can still select how the importer responds.
The importer can split the request or show an error.
