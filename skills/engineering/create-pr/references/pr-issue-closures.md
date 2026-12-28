# Check issue closures when you rewrite a PR description

1. Read the full text of the original and proposed PR descriptions.
   For a local comparison, use the supplied text.
   For an existing PR, record the source of the original description.
   Include its version or the time you read it.
2. Examine the project, platform, and tracker rules for the base repository and target branch.
   Identify the effects of the default branch and any tracker integration on issue closures.
   Give the rule for issue closures on merge and its source.
3. If a description, rule, or target is uncertain, identify the affected closures as unknown.
   Identify the missing evidence. Keep all available references and directives from the original description.
   Give the user the local draft or comparison with its limits.
   If necessary evidence is missing, use `BLOCKED` for publication.
4. For each description, identify the issues that its directives close on merge into the target branch.
   Identify each issue by tracker and repository or project. Count each issue once per list.
   Record informational references separately. Keep valid links, references, and intended directives.
   Keep directives even if they have no effect on the target branch.
5. Compare each proposal separately with the original description.
   Before publication, show the original list and each proposed list.
   For each proposal, identify the lost and new closures.
   - A lost closure appears only on the original list.
   - A new closure appears only on the proposed list.
   - Even if the lists are identical, show any changes to inactive directives.
6. If you can edit the draft, correct unintended changes.
   After each correction, compare the descriptions again.
   If the intended closures are unclear, get the user's decision.
   Until the user approves a change to the intended closures, use `BLOCKED` for publication of that change.
7. Before authorized publication, compare the current description, base, head, and rules with the evidence from the comparison.
   If any input changed, stop this attempt. Keep concurrent edits intact.
   Do the affected checks again. Compare the final text with the original description.

Publish only with explicit approval. Approval to publish gives no permission to edit issues or merge the PR.
