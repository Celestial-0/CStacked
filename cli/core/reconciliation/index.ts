export {
  inspectAncestorChain,
  resolveAncestorAnchor,
  inspectMetadataAncestors,
  inspectScopeAncestors,
} from "./security.ts";
export { classifyDestinationPlacement } from "./classify.ts";
export { assertPreflightStable, assertPlacementsStable } from "./stability.ts";
export { authorizeProtectedGroups } from "./authorization.ts";
export {
  inspectMaintenanceScope,
  type MaintenanceInspection,
} from "./scope-inspection.ts";
export type {
  PlacementClassification,
  PlacementStatusState,
  PreflightIssueCode,
  PreflightIssue,
  ScopeAncestorInspection,
  ClassifyDestinationInput,
  ClassifiedPlacement,
  ObservedMaintenancePlacement,
} from "./types.ts";
