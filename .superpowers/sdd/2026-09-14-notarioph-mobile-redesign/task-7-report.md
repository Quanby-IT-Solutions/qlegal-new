# Task 7 report — Final regression, export, and evidence

Status: **DONE_WITH_CONCERNS**

## Outcome

- Added a focused screen-pack capture API over the existing snapshot harness: English, 100% text, 390 × 844 logical viewport, page chrome, edge-to-edge capture, and 2× output.
- Added a typed 65-entry manifest covering every one of the 35 published route names plus meaningful workflow states. Fixtures use real production screens, providers, and domain models; the request flow says the notary is assigned and does not invent selection or backend behavior.
- Split capture/validation and manifest builders into focused typed support files. The orchestration test is 150 pure LOC, the snapshot harness is 217, and every support/fixture file is 11–230 pure LOC.
- Generated a fresh candidate with 65 unique 780 × 1688 RGBA PNGs and directly inspected all 65 at original detail against the reference board.
- Updated the WN-242 static sweep with explicit parent-wrapper and full-bleed session exemptions for Task 5/6 extractions. Its four real tablet geometry checks and phone behavior check remain intact.
- Withheld atomic delivery replacement because the final full regression has one genuine onboarding help-overlap failure and implementer visual inspection found additional production-owned defects.

## TDD and verification evidence

| Scenario | Invocation | Binary observable | Artifact |
|---|---|---|---|
| Manifest/API contract (RED) | `flutter test test/design/notario_reference_screen_pack_test.dart` | FAIL: missing `SnapshotHarness.captureScreenPackEntry` and incomplete route set | `.omo/evidence/notarioph-task-7/green-export-red-manifest.log` |
| Manifest route coverage (GREEN) | `flutter test test/design/notario_reference_screen_pack_test.dart --plain-name 'screen pack covers every published route'` | PASS: manifest route set equals all 35 `RouteRegistry` names | `.omo/evidence/notarioph-task-7/manifest-green-attempt-2.log` |
| Filename contract (GREEN) | focused filename test | PASS: 65 unique names, continuous `01`–`65`, all `-final.png` | `.omo/evidence/notarioph-task-7/manifest-filenames-green.log` |
| Typed support split | focused manifest tests after extraction | PASS; final main/support/harness files are all ≤230 pure LOC | `.omo/evidence/notarioph-task-7/fix-1-pure-loc.txt` |
| Fresh-output contract (RED) | `flutter test test/design/notario_reference_screen_pack_test.dart` before the helpers existed | FAIL: missing fresh-output/capture/validation APIs | `.omo/evidence/notarioph-task-7/fix-1-red-fresh-contract.log` |
| Unique run namespace (RED) | focused same-leaf-path test before full-path namespacing | FAIL: both fresh outputs used `pack` | `.omo/evidence/notarioph-task-7/fix-1-red-unique-run-namespace.log` |
| Final focused export | `NOTARIO_SCREEN_PACK_DIR=/tmp/notarioph-task7-fix1-guards.7VCSRF/current-run flutter test test/design/notario_reference_screen_pack_test.dart` | PASS: 5 tests; 65 files emitted from a previously non-existent destination | `.omo/evidence/notarioph-task-7/fix-1-focused-guarded-final.log` |
| In-process PNG contract | focused export validator plus negative mutations | PASS: exact manifest set; all codec-decode at 780 × 1688; every IHDR is 8-bit RGBA; continuous numbering; unique SHA-256 content; unexpected, missing, duplicate, and non-RGBA mutations each rejected | `.omo/evidence/notarioph-task-7/fix-1-focused-guarded-final.log`, `fix-1-guarded-sha256.txt` |
| Width-sweep regression (RED) | `flutter test test/core/theme/wn242_tablet_width_test.dart` before exemption update | FAIL: eight extracted wrapper/child files added to actual set | `.omo/evidence/notarioph-task-7/full-failure-width-repro.log` |
| Width-sweep and public-root behavior (GREEN) | `flutter test test/core/theme/wn242_tablet_width_test.dart` | PASS: 7/7, including tablet public operational/session roots | `.omo/evidence/notarioph-task-7/fix-1-wn242-final.log` |
| Full mobile regression | `flutter test` | FAIL: 2,403 passed / 1 failed; the only failure is the known ChooseOption overlap | `.omo/evidence/notarioph-task-7/fix-1-full-suite-final.log` |
| Remaining failure reproduction | `flutter test test/core/support/affordance_overlap_test.dart` | FAIL: fourth ChooseOption tile at `(24,542)–(351,626)` overlaps help affordance | `.omo/evidence/notarioph-task-7/affordance-overlap-red-repro.log` |
| Dart format | `dart format --output=none --set-exit-if-changed lib test` | PASS: 592 files, 0 changes | `.omo/evidence/notarioph-task-7/fix-2-format.log` |
| Analyzer | `flutter analyze` | PASS: no issues | `.omo/evidence/notarioph-task-7/fix-2-analyze.log` |
| Original-detail visual inspection | Viewed board and each of 65 candidate PNGs at original detail | FAIL: clipping/edge-framing and malformed frame 59 control | `.omo/evidence/notarioph-task-7/visual-inspection.md` |

