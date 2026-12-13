+++
title = "tdd"
description = "Build concrete behavior with focused public-boundary tests."
weight = 16

[extra]
id = "tdd"
category = "Build"
source_group = "engineering"
icon = "flask"
summary = "Build concrete behavior with focused public-boundary tests."
when = "Use for test-first behavior or regression work at a credible public seam; ask before adding mocks, fakes, stubs, or mock-only dependencies."
output = "A behavior contract, focused tests, minimal change, and current-revision verification evidence from red, green, and refactor steps."
example = "Use tdd to reject duplicate imports at the public API boundary with a focused regression check."
authority = "Scoped to credible public seams; ask before adding mocks, fakes, stubs, or mock-only dependencies."
limit_badge = "Evidence-gated scope"
source_url = "https://github.com/Celestial-0/CStacked/blob/main/skills/engineering/tdd/SKILL.md"
install_cmd = "bunx cstacked@0.0.3 install --skill tdd --agent universal"
+++
