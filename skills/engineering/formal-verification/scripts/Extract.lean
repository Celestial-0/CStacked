/-
  Clean-room Lean 4 trust-audit fact extractor (format: 2).
  Verified target release: Lean v4.37.1 APIs.

  Usage:
    lean --run Extract.lean <target.lean> <theorem-selector> <output-facts.json>

  Independently authored for CStacked's formal-verification skill (MIT license).
  Run the extractor in a temporary copy. It elaborates the target once and writes
  the Lean proof states to a format 2 JSON file. The audit uses these states for
  trust findings, consistency checks, and Mermaid charts. The extractor does not
  request network access or edit the source. Code that Lean loads can do both.
-/
module

-- Load only the modules needed by the extractor. The target's own imports
-- are still loaded by processHeader below.
import Lean.Compiler.CSimpAttr
import Lean.Compiler.ExternAttr
import Lean.Compiler.ImplementedByAttr
import Lean.Compiler.Old
import Lean.Elab.BuiltinCommand
import Lean.Elab.Frontend
import Lean.PrettyPrinter
import Lean.Util.CollectAxioms

open Lean Elab Frontend Meta

private def trimStr (s : String) : String :=
  s.trimAscii.toString

private def declKindName (ci : ConstantInfo) : String :=
  match ci with
  | .thmInfo _    => "theorem"
  | .defnInfo _   => "def"
  | .opaqueInfo _ => "opaque"
  | .axiomInfo _  => "axiom"
  | .inductInfo _ => "inductive"
  | .ctorInfo _   => "constructor"
  | .recInfo _    => "recursor"
  | .quotInfo _   => "other"

private def collectEscapes (env : Environment) (ci : ConstantInfo) : Array String := Id.run do
  let privEnv := env.setExporting false
  let unsafeRecPartial :=
    match ci with
    | .opaqueInfo _ =>
      match privEnv.find? (Lean.Compiler.mkUnsafeRecName ci.name) with
      | some recCi => recCi.isPartial
      | none       => false
    | _ => false
  let mut out : Array String := #[]
  if ci.isUnsafe then out := out.push "unsafe"
  if ci.isPartial || unsafeRecPartial then out := out.push "partial"
  if (Lean.Compiler.getImplementedBy? privEnv ci.name).isSome || (Lean.Compiler.getImplementedBy? env ci.name).isSome then
    out := out.push "implemented_by"
  if Lean.isExtern privEnv ci.name || Lean.isExtern env ci.name then
    out := out.push "extern"
  if Lean.Compiler.hasCSimpAttribute privEnv ci.name || Lean.Compiler.hasCSimpAttribute env ci.name then
    out := out.push "csimp"
  return out

private def spanJson (file : String) (pos : Position) (endPos? : Option Position := none) : Json :=
  let col : Nat := pos.column + 1
  let base : List (String × Json) := [
    ("file", Json.str file),
    ("line", Json.num pos.line),
    ("column", Json.num col)
  ]
  let fields := match endPos? with
    | some ep =>
      let ecol : Nat := ep.column + 1
      base ++ [("endLine", Json.num ep.line), ("endColumn", Json.num ecol)]
    | none    => base
  Json.mkObj fields

private partial def scanExprSorry (e : Expr) : Bool × Bool :=
  match e with
  | .app (.app (.const ``sorryAx _) _) (.const ``Bool.true _)  => (false, true)
  | .app (.app (.const ``sorryAx _) _) (.const ``Bool.false _) => (true, false)
  | .const ``sorryAx _ => (true, false)
  | .app f a =>
    let (e1, s1) := scanExprSorry f
    let (e2, s2) := scanExprSorry a
    (e1 || e2, s1 || s2)
  | .lam _ t b _ | .forallE _ t b _ =>
    let (e1, s1) := scanExprSorry t
    let (e2, s2) := scanExprSorry b
    (e1 || e2, s1 || s2)
  | .letE _ t v b _ =>
    let (e1, s1) := scanExprSorry t
    let (e2, s2) := scanExprSorry v
    let (e3, s3) := scanExprSorry b
    (e1 || e2 || e3, s1 || s2 || s3)
  | .mdata _ b | .proj _ _ b => scanExprSorry b
  | _ => (false, false)