## Regression diagnosis

`affordance_overlap_test.dart` is a valid behavioral regression, not a stale assertion. At the 375 × 667 supported viewport, the fourth `ChooseOptionScreen` option remains hit-testable while part of it is under the persistent help pill. The route screen is unchanged at base HEAD; the redesign's global typography/shared-component metrics expose the collision. Likely production owners are `lib/features/onboarding/presentation/screens/choose_option_screen.dart`, `lib/core/support/support_scope.dart`, and the shared option-tile/typography geometry. No production file was edited by Task 7.

The WN-242 failure was a brittle source sweep reacting to responsibility extraction, not eight new tablet escapes:

- forced-update and maintenance route surfaces render inside `OperationalStateViewport`, which owns `QReadableWidth`;
- settings group/profile children render inside `SettingsScreen`'s `QReadableWidth`;
- session processing is under the route's `QFormLayout`, while the live-session files are intentionally full-bleed video composition.

The allowlist now states each exemption locally. Landscape/portrait cap and centering assertions still pass, and a tablet widget test renders representative extracted content through public `ForcedUpdateScreen` and ended `NotarialSessionScreen` roots before measuring their capped, centered actions.

## Fix round 1 — freshness and maintainability

- A configured output path is accepted only when it does not exist; the test creates it and proves it empty. A pre-existing empty or populated path is rejected rather than reused.
- The build evidence source is namespaced by the output's full fresh path. A source or destination file already present under that namespace aborts capture, preventing stale evidence from being copied as current output.
- Temporary cleanup is limited to a directory created directly under the system temp root with the exact Task 7 prefix. Configured outputs are never deleted by the test.
- The validator compares the exact directory entry set with the manifest, parses PNG signature/IHDR, decodes every image with Flutter's codec, verifies 780 × 1688 and 8-bit RGBA, and rejects duplicate SHA-256 content. The focused test mutates a valid run with unexpected, missing, duplicate, and non-RGBA cases, observes rejection for each, restores the originals, and revalidates the final directory.
- Request/payment and session/delivery fixtures are separate typed families. Pure LOC evidence is `.omo/evidence/notarioph-task-7/fix-1-pure-loc.txt`.

## Visual disposition

No candidate image is a pseudo-locale or component-only crop, and no candidate has a duplicate hash or blank compositor frame. Implementer inspection nevertheless found:

- top/bottom clipping or unresolved edge framing in frames 04, 06, 08–09, 11–12, 14–15, 24, 28, 30–32, 34, 46, 49–50, 53–54, and 64;
- a severe malformed control in frame 59: the blue “Try again” button has no visible label;
- the behavioral ChooseOption/help overlap at the smaller supported viewport.

Exact observables and likely owning production files are in `.omo/evidence/notarioph-task-7/visual-inspection.md`. The implementer does not claim independent visual approval.

## Fix round 2 — mutation restoration

- Every negative PNG mutation now runs through one typed helper with unconditional `finally` restoration.
- The helper captures an unexpected rejection-test failure, restores the original file state, runs the complete 65-file validator, and only then rethrows the original failure. This guarantees restoration and post-case validation even when the expected rejection unexpectedly passes or fails.
- Unexpected-file, missing-file, duplicate-content, and non-RGBA cases each receive their own restoration and full validation. An additional complete validation runs at test end.
- The final candidate contains 65 files and its SHA-256 set matches the pre-mutation inspected pack exactly. Evidence: `.omo/evidence/notarioph-task-7/fix-2-focused.log`, `fix-2-restoration.txt`, and `fix-2-sha256.txt`.

## Delivery and recovery

The verified candidate remains at `/tmp/notarioph-task7-fix2.0kaHBq/current-run`. Its SHA-256 set is byte-for-byte identical to the directly inspected candidate. Per controller instruction, `/Users/sean/PROJECTS/qlegal-new/notario screen/` was not replaced, so prior PNG count/content is unchanged and no irreversible replacement occurred. After all production issues are cleared, the pack must be regenerated before publication; an eventual atomic replacement will not be independently recoverable unless tracked or backed up.

The PNG delivery folder is not tracked by repository convention (`git status` reports it untracked), so the candidate PNGs are not included in the Task 7 commit.
