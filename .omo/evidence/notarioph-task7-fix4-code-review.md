# Code review — NotarioPH Task 7 fix round 4

## Verdict

- **Spec compliance:** FAIL
- **Code quality:** CHANGES_REQUESTED
- **codeQualityStatus:** WATCH
- **recommendation:** REQUEST_CHANGES

`omo ulw-loop status --json` was unavailable in this environment (`omo: command not found`), so the requested ULW attempt directory could not be resolved. This fallback artifact is therefore at `.omo/evidence/notarioph-task7-fix4-code-review.md`.

## Evidence independently inspected

- Patch: `887ef656..f7778d3a` and the supplied review diff.
- Candidate: `/tmp/notarioph-task7-fix4-final.bxhs6X/current-run` exists with 65 PNG files. `file` confirms sampled files are 780 × 1688, 8-bit RGBA PNGs; an independent SHA-256 uniqueness count is 65.
- Logs: `final-focused-export.log` (11 passing tests), `flutter-test-full.log` (2,448 passing tests), `flutter-analyze.log`, `dart-format.log`, `git-diff-check.log`, `pure-loc.txt`, and preservation logs. They support the reported command results, but do not remove the fixture issue below.
- `git diff --check 887ef656 f7778d3a` is clean. Changed Dart files are 7–234 pure LOC according to the audited list, under the 250-LOC cap.

## Findings

### CRITICAL

None.

### HIGH

None.

### MEDIUM

1. The claimed production-shell evidence is not mounted at a production router route, and its navigation is broken if exercised. [`notario_shell_fixture.dart:6-9`](../../apps/mobile/test/design/support/notario_shell_fixture.dart) puts `QAppShell` below only a `ProviderScope`; the capture harness puts that under plain `MaterialApp`, not `MaterialApp.router` ([`harness.dart:100-106`](../../apps/mobile/test/support/harness.dart)). `QAppShell` invokes `context.go(...)` on any unselected tab ([`app_shell.dart:76-84`](../../apps/mobile/lib/core/navigation/app_shell.dart)), which requires a `GoRouter` ancestor. Thus frames 18–21 and 23–24 look shell-correct and have a static selected index, but are not a truthful production-route composition and cannot demonstrate usable shell navigation. The new contract test only reads widget configuration ([`notario_screen_fixture_contract_test.dart:37-47`](../../apps/mobile/test/design/notario_screen_fixture_contract_test.dart)); it would remain green with this missing router context. Mount these entries through a minimal real `GoRouter`/`MaterialApp.router` route (or a production router test seam) and prove that the selected tab is correct while navigation can resolve.

### LOW

None.

## Required skill-perspective check

Ran: `omo:programming` and `omo:remove-ai-slops` were loaded from the available local skill bundle before judging maintainability and tests.

- **Programming perspective:** no untyped escape hatches, parsing/validation in production, or oversized Dart files were added. The router-context issue above is a test-fixture integration gap, not a type-system violation.
- **Remove-AI-slops perspective:** no deletion-only tests, raster screenshot substitution, backend capability invention, tautological output-derived assertions, or needless production extraction/parsing/normalization was added. The fixtures use ordinary Flutter widgets and pass `NotarialSessionScreen.video` and `ReviewAndSignScreen.preview` through their public production constructors. The new contract assertions are generally behavior/structure oriented, not private-property/source mirroring; however, their static `QNavBar` inspection does not cover the production router behavior described in the MEDIUM finding.

## Positive checks

- Frames 45 and 46 pass semantic, non-raster widget fixtures via the public `video` and `preview` parameters ([`notario_session_delivery_screens.dart:45-56`](../../apps/mobile/test/design/support/notario_session_delivery_screens.dart), [`notario_session_delivery_screens.dart:136-148`](../../apps/mobile/test/design/support/notario_session_delivery_screens.dart)).
- Frames 57–61 wrap the actual shared state widgets in the shell with `SafeArea`, page padding, readable width, and shell-clear bounds ([`notario_settings_state_screens.dart:128-155`](../../apps/mobile/test/design/support/notario_settings_state_screens.dart), [`notario_settings_state_screens.dart:198-215`](../../apps/mobile/test/design/support/notario_settings_state_screens.dart)).
- Preservation checks for 51, 54, and 58 exist ([`notario_screen_fixture_contract_test.dart:109-122`](../../apps/mobile/test/design/notario_screen_fixture_contract_test.dart)).

## Blockers

1. Replace the plain-`MaterialApp` direct-shell fixture with a router-backed production-route mount for frames 18–21 and 23–24, and add an observable navigation/context assertion. Re-run the focused export and full verification afterward.