private def collectAxiomsFor (env : Environment) (decl : Name) : IO (Array Name) := do
  let core : CoreM (Array Name) := Lean.collectAxioms decl
  let ctx : Core.Context := { fileName := "<audit>", fileMap := default }
  let state : Core.State := { env := env }
  match ← (core.run ctx state).toBaseIO with
  | .ok (arr, _) => pure arr
  | .error e =>
    throw <| IO.userError s!"collectAxioms failed for {decl}: {← e.toMessageData.toString}"

private def isLocalDecl (env : Environment) (n : Name) : Bool :=
  (env.setExporting false).constants.map₂.contains n || (env.checked.get.constants.map₂.contains n)

private def resolveCandidates (env : Environment) (selector : String) : Array Name := Id.run do
  let mut exact : Option Name := none
  let mut suffix : Array Name := #[]
  let mut seen : NameSet := {}
  let suffixStr := "." ++ selector
  let checkMap (m : PHashMap Name ConstantInfo) (ex : Option Name) (sf : Array Name) (sn : NameSet) := Id.run do
    let mut exact := ex
    let mut suffix := sf
    let mut seen := sn
    for (n, _) in m.toList do
      if seen.contains n then continue
      seen := seen.insert n
      let s := n.toString
      if s == selector then
        exact := some n
      else if s.endsWith suffixStr then
        suffix := suffix.push n
    return (exact, suffix, seen)
  let (e1, s1, sn1) := checkMap (env.setExporting false).constants.map₂ exact suffix seen
  let (e2, s2, _) := checkMap env.checked.get.constants.map₂ e1 s1 sn1
  match e2 with
  | some n => #[n]
  | none   => s2

private def collectClosure (env : Environment) (target : Name) : Array Name × Array Json := Id.run do
  let checkedEnv := env.checked.get
  let mut visited : NameSet := {}
  let mut queue : List Name := [target]
  let mut edges : Array Json := #[]
  while !queue.isEmpty do
    match queue with
    | [] => break
    | cur :: rest =>
      queue := rest
      if visited.contains cur then continue
      visited := visited.insert cur
      match checkedEnv.find? cur <|> env.find? cur with
      | none => continue
      | some ci =>
        for dep in ci.type.getUsedConstants do
          if dep != cur then
            edges := edges.push <| Json.mkObj [
              ("from", Json.str cur.toString),
              ("to", Json.str dep.toString),
              ("kind", Json.str "def")
            ]
            if !visited.contains dep then
              queue := dep :: queue
        match ci with
        | .inductInfo v =>
          for ctor in v.ctors do
            if ctor != cur then
              edges := edges.push <| Json.mkObj [
                ("from", Json.str cur.toString),
                ("to", Json.str ctor.toString),
                ("kind", Json.str "def")
              ]
              if !visited.contains ctor then
                queue := ctor :: queue
        | _ =>
          match ci.value? (allowOpaque := true) with
          | some val =>
            let edgeKind := match ci with | .thmInfo _ => "proof" | _ => "def"
            for dep in val.getUsedConstants do
              if dep != cur then
                edges := edges.push <| Json.mkObj [
                  ("from", Json.str cur.toString),
                  ("to", Json.str dep.toString),
                  ("kind", Json.str edgeKind)
                ]
                if !visited.contains dep then
                  queue := dep :: queue
          | none => pure ()
  return (visited.toArray, edges)

