# Task 5 fix round 1 evidence

Commit: `c3a97416`

## Finding 1 — lobby reachability

- Scenario: exact 390x844 lobby, scroll to `lobby-last-readiness-check`, then prove the final row is hit-testable and its bottom is at or above `lobby-actions`.
- Invocation: `flutter test test/features/session test/features/delivery` (the focused geometry scenario loops 100%, 150%, 200%, and 310%).
- Observable: suite reaches `+364: All tests passed!` with no layout exception.
- Artifacts: `green-round-1-final.log`; `renders-round-1/vid-1/lobby-last-readiness@100-scrolled.png`.

## Finding 2 — ended-session processing

- Scenario: render the real ended state and assert `session-processing-signed` and `session-processing-preparing` are within `session-processing-checklist`, above a hit-testable `session-processing-action`.
- Invocation: `flutter test test/features/session test/features/delivery`.
- Observable: checklist hierarchy and exact geometry assertions pass; Continue remains hit-testable.
- Artifacts: `green-round-1-final.log`; `renders-round-1/vid-2/ended@100.png`, `ended@150.png`, and `ended@200.png`.

## Finding 3 — truthful render matrix

- Scenario: copy only fresh Task 5 harness output, record dimensions and hashes, and inspect representative lobby, processing, and pseudo/offline delivery frames directly.
- Invocation: `file` and `shasum -a 256` over `renders-round-1/**/*.png`.
- Observable: 59 non-empty PNGs; every manifest row reports 780x1688 RGBA. Pseudo/offline delivery has fresh 100%, 150%, and 200% files.
- Artifacts: `render-dimensions-round-1.txt`; `render-sha256-round-1.txt`; `renders-round-1/`.

## Finding 4 — hit-test surface

- Scenario: find the shared-screen swap control by semantic label, assert that finder is hit-testable, tap it, and observe the callback count.
- Invocation: `flutter test test/features/session test/features/delivery`.
- Observable: callback count reaches one and `green-round-1-final.log` contains no `Warning: A call to tap`.
- Artifact: `green-round-1-final.log`.

## Finding 5 — focused extraction and static verification

- Scenario: extract lobby sections and ended-session processing into presentation-only widgets without changing providers, routes, state transitions, or callbacks.
- Invocation: scoped `flutter analyze` over seven Task 5 production/presentation files and three tests.
- Observable: `Analyzing 10 items... No issues found!`; lobby screen reduced from 546 to 350 lines.
- Artifact: `analyzer-round-1-final.log`.

## TDD RED

- Scenario: final readiness row test before the stable final-row key existed.
- Observable: focused test failed on the absent `lobby-last-readiness-check` finder.
- Artifact: `red-round-1-last-readiness.log`.
