# Task 7 report — Final regression, export, and evidence

Status: **DONE_WITH_CONCERNS**

## Outcome

- Added a fixed public screen-pack capture API to the existing snapshot harness: English, 100% text, 390 × 844 logical viewport, page chrome, edge-to-edge capture, and 2× output.
- Added a typed 65-entry manifest covering every one of the 35 published route names plus meaningful workflow states. Fixtures use real production screens, providers, and domain models; the request flow says the notary is assigned and does not invent selection or backend behavior.
- Split manifest metadata/builders into focused support files. The orchestration test is 99 LOC; support files are 13, 17, 221, 226, 241, and 350 LOC.
- Generated a fresh candidate with 65 unique 780 × 1688 RGBA PNGs and directly inspected all 65 at original detail against the reference board.
- Updated the WN-242 static sweep with explicit parent-wrapper and full-bleed session exemptions for Task 5/6 extractions. Its four real tablet geometry checks and phone behavior check remain intact.
- Withheld atomic delivery replacement because the final full regression has one genuine onboarding help-overlap failure and implementer visual inspection found additional production-owned defects.

## TDD and verification evidence

| Scenario | Invocation | Binary observable | Artifact |
|---|---|---|---|
| Manifest/API contract (RED) | `flutter test test/design/notario_reference_screen_pack_test.dart` | FAIL: missing `SnapshotHarness.captureScreenPackEntry` and incomplete route set | `.omo/evidence/notarioph-task-7/green-export-red-manifest.log` |
| Manifest route coverage (GREEN) | `flutter test test/design/notario_reference_screen_pack_test.dart --plain-name 'screen pack covers every published route'` | PASS: manifest route set equals all 35 `RouteRegistry` names | `.omo/evidence/notarioph-task-7/manifest-green-attempt-2.log` |
| Filename contract (GREEN) | focused filename test | PASS: 65 unique names, continuous `01`–`65`, all `-final.png` | `.omo/evidence/notarioph-task-7/manifest-filenames-green.log` |
| Typed support split | focused manifest tests after extraction | PASS; main 99 LOC and every support file ≤350 LOC | `.omo/evidence/notarioph-task-7/split-manifest-green-attempt-2.log` |
| Final focused export | `NOTARIO_SCREEN_PACK_DIR=/tmp/notarioph-task7-pack.WSYGYB flutter test test/design/notario_reference_screen_pack_test.dart` | PASS: 3 tests; 65 files emitted | `.omo/evidence/notarioph-task-7/focused-screen-pack-post-regression.log` |
| PNG contract | signature/decode assertions plus `file`/SHA-256/count audit | PASS: 65; 780 × 1688; 8-bit RGBA; continuous; 0 duplicate hashes; 0 unexpected | `.omo/evidence/notarioph-task-7/png-validation-final-2.txt`, `png-file-audit-final.log`, `png-sha256-final.txt` |
| Width-sweep regression (RED) | `flutter test test/core/theme/wn242_tablet_width_test.dart` before exemption update | FAIL: eight extracted wrapper/child files added to actual set | `.omo/evidence/notarioph-task-7/full-failure-width-repro.log` |
| Width-sweep regression (GREEN) | `flutter test test/core/theme/wn242_tablet_width_test.dart` | PASS: 6/6 | `.omo/evidence/notarioph-task-7/wn242-green.log` |
| Full mobile regression | `flutter test` | FAIL: 2,400 passed / 1 failed | `.omo/evidence/notarioph-task-7/full-test-after-wn242.log` |
| Remaining failure reproduction | `flutter test test/core/support/affordance_overlap_test.dart` | FAIL: fourth ChooseOption tile at `(24,542)–(351,626)` overlaps help affordance | `.omo/evidence/notarioph-task-7/affordance-overlap-red-repro.log` |
| Dart format | `dart format --output=none --set-exit-if-changed lib test` | PASS: 588 files, 0 changes | `.omo/evidence/notarioph-task-7/format-after-wn242.log` |
| Analyzer | `flutter analyze` | PASS: no issues | `.omo/evidence/notarioph-task-7/analyze-after-wn242.log` |
| Original-detail visual inspection | Viewed board and each of 65 candidate PNGs at original detail | FAIL: clipping/edge-framing and malformed frame 59 control | `.omo/evidence/notarioph-task-7/visual-inspection.md` |

## Regression diagnosis

`affordance_overlap_test.dart` is a valid behavioral regression, not a stale assertion. At the 375 × 667 supported viewport, the fourth `ChooseOptionScreen` option remains hit-testable while part of it is under the persistent help pill. The route screen is unchanged at base HEAD; the redesign's global typography/shared-component metrics expose the collision. Likely production owners are `lib/features/onboarding/presentation/screens/choose_option_screen.dart`, `lib/core/support/support_scope.dart`, and the shared option-tile/typography geometry. No production file was edited by Task 7.

The WN-242 failure was a brittle source sweep reacting to responsibility extraction, not eight new tablet escapes:

- forced-update and maintenance route surfaces render inside `OperationalStateViewport`, which owns `QReadableWidth`;
- settings group/profile children render inside `SettingsScreen`'s `QReadableWidth`;
- session processing is under the route's `QFormLayout`, while the live-session files are intentionally full-bleed video composition.

The allowlist now states each exemption locally. The behavioral landscape/portrait cap and centering assertions still pass.

## Visual disposition

No candidate image is a pseudo-locale or component-only crop, and no candidate has a duplicate hash or blank compositor frame. Implementer inspection nevertheless found:

- top/bottom clipping or unresolved edge framing in frames 04, 06, 08–09, 11–12, 14–15, 24, 28, 30–32, 34, 46, 49–50, 53–54, and 64;
- a severe malformed control in frame 59: the blue “Try again” button has no visible label;
- the behavioral ChooseOption/help overlap at the smaller supported viewport.

Exact observables and likely owning production files are in `.omo/evidence/notarioph-task-7/visual-inspection.md`. The implementer does not claim independent visual approval.

## Delivery and recovery

The verified candidate remains at `/tmp/notarioph-task7-pack.WSYGYB`. Per controller instruction, `/Users/sean/PROJECTS/qlegal-new/notario screen/` was not replaced, so prior PNG count/content is unchanged and no irreversible replacement occurred. After all production issues are cleared, the pack must be regenerated before publication; an eventual atomic replacement will not be independently recoverable unless tracked or backed up.

The PNG delivery folder is not tracked by repository convention (`git status` reports it untracked), so the candidate PNGs are not included in the Task 7 commit.
