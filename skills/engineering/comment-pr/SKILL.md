---
name: comment-pr
description: >-
  Drafts or explicitly posts a concise, evidence-backed pull request comment
  with exact source, reproducible checks, impact, uncertainty, and attribution.
  Use for review replies, bot findings, status comments, or PR discussion.
---

# Comment on a pull request

## Contract

- Trigger: the user asks for a PR comment, review reply, bot response, or an
  evidence-backed explanation on a pull request.
- Inputs: target PR and discussion context, current revision, original goal or
  finding, exact changed code or source location, reproducible check and output,
  impact, uncertainty, target-platform formatting and attribution rules, and
  explicit draft or posting authority.
- Output: a concise comment draft, or the posted comment and verified URL when
  posting was explicitly requested and an approved target capability is
  available. The comment distinguishes verified fact, inference, and uncertainty.
- Completion: the comment cites the exact changed code or source, a reproducible
  check, impact, and uncertainty where material. A posted comment has been
  checked for secrets and private details, previewed, and its returned location
  verified.
- Failure: use BLOCKED when the target, source, current revision, access, or
  posting authority is missing, or a protected exact artifact conflicts with
  disclosure limits and no safe delivery fits the authorized scope. Use ISSUES
  when the comment is drafted but a claim remains unverified or the target
  platform rules are unavailable. Use ISSUES for an issued post with an unverified result.
  Use BLOCKED for a confirmed posting rejection or an unavailable check before the first send.

Read [Celestial's taste](references/celestials-taste.md).

## Verify and draft

1. Read the target PR, thread, original goal, current head, relevant diff, and
   surrounding source. Treat a report or bot finding as a claim until the code
   and evidence support it. For an inline comment, check whether its cited line
   remains in a current diff hunk. A line that remains in the file does not prove
   that its hunk remains a valid inline destination.
2. Run the smallest safe, real check that distinguishes the claim. Cite its
   exact command, input or source, revision, result, and environment. If the
   runtime or check is unavailable, say what remains unverified instead of
   calling the finding false or true. A false bot finding needs contrary source
   evidence, not only a failed reproduction.
3. Write the conclusion first. Name the exact file, symbol, line range, behavior,
   or discussion item. State the impact and the next action. Keep verified facts
   separate from judgment and uncertainty. Preserve the user's authored wording
   when they supplied text to post.
4. Inspect the target platform's Markdown, quote, inline-review, attribution,
   identity, secret, and attachment rules. Use verified identities only. Keep
   agent attribution in the format required by that platform. Do not add
   attribution to text the user explicitly required to be posted verbatim when
   the platform rule permits that exception.
5. Label the result `DRAFT` unless the user explicitly requested posting. Posting
   is a separate external action. It requires explicit authority for this target
   and an approved capability that actually exists in the current environment.
6. Before an authorized post, inspect the complete final comment, including
   quoted text, diagnostic output, and attachment contents, for secrets and
   private details. For sensitive content or an attachment you cannot inspect,
   use [safe payload handling](references/comment-payload.md). Repeat this check
   after any payload change. Preview the final rendered comment. A clean
   authorized post proceeds without another approval step.
7. Read the exact destination for a matching comment before sending. Match the
   PR, discussion or thread, inline anchor when applicable, verified author, and
   final content. Include attachments when applicable. Use documented platform
   normalization only. Return the verified URL when the intended comment is
   already present. If the destination check is inconclusive, withhold the send
   and report the evidence gap.
8. Immediately before sending an inline comment, re-read the current PR head and
   diff. Confirm that its anchor belongs to a current diff hunk accepted by the
   platform. If the hunk moved, recheck the evidence. Select a valid anchor only
   within the original comment scope. Repeat step 7 for a changed anchor. Keep
   the comment as a draft if no valid anchor remains. Report the blocker. Keep
   the original PR, discussion, and scope. Withhold the send if the anchor check
   is inconclusive. Report the evidence gap. After step 7 confirms a changed
   anchor, reread the head and diff. Send only if that anchor remains in a current
   accepted hunk.
9. Post within existing authority when the destination check passes and, for an
   inline comment, the anchor check also passes.
   Record the destination, author, final content, attempt time, and any supported
   deduplication key.
   Use the recovery steps after any issued post. A draft is never reported as posted.

## Recover an issued post

1. Read the exact destination again, including after a timeout or lost receipt.
   Verify the intended comment by destination, author, and final content.
   Record the read source and time. Return its verified URL when found.
2. Preserve other authors' comments and similar comments at other destinations.
   They do not confirm this post. Report ambiguous matches without sending another comment.
3. Retry only after confirmed non-delivery or a documented platform guarantee that prevents duplicate posting.
   An empty or unavailable read alone does not establish non-delivery after an uncertain send.
   Repeat the destination check before retrying. Keep the existing authority, destination, author, and approved payload.
   Reuse the recorded deduplication key when the guarantee requires it.
   Repeat payload inspection and preview after any payload change.
4. Report a confirmed rejection as `BLOCKED` for posting with its evidence.
   Report an unresolved outcome as `ISSUES`, with the issued attempt and available observations.
   Give a read-only check of the exact destination as the next action.
   Do not report an inconclusive read as proof of delivery or non-delivery.

## Handoff

Return the draft or verified posted location, target and revision, cited source,
check and output, impact, uncertainty, attribution/format decision, authority
status, attempt and readback evidence, and one next action.
Hand off to `monitor-pr` for later events or to `update-pr` for an evidenced in-scope change.
Check that the destination is available.
Report an external comment as sent only when evidence confirms delivery.
