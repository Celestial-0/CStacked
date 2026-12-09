# Standards and code-quality checklist

Search the target repository for relevant coding standards, contribution
instructions, and established local patterns. Cite a rule by file and section.
An explicit repository standard overrides a general heuristic. Skip issues already
reliably enforced by tooling. Each heuristic below is a question for judgment, not
a violation by itself:

- **Mysterious name:** does a changed name hide its value or behavior?
- **Duplicated code:** does the change repeat the same logic shape?
- **Feature envy:** does a method reach into another object's data more than its
  own?
- **Data clumps:** do the same values repeatedly travel together without a clear
  owner?
- **Primitive obsession:** does a primitive obscure a real domain concept?
- **Repeated switches:** does the change repeat branching on the same type?
- **Shotgun surgery:** does one logical change require scattered edits?
- **Divergent change:** does one module change for unrelated reasons?
- **Speculative generality:** does new abstraction solve no stated or demonstrated
  need?
- **Message chains:** does a caller depend on a long navigation through internals?
- **Middle man:** does a new layer only forward calls without useful ownership?
- **Refused bequest:** does an implementation inherit behavior it mostly ignores?

For a reportable concern, cite the changed hunk, explain concrete maintenance or
behavior impact, and give a proportionate correction. Label it as a judgment call
unless a documented repository rule makes it a direct violation. Do not turn
subjective taste into a defect.
