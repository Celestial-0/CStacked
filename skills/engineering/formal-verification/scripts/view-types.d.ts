export interface LeanAuditLemmaInfo {
  readonly name: string;
  readonly kind: string;
  readonly moduleName?: string;
  readonly mutualGroup?: string;
  readonly isTarget: boolean;
  readonly hasDoubt: boolean;
  readonly isDoubtAncestor: boolean;
}

export interface LeanAuditProofStepInfo {
  readonly id: string;
  readonly kind: string;
  readonly label: string;
  readonly status: "proof" | "sorry" | "error" | "open";
  readonly edgeLabel?: string;
}

/**
 * Use `--view <file.ts>` to change the charts. Use only erasable TypeScript.
 * The module runs outside the Lean trusted computing base.
 *
 * You can change the title, labels, groups, and captions for proof cases.
 * Hide only clean lemmas. If the view hides the target, a doubt node, or a
 * doubt ancestor, the audit returns BLOCKED (exit 2). Unknown keys and attempts
 * to change the trust classification also block the audit.
 */
export interface LeanAuditView {
  readonly title?: string;
  readonly lemmaLabel?: (lemma: LeanAuditLemmaInfo) => string | undefined;
  readonly lemmaGroup?: (lemma: LeanAuditLemmaInfo) => string | undefined;
  readonly hideLemma?: (lemma: LeanAuditLemmaInfo) => boolean;
  readonly proofBranchLabel?: (step: LeanAuditProofStepInfo) => string | undefined;
  readonly proofDetail?: (step: LeanAuditProofStepInfo) => string | undefined;
  readonly caseEdgeLabel?: (step: LeanAuditProofStepInfo) => string | undefined;
}