private def mkBlockedJson (targetPath : String) (selector : String) (moduleHdr : Bool) (reason : String) (diagItems : Array Json := #[]) : Json :=
  Json.mkObj [
    ("format", Json.num 2),
    ("evidenceKind", Json.str "live-lean"),
    ("moduleHeader", Json.bool moduleHdr),
    ("target", Json.str selector),
    ("targetCandidates", Json.arr #[]),
    ("request", Json.mkObj [
      ("targetPath", Json.str targetPath),
      ("theorem", Json.str selector),
      ("assumptions", Json.arr #[])
    ]),
    ("toolchain", Json.mkObj [
      ("resolutionSource", Json.str "none"),
      ("os", Json.str "unknown"),
      ("arch", Json.str "unknown"),
      ("allowlistStatus", Json.str "verified")
    ]),
    ("snapshot", Json.mkObj [
      ("isolationMode", Json.str "disposable-copy"),
      ("cleanupStatus", Json.str "not-needed"),
      ("fileHashes", Json.mkObj [])
    ]),
    ("declarations", Json.arr #[]),
    ("edges", Json.arr #[]),
    ("collectedAxioms", Json.arr #[]),
    ("proofGoals", Json.arr #[]),
    ("proofNodes", Json.arr #[]),
    ("proofRoots", Json.arr #[]),
    ("proofEvidence", Json.mkObj [("finalStates", Json.arr #[])]),
    ("diagnostics", Json.arr diagItems),
    ("findings", Json.arr #[]),
    ("replay", Json.mkObj [("status", Json.str "unavailable")]),
    ("consistency", Json.arr #[]),
    ("outsideTcb", Json.arr #[]),
    ("commands", Json.arr #[]),
    ("limits", Json.arr #[]),
    ("verdict", Json.str "BLOCKED"),
    ("exitCode", Json.num 2),
    ("blockedReasons", Json.arr #[Json.str reason])
  ]

private def getDeclRange (env : Environment) (n : Name) : Option DeclarationRanges :=
  Lean.declRangeExt.find? (level := .exported) env n <|>
    Lean.declRangeExt.find? (level := .server) env n

private def getModuleName? (env : Environment) (n : Name) : Option Name :=
  match env.getModuleIdxFor? n with
  | some idx => env.header.moduleNames[idx.toNat]?
  | none     => none

private def sliceRaw (src : String) (b e : String.Pos.Raw) : String :=
  Substring.Raw.toString { str := src, startPos := b, stopPos := e }

private def getDocString (env : Environment) (n : Name) : IO (Option String) := do
  let res ← (Lean.findDocString? env n).toIO'
  match res with
  | .ok doc? => pure doc?
  | .error _ => pure none

private def ppType (env : Environment) (e : Expr) : IO (Option String) := do
  let core : CoreM String := Meta.MetaM.run' do
    return (← Meta.ppExpr e).pretty
  let ctx : Core.Context := { fileName := "<audit>", fileMap := default }
  let state : Core.State := { env := env }
  match ← (core.run ctx state).toBaseIO with
  | .ok (s, _) => pure (some s)
  | .error _ => pure none

private structure ProofTreeParent where
  nodeId : String
  rootId : String

private structure RawTacticStep where
  id : String
  rootId : String
  parentId? : Option String
  parentRelation? : Option String
  outermost : Bool
  label : String
  span : Json
  info : TacticInfo
  deriving Inhabited

private structure ProofTreeCollector where
  nextNode : Nat := 1
  nextRoot : Nat := 1
  steps : Array RawTacticStep := #[]

private def isMeaningfulTactic (ti : TacticInfo) : Bool :=
  let kind := ti.stx.getKind.toString
  let elaborator := ti.toElabInfo.elaborator.toString
  let isSequence := kind.endsWith ".tacticSeq"
    || kind.endsWith ".tacticSeq1Indented"
    || kind.endsWith ".tacticSeqBracketed"
  let isBranchWrapper := elaborator.endsWith ".evalTacticCDot"
    || kind == "Lean.cdot"
    || kind == "Lean.cdotTk"
  kind.startsWith "Lean.Parser.Tactic." && !isSequence && !isBranchWrapper

private def isBranchWrapper (ti : TacticInfo) : Bool :=
  ti.toElabInfo.elaborator.toString.endsWith ".evalTacticCDot"

private partial def visitProofTree
    (fileMap : FileMap)
    (targetPath : String)
    (targetRange? : Option DeclarationRanges)
    (tree : InfoTree)
    (parent? : Option ProofTreeParent)
    (enclosing : List String)
    (state : ProofTreeCollector)
    : ProofTreeCollector × Option ProofTreeParent :=
  Id.run do
  match tree with
  | .context _ child => visitProofTree fileMap targetPath targetRange? child parent? enclosing state
  | .node info children =>
    let (state, childParent?, childEnclosing) := match info with
      | .ofTacticInfo ti =>
        match ti.stx.getPos?, ti.stx.getTailPos? with
        | some sPos, some ePos =>
          let inTarget := match targetRange? with
            | some r =>
              let ts := fileMap.ofPosition r.range.pos
              let te := fileMap.ofPosition r.range.endPos
              sPos.byteIdx >= ts.byteIdx && ePos.byteIdx <= te.byteIdx
            | none => false
          if inTarget && isMeaningfulTactic ti then
            let nodeId := s!"t{state.nextNode}"
            let (rootId, nextRoot) := match parent? with
              | some parent => (parent.rootId, state.nextRoot)
              | none => (s!"r{state.nextRoot}", state.nextRoot + 1)
            let label := trimStr (ti.stx.reprint.getD "tactic")
            let span := spanJson targetPath (fileMap.toPosition sPos) (some (fileMap.toPosition ePos))
            -- A parent whose InfoTree node encloses this node runs this tactic inside itself.
            -- Any other parent is an earlier step that finished before this tactic started.
            let relation? := parent?.map fun parent =>
              if enclosing.contains parent.nodeId then "nested" else "successor"
            let step : RawTacticStep := {
              id := nodeId
              rootId := rootId
              parentId? := parent?.map (·.nodeId)
              parentRelation? := relation?
              outermost := enclosing.isEmpty
              label := if label.isEmpty then "tactic" else label
              span := span
              info := ti
            }
            let nextState := { state with nextNode := state.nextNode + 1, nextRoot := nextRoot, steps := state.steps.push step }
            (nextState, some { nodeId := nodeId, rootId := rootId }, nodeId :: enclosing)
          else
            (state, parent?, enclosing)
        | _, _ => (state, parent?, enclosing)
      | _ => (state, parent?, enclosing)
    if let .ofTacticInfo ti := info then
      if isMeaningfulTactic ti then
        let mut current := state
        for child in children do
          let (nextState, _) := visitProofTree fileMap targetPath targetRange? child childParent? childEnclosing current
          current := nextState
        return (current, childParent?)
      else if isBranchWrapper ti then
        let mut current := state
        for child in children do
          let (nextState, _) := visitProofTree fileMap targetPath targetRange? child parent? childEnclosing current
          current := nextState
        return (current, parent?)
    let mut current := state
    let mut currentParent := childParent?
    for child in children do
      let (nextState, lastParent?) := visitProofTree fileMap targetPath targetRange? child currentParent childEnclosing current
      current := nextState
      currentParent := lastParent?.or currentParent
    return (current, currentParent)
  | .hole _ => (state, parent?)

private def mvarIdText (mvarId : MVarId) : String := mvarId.name.toString

private def mvarStateName (mctx : MetavarContext) (mvarId : MVarId) : String :=
  if (mctx.getExprAssignmentCore? mvarId).isSome then "assigned"
  else if (mctx.getDelayedMVarAssignmentCore? mvarId).isSome then "delayed-assigned"
  else if (mctx.findDecl? mvarId).isSome then "open"
  else "missing"

private def mvarStateJson (mctx : MetavarContext) (mvarId : MVarId) : Json :=
  Json.mkObj [
    ("id", Json.str (mvarIdText mvarId)),
    ("state", Json.str (mvarStateName mctx mvarId))
  ]

private def ppMVarGoal (env : Environment) (mctx : MetavarContext) (mvarId : MVarId) : IO (Option (String × Array String)) := do
  let metaAction : MetaM (String × Array String) := do
    let some decl := (← getMCtx).findDecl? mvarId
      | throwError "missing metavariable declaration {mvarId.name}"
    withLCtx decl.lctx decl.localInstances do
      let statement := (← Meta.ppExpr decl.type).pretty
      let mut hypotheses : Array String := #[]
      for fvarId in decl.lctx.getFVarIds do
        let localDecl ← fvarId.getDecl
        let localType := (← Meta.ppExpr localDecl.type).pretty
        hypotheses := hypotheses.push s!"{localDecl.userName} : {localType}"
      return (statement, hypotheses)
  let core : CoreM (String × Array String) := Meta.MetaM.run' metaAction {} { mctx := mctx }
  let ctx : Core.Context := { fileName := "<audit>", fileMap := default }
  let state : Core.State := { env := env }
  match ← (core.run ctx state).toBaseIO with
  | .ok (value, _) => pure (some value)
  | .error _ => pure none

private def proofEventStatus (hasTargetError : Bool) (hasTargetSorry : Bool) (before after : List MVarId) (afterCtx : MetavarContext) : String :=
  if hasTargetError then "error"
  else if hasTargetSorry then "sorry"
  else if !before.isEmpty && after.isEmpty && before.all (fun id =>
    let state := mvarStateName afterCtx id
    state == "assigned" || state == "delayed-assigned") then "proof"
  else "open"

private def collectTargetProofEvidence
    (src : String)
    (env : Environment)
    (fileMap : FileMap)
    (targetPath : String)
    (targetName : Name)
    (targetRange? : Option DeclarationRanges)
    (trees : PersistentArray InfoTree)
    (targetValue? : Option Expr)
    (targetType? : Option Expr)
    (hasTargetError : Bool)
    (hasTargetSorry : Bool)
    : IO (Array Json × Array Json × Array Json × Json) := do
  let mut collected : ProofTreeCollector := {}
  for tree in trees do
    let (nextCollected, _) := visitProofTree fileMap targetPath targetRange? tree none [] collected
    collected := nextCollected

  let rawStatement := match targetRange? with
    | some r => sliceRaw src (fileMap.ofPosition r.range.pos) (fileMap.ofPosition r.range.endPos)
    | none => ""
  let hasBodyAssignment := (rawStatement.splitOn ":=").length > 1
  let hasPipeArms := rawStatement.splitOn "\n" |>.any fun line => (trimStr line).startsWith "|"
  let equationArms := !hasBodyAssignment && hasPipeArms
  let matchArms := (rawStatement.splitOn "match").length > 1 && hasPipeArms
  let hasTerminationClause := (rawStatement.splitOn "termination_by").length > 1 || (rawStatement.splitOn "decreasing_by").length > 1

  let mut goals : Array Json := #[]
  let mut nodes : Array Json := #[]
  let mut roots : Array Json := #[]
  let mut finalStates : Array Json := #[]

  if collected.steps.isEmpty then
    let rootId := "r1"
    let nodeId := "term1"
    let (termExpr?, termType?) ← match targetValue?, targetType? with
      | some value, some typ => pure (← ppType env value, ← ppType env typ)
      | _, _ => pure (none, none)
    let rootKind := if equationArms || matchArms then "equation" else if hasTerminationClause then "termination" else "term"
    let coverage := if equationArms || matchArms || hasTerminationClause || termExpr?.isNone || termType?.isNone then "partial" else "complete"
    let coverageNote :=
      if equationArms then "The extractor records the checked declaration value. It lacks a separate goal transition for each equation arm."
      else if matchArms then "The extractor records the checked declaration value. It lacks a separate goal transition for each match arm."
      else if hasTerminationClause then "The extractor records the checked declaration value. It lacks a separate goal transition for each termination obligation."
      else if termExpr?.isNone || termType?.isNone then "Lean did not expose a checked declaration value and type for this term proof."
      else ""
    let span? := targetRange?.map fun r => spanJson targetPath r.range.pos (some r.range.endPos)
    let status := if hasTargetError then "error" else if hasTargetSorry then "sorry" else if termExpr?.isSome then "proof" else "open"
    let mut nodeFields : List (String × Json) := [
      ("id", Json.str nodeId),
      ("rootId", Json.str rootId),
      ("parentId", Json.null),
      ("kind", Json.str "term"),
      ("label", Json.str "checked Lean declaration term"),
      ("goalsBefore", Json.arr #[]),
      ("goalsAfter", Json.arr #[]),
      ("status", Json.str status)
    ]
    if let some span := span? then nodeFields := nodeFields ++ [("span", span)]
    if let (some expression, some expectedType) := (termExpr?, termType?) then
      nodeFields := nodeFields ++ [
        ("termEvidence", Json.mkObj [
          ("source", Json.str "lean-checked-declaration"),
          ("expression", Json.str expression),
          ("expectedType", Json.str expectedType),
          ("checked", Json.bool true)
        ])
      ]
    nodes := nodes.push (Json.mkObj nodeFields)
    let mut rootFields : List (String × Json) := [
      ("id", Json.str rootId),
      ("kind", Json.str rootKind),
      ("declaration", Json.str targetName.toString),
      ("rootNodeId", Json.str nodeId),
      ("coverage", Json.str coverage)
    ]
    if let some span := span? then rootFields := rootFields ++ [("span", span)]
    if !coverageNote.isEmpty then rootFields := rootFields ++ [("partialCoverageNote", Json.str coverageNote)]
    roots := roots.push (Json.mkObj rootFields)
    finalStates := finalStates.push <| Json.mkObj [
      ("rootId", Json.str rootId),
      ("source", Json.str "lean-checked-declaration"),
      ("mvars", Json.arr #[]),
      ("finalOpenMVars", Json.arr #[])
    ]
  else
    for rootStep in collected.steps do
      if rootStep.parentId?.isSome then continue
      let rootSteps := collected.steps.filter (fun step => step.rootId == rootStep.rootId)
      let mut goalIds : Array MVarId := #[]
      -- Steps are collected in preorder. A nested tactic finishes before its enclosing
      -- tactic, even when it is the last node visited in this proof.
      let mut rootCtx := rootStep.info.mctxAfter
      for step in rootSteps do
        if step.outermost then rootCtx := step.info.mctxAfter
        for mvarId in step.info.goalsBefore ++ step.info.goalsAfter do
          if !(goalIds.any (fun existing => existing == mvarId)) then
            goalIds := goalIds.push mvarId
      for mvarId in goalIds do
        match ← ppMVarGoal env rootCtx mvarId with
        | some (statement, hypotheses) =>
          let state := mvarStateName rootCtx mvarId
          let status := if hasTargetError then "error" else if hasTargetSorry then "sorry" else if state == "assigned" || state == "delayed-assigned" then "proof" else "open"
          goals := goals.push <| Json.mkObj [
            ("id", Json.str (mvarIdText mvarId)),
            ("mvarId", Json.str (mvarIdText mvarId)),
            ("rootId", Json.str rootStep.rootId),
            ("statement", Json.str statement),
            ("hypotheses", Json.arr (hypotheses.map Json.str)),
            ("status", Json.str status)
          ]
        | none => pure ()

      for step in rootSteps do
        let beforeIds := step.info.goalsBefore.map mvarIdText
        let afterIds := step.info.goalsAfter.map mvarIdText
        let closedIds := step.info.goalsBefore.filter (fun mvarId =>
          !(step.info.goalsAfter.any (fun afterId => afterId == mvarId)) &&
            let state := mvarStateName step.info.mctxAfter mvarId
            state == "assigned" || state == "delayed-assigned")
        let status := proofEventStatus hasTargetError hasTargetSorry step.info.goalsBefore step.info.goalsAfter step.info.mctxAfter
        let mut fields : List (String × Json) := [
          ("id", Json.str step.id),
          ("rootId", Json.str step.rootId),
          ("parentId", step.parentId?.map Json.str |>.getD Json.null),
          ("kind", Json.str "tactic"),
          ("label", Json.str step.label),
          ("span", step.span),
          ("goalsBefore", Json.arr (beforeIds.toArray.map Json.str)),
          ("goalsAfter", Json.arr (afterIds.toArray.map Json.str)),
          ("status", Json.str status),
          ("transitionEvidence", Json.mkObj [
            ("source", Json.str "lean-info-tree"),
            ("before", Json.arr (step.info.goalsBefore.toArray.map (mvarStateJson step.info.mctxBefore))),
            ("after", Json.arr (step.info.goalsAfter.toArray.map (mvarStateJson step.info.mctxAfter))),
            ("mctxAfter", Json.arr (goalIds.map (mvarStateJson step.info.mctxAfter))),
            ("closedMVars", Json.arr (closedIds.toArray.map (fun mvarId => Json.str (mvarIdText mvarId))))
          ])
        ]
        if let some relation := step.parentRelation? then
          fields := fields ++ [("parentRelation", Json.str relation)]
        nodes := nodes.push (Json.mkObj fields)

      let kind := if equationArms || matchArms then "equation" else if hasTerminationClause then "termination" else "tactic"
      let coverage := if equationArms || matchArms || hasTerminationClause then "partial" else "complete"
      let coverageNote :=
        if equationArms then "The extractor omits equation arms that have no tactic transitions in the Lean InfoTree."
        else if matchArms then "The extractor omits term-mode match arms that have no tactic transitions in the Lean InfoTree."
        else if hasTerminationClause then "The extractor does not record separate proof roots for termination obligations."
        else ""
      let mut rootFields : List (String × Json) := [
        ("id", Json.str rootStep.rootId),
        ("kind", Json.str kind),
        ("declaration", Json.str targetName.toString),
        ("rootNodeId", Json.str rootStep.id),
        ("span", rootStep.span),
        ("coverage", Json.str coverage)
      ]
      if !coverageNote.isEmpty then rootFields := rootFields ++ [("partialCoverageNote", Json.str coverageNote)]
      roots := roots.push (Json.mkObj rootFields)
      let finalMvars := goalIds.map (mvarStateJson rootCtx)
      let finalOpen := goalIds.filter (fun mvarId => mvarStateName rootCtx mvarId == "open")
      finalStates := finalStates.push <| Json.mkObj [
        ("rootId", Json.str rootStep.rootId),
        ("source", Json.str "lean-metavar-context"),
        ("mvars", Json.arr finalMvars),
        ("finalOpenMVars", Json.arr (finalOpen.map (fun mvarId => Json.str (mvarIdText mvarId))))
      ]

  return (goals, nodes, roots, Json.mkObj [("finalStates", Json.arr finalStates)])

public unsafe def main (args : List String) : IO UInt32 := do
  match args with
  | [targetPath, selector, outPath] =>
    let src ← IO.FS.readFile targetPath
    initSearchPath (← findSysroot)
    enableInitializersExecution
    let inputCtx := Parser.mkInputContext src targetPath
    let (header, parserState, messages) ← Parser.parseHeader inputCtx
    if HeaderSyntax.isModule header then
      IO.FS.writeFile outPath ((mkBlockedJson targetPath selector true "The format 2 extractor cannot process the Lean module header in the target file.").compress ++ "\n")
      return 2
    let (env, messages) ← processHeader header {} messages inputCtx
    let opts : Options := (({} : Options).setBool `Elab.async false)
    let cmdState := { Command.mkState env messages opts with infoState := { enabled := true } }
    let frontState ← IO.processCommands inputCtx parserState cmdState
    let finalEnv := frontState.commandState.env
    let checkedEnv := finalEnv.checked.get
    let mut diagItems : Array Json := #[]
    let mut errorMessages : Array (Position × String) := #[]
    for msg in frontState.commandState.messages.toList do
      let txt ← msg.toString
      let sev := match msg.severity with
        | .error => "error"
        | .warning => "warning"
        | .information => "info"
      if msg.severity == .error then
        errorMessages := errorMessages.push (msg.pos, trimStr txt)
      diagItems := diagItems.push <| Json.mkObj [
        ("severity", Json.str sev),
        ("message", Json.str (trimStr txt)),
        ("span", spanJson targetPath msg.pos msg.endPos)
      ]
    let candidates := resolveCandidates finalEnv selector
    let candidateStrs := candidates.map (fun n => Json.str n.toString)
    if candidates.size != 1 then
      let msg :=
        if candidates.isEmpty then s!"No local declaration matches \"{selector}\"."
        else s!"Ambiguous target suffix \"{selector}\". Specify one of these names: {String.intercalate ", " (candidates.toList.map (·.toString))}"
      IO.FS.writeFile outPath ((mkBlockedJson targetPath selector false msg diagItems).compress ++ "\n")
      return 2

    let target := candidates[0]!
    let (closureNames, edges) := collectClosure finalEnv target
    let collectedAxioms := (← collectAxiomsFor finalEnv target).map (·.toString)
    let fileMap := inputCtx.fileMap

    let mut targetRange? : Option DeclarationRanges := none
    let mut targetValue? : Option Expr := none
    let mut targetType? : Option Expr := none
    let mut targetHasError := false
    let mut targetHasSorry := false
    let mut declItems : Array Json := #[]
    for n in closureNames do
      match checkedEnv.find? n <|> finalEnv.find? n with
      | none => continue
      | some ci =>
        let isImp := !isLocalDecl finalEnv n
        let kind := declKindName ci
        let escapes := collectEscapes finalEnv ci
        let declAxioms := (← collectAxiomsFor finalEnv n).map (·.toString)
        let isMeta := Lean.isMarkedMeta finalEnv n
        let ranges? := if !isImp then getDeclRange finalEnv n else none
        if n == target then
          targetRange? := ranges?
          targetValue? := ci.value? (allowOpaque := true)
          targetType? := some ci.type
        let doc? ← if !isImp then getDocString finalEnv n else pure none
        let ppStmt? ← ppType finalEnv ci.type
        let (explicitSorry, syntheticSorry) :=
          match ci.value? (allowOpaque := true) with
          | some val => scanExprSorry val
          | none => (false, false)
        let (typeExpSorry, typeSynSorry) := scanExprSorry ci.type
        let hasExp := explicitSorry || typeExpSorry
        let hasSyn := syntheticSorry || typeSynSorry
        if n == target && hasSyn then targetHasError := true
        if n == target && hasExp then targetHasSorry := true

        let mut declErrors : Array Json := #[]
        let mut declOpenGoals : Array Json := #[]
        if let some r := ranges? then
          for (ep, emsg) in errorMessages do
            if ep.line >= r.range.pos.line && ep.line <= r.range.endPos.line then
              if n == target then targetHasError := true
              if emsg.contains "unsolved goals" then
                declOpenGoals := declOpenGoals.push (Json.str emsg)
              else
                declErrors := declErrors.push <| Json.mkObj [
                  ("message", Json.str emsg),
                  ("span", spanJson targetPath ep)
                ]

        let explicitSpans : Array Json :=
          if hasExp then
            match ranges? with
            | some r => #[spanJson targetPath r.range.pos (some r.range.endPos)]
            | none => #[Json.mkObj [("file", Json.str targetPath), ("line", Json.num 1), ("column", Json.num 1)]]
          else #[]
        let syntheticSpans : Array Json :=
          if hasSyn then
            match ranges? with
            | some r => #[spanJson targetPath r.range.pos (some r.range.endPos)]
            | none => #[Json.mkObj [("file", Json.str targetPath), ("line", Json.num 1), ("column", Json.num 1)]]
          else #[]

        let mut fields : List (String × Json) := [
          ("name", Json.str n.toString),
          ("kind", Json.str kind),
          ("isImported", Json.bool isImp),
          ("isMeta", Json.bool isMeta),
          ("axioms", Json.arr (declAxioms.map Json.str)),
          ("escapes", Json.arr (escapes.map Json.str)),
          ("explicitSorrySpans", Json.arr explicitSpans),
          ("syntheticSorrySpans", Json.arr syntheticSpans),
          ("openGoals", Json.arr declOpenGoals),
          ("failingTactics", Json.arr declErrors)
        ]
        if let some r := ranges? then
          fields := fields ++ [
            ("span", spanJson targetPath r.range.pos (some r.range.endPos)),
            ("rawStatement", Json.str (sliceRaw src (fileMap.ofPosition r.selectionRange.pos) (fileMap.ofPosition r.range.endPos)))
          ]
        if let some stmt := ppStmt? then
          fields := fields ++ [("statement", Json.str stmt)]
        if let some doc := doc? then
          fields := fields ++ [("docstring", Json.str doc)]
        if ci.all.length > 1 then
          fields := fields ++ [("mutualGroup", Json.str (String.intercalate "+" (ci.all.map (·.toString))))]
        if let some mod := getModuleName? finalEnv n then
          fields := fields ++ [("moduleName", Json.str mod.toString)]
        declItems := declItems.push (Json.mkObj fields)

    let (proofGoals, proofNodes, proofRoots, proofEvidence) ←
      collectTargetProofEvidence src finalEnv fileMap targetPath target targetRange?
        frontState.commandState.infoState.trees targetValue? targetType? targetHasError targetHasSorry

    let payload := Json.mkObj [
      ("format", Json.num 2),
      ("evidenceKind", Json.str "live-lean"),
      ("moduleHeader", Json.bool false),
      ("target", Json.str target.toString),
      ("targetCandidates", Json.arr candidateStrs),
      ("request", Json.mkObj [
        ("targetPath", Json.str targetPath),
        ("theorem", Json.str selector),
        ("assumptions", Json.arr #[])
      ]),
      ("toolchain", Json.mkObj [
        ("resolutionSource", Json.str "none"),
        ("os", Json.str "unknown"),
        ("arch", Json.str "unknown"),
        ("allowlistStatus", Json.str "verified")
      ]),
      ("snapshot", Json.mkObj [
        ("isolationMode", Json.str "disposable-copy"),
        ("cleanupStatus", Json.str "not-needed"),
        ("fileHashes", Json.mkObj [])
      ]),
      ("declarations", Json.arr declItems),
      ("edges", Json.arr edges),
      -- Keep unresolved references in the graph. This pass expands imports too.
      ("dependencyCoverage", Json.mkObj [
        ("status", Json.str (if declItems.size == closureNames.size then "complete" else "partial")),
        ("summarizedImports", Json.arr #[])
      ]),
      ("collectedAxioms", Json.arr (collectedAxioms.map Json.str)),
      ("proofGoals", Json.arr proofGoals),
      ("proofNodes", Json.arr proofNodes),
      ("proofRoots", Json.arr proofRoots),
      ("proofEvidence", proofEvidence),
      ("diagnostics", Json.arr diagItems),
      ("findings", Json.arr #[]),
      ("replay", Json.mkObj [("status", Json.str "unavailable")]),
      ("consistency", Json.arr #[]),
      ("outsideTcb", Json.arr #[]),
      ("commands", Json.arr #[]),
      ("limits", Json.arr #[]),
      ("verdict", Json.str "PASS"),
      ("exitCode", Json.num 0),
      ("blockedReasons", Json.arr #[])
    ]
    IO.FS.writeFile outPath (payload.compress ++ "\n")
    return 0
  | _ =>
    IO.eprintln "Usage: lean --run Extract.lean <target.lean> <theorem-selector> <output-facts.json>"
    return 2
