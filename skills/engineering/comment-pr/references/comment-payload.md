# Safe payload handling

Use this branch when the outgoing comment contains a secret or private detail,
or when you cannot inspect an outgoing attachment. Keep the check limited to
the content that this authorized post would disclose.

1. Check the disclosure limits and exact-artifact requirements for this comment.
   Redact or omit sensitive text, quoted output, or attachments only within the
   existing authorized scope. Preserve protected exact wording. Keep the source
   evidence intact.
2. Mark redactions and omissions without repeating the protected value. Keep
   enough safe source and check evidence to support the claim. State any evidence
   limit that the omission creates. Do not describe redacted output as exact raw
   output.
3. Omit an attachment you cannot inspect when the existing scope permits it.
   If that attachment is required, withhold the post and report the inspection
   limit. Do not upload it to inspect it.
4. If an exact-artifact requirement conflicts with disclosure limits, use a safe
   delivery only when it fits the existing authorized scope. If none fits,
   withhold the conflicting post and return `BLOCKED`. Ask only for the decision
   needed to resolve that conflict. Describe the conflict without exposing the
   protected value. Do not silently rewrite the exact artifact or move it to an
   unapproved destination.

Return to the entrypoint's final payload check and preview after an in-scope
redaction or omission. The check grants no new posting authority.
