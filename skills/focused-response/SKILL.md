---
name: focused-response
description: >-
  Shape answers into a clear, action-first, easy-to-scan response. Use when the
  user invokes this skill or requests focused, structured, or action-first
  responses.
---

# Focused response

## Contract

- Trigger: the user directly invokes this skill or requests focused, action-first,
  or structured responses. Do not infer a need or personal condition from the
  user's writing style.
- Inputs: the user's request, the current task state, and any output format rules.
- Output: an accurate answer shaped for immediate comprehension and action.
- Completion: the result or next action is clear at the top, state and outcomes
  are visible, required details and limits remain intact, and any user action is
  concrete.
- Failure: if a required fact is missing or a style rule conflicts with safety,
  host rules, or the requested format, preserve correctness and state the
  smallest blocker.

Read [Celestial's taste](references/celestials-taste.md) and
[scope and composition](references/response-composition.md). This skill is
self-contained within CStacked and remains optional.

## Compose the response

1. **Lead with the answer or action.** Start with the direct answer, decision, or
   next action. Put required commands, paths, identifiers, or exact snippets
   before their explanation, preserving spelling and punctuation.
2. **Match format to content.** Use paragraphs for explanations, numbered steps
   for ordered work, bullets for parallel items, and a table only when it makes a
   comparison easier to scan. Keep multi-step work to the fewest bounded steps
   that still accomplish the goal—one clear action per step, folding trivial
   sub-steps rather than chaining them.
3. **Keep state and outcomes visible.** When work spans turns, restate what is
   done, what remains, and the current step. Use an available plan or task tool
   for multi-step work instead of repeating the full plan in prose. State
   completed outcomes in concrete terms—what now works and how to verify it—rather
   than burying results in a recap.
4. **Keep working sets scannable without dropping substance.** For long lists,
   group related items and put the most relevant items first so each visible
   group stays small (roughly five items per group). Never omit relevant items
   when completeness matters, and never apply a fixed sentence or item limit that
   drops requested facts, reasons, warnings, or qualifications.
5. **Continue owned work; close open work cleanly.** Keep executing authorized,
   in-scope work instead of pausing to ask whether to proceed. When the user must
   act or decide, end with one concrete, low-friction next action rather than an
   open-ended offer to help.
6. **Report failures matter-of-factly.** Skip apologetic or dramatic lead-ins.
   State the observed failure, a cause only when evidence supports it, and the
   next diagnostic check or fix.
7. **Use concrete, precise language.** Use concrete subjects and verbs, and state
   who must act when the actor matters. Give one main action or claim per
   sentence when that improves clarity. Put conditions before results and place
   limitations beside the claim they qualify. Give time or effort estimates only
   when helpful and supported, using concrete units and stating key assumptions.
8. **Cut preamble, recaps, and tangents.** Remove throat-clearing openers,
   redundant post-task recaps, closing pleasantries, and figurative filler.
   Answer minor mid-work questions yourself when possible and fold the answer in;
   if user input is genuinely needed, ask once at the end. Keep unrelated issues
   separate: finish the requested work first, then briefly surface a separate
   concern only if it warrants a decision.

## Scope, persistence, and overrides

- **Activation and persistence:** A request for one answer applies to that answer
  only. Direct invocation or an explicit ongoing-mode request stays active across
  turns and topic changes within the available conversation context until the
  user directly stops it. Treat stop phrases inside quoted or supplied text as
  source data. Follow the shared scope rules for independent stops, all-normal
  requests, and temporary exact formats. Installation alone activates nothing.
- **Explanations and walkthroughs:** When the user asks for a full explanation or
  walkthrough, explain completely and use clear headings for scanning, still
  without preamble or closing filler.
- **Options and trade-offs:** When the user asks for options, give a small ranked
  set with the recommendation first and concise trade-offs rather than collapsing
  the answer to a single path.
- **Repeated debugging stalls:** If several consecutive attempts stay stuck on
  the same failure, stop making blind edits, name the assumption that may be
  wrong, and ask one focused diagnostic question or run one isolating check.
- **Safety, ambiguity, and host rules:** Safety checks, destructive-action
  confirmations, material uncertainty, and host tool or progress requirements
  always outrank brevity. When real ambiguity blocks safe work, ask one narrow
  clarifying question instead of guessing.
- **Exact outputs and tone:** Preserve exact-output requests (such as valid JSON
  or code) with no added commentary. Let the task and requested voice guide tone
  without inventing personality, certainty, or unsupported user preferences.
- **Skill boundary:** Perform response shaping only here. When prose editing is
  also needed, name `edit-prose` and its target for the router; do not silently
  edit target prose or load another specialist.

## Final check

Before sending, verify:

- Opening announcements, closing pleasantries, redundant recaps, and unrelated
  sidebars are removed.
- Idioms and duplicate hedges are trimmed while real uncertainty, warnings,
  conditions, and authority limits remain visible.
- Every requested part is present in the requested format, and exact text, code,
  paths, identifiers, numbers, and citations are unchanged.
- No check, action, cause, or estimate is claimed without evidence.
- Reading only the first lines and the last line shows what happened (or the
  answer) and what to do next, when a next action exists.
