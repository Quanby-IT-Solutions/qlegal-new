# Task 7 report — Final regression, export, and evidence

Status: **DONE_WITH_CONCERNS** — implementer gates are clear; independent controller visual approval and publication remain pending.

## Final candidate

- Source HEAD: `58eef34c` plus the integrated Task 2–6 working tree and this Task 7 fix.
- Candidate: `/tmp/notarioph-task7-fix3-approved.lpFWWY/current-run`.
- Contract: English, 100% text scale, 390 × 844 logical viewport, 2× capture, 65 continuously numbered `-final.png` files.
- Automated audit: 65/65 decode at exactly 780 × 1688; every IHDR is 8-bit RGBA; 65 unique SHA-256 hashes; zero missing, unexpected, stale, or duplicate files.
- The final candidate is byte-for-byte identical to the candidate directly inspected at original detail (`hash_differences_from_inspected_candidate=0`).
- `/Users/sean/PROJECTS/qlegal-new/notario screen/` was not changed. Independent controller visual approval is required before atomic replacement.

## Exporter regression — RED/GREEN

Frame 53 inherited an 80 logical-pixel primary scroll position during sequential export, which could omit its Back control. The RED reproduction seeded the real notification-preferences route at offset 80 and observed Back at `y=-56` with the exported scroll position belonging to the inherited controller. The GREEN implementation wraps every manifest entry in a newly allocated `PrimaryScrollController(keepScrollOffset: false)`, keyed to that entry's current-run evidence name, and disposes it with its state. The final regression observes an unattached ancestor, offset zero, hit-testable Back at `y=24`, byte equality with a zero-offset baseline PNG, and decoded dark pixels in the emitted frame 53 Back-arrow region.

Evidence:

- RED: `.omo/evidence/notarioph-task-7/fix-3-red-scroll-isolation-contract.log`
- GREEN: `.omo/evidence/notarioph-task-7/fix-3-green-scroll-isolation-final.log`
- Final focused pack: `.omo/evidence/notarioph-task-7/fix-3-focused-final.log`

## Final verification

| Scenario | Invocation from `apps/mobile` | Binary observable | Evidence |
|---|---|---|---|
| Format | `dart format --output=none --set-exit-if-changed lib test` | PASS: 615 files, 0 changed | `.omo/evidence/notarioph-task-7/fix-3-format-final.log` |
| Analyzer | `flutter analyze` | PASS: no issues | `.omo/evidence/notarioph-task-7/fix-3-analyze-final.log` |
| Focused export | `NOTARIO_SCREEN_PACK_DIR=/tmp/notarioph-task7-fix3-approved.lpFWWY/current-run flutter test test/design/notario_reference_screen_pack_test.dart` | PASS: 6/6; 65 PNGs emitted into a previously nonexistent directory and all positive/negative contracts passed | `.omo/evidence/notarioph-task-7/fix-3-focused-final.log` |
| Tablet-width guard | `flutter test test/core/theme/wn242_tablet_width_test.dart` | PASS: 7/7, including capped public help, capture, booking-quote, delivery, operational, and session roots | `.omo/evidence/notarioph-task-7/fix-3-wn242-green-integrated.log` |
| Full regression | `flutter test` | PASS: 2,428 tests, 0 failures, including the ChooseOption affordance-overlap regression | `.omo/evidence/notarioph-task-7/fix-3-full-test-final.log` |
| PNG audit | shell manifest, `file`, and SHA-256 audit plus in-process codec validation | PASS: 65 files, 65 exact RGBA dimensions, 65 unique hashes, 0 extras | `.omo/evidence/notarioph-task-7/fix-3-final-audit-summary.txt`, `fix-3-final-sha256.txt` |
| Maintainability | pure-LOC audit | PASS: changed test files are 78–245 pure LOC | `.omo/evidence/notarioph-task-7/fix-3-pure-loc-final.txt` |

WN-242's first integrated run failed only because its exact lexical exemption list predated the newly extracted presentation children. The update does not broadly ignore files: it names each child beside its real capped parent or full-bleed rationale, and supplements the source sweep with public-screen tablet geometry tests.

## Implementer visual verdict

The reference board and all 65 PNGs were viewed at original detail. The pack has no pseudo-locale, duplicate image, blank compositor, shifted top frame, malformed/blank control, actionable/card-boundary clip, unintended overlap, or component crop. Prior concern frames `04, 06, 08–09, 11–12, 14–15, 24, 28, 30–32, 34, 46, 49–50, 53–54, 59, 64` were rechecked. Frames 28, 31, and 64 show only permitted nonaction scroll continuation. Frame 30's secondary “Take a photo” button is wholly within the viewport, including its rounded lower border and the background below it; it is not clipped or below the fold. Frame 53 includes Back at the zero-position top. ChooseOption has no visible help overlap in the 390 × 844 frame, and the full 375 × 667 affordance test passes.

Detailed inspection evidence: `.omo/evidence/notarioph-task-7/visual-inspection.md`.

## Delivery disposition

Publication is deliberately withheld until the controller's independent visual QA clears this exact candidate. The existing delivery folder was not replaced, so no prior PNG was removed and no irreversible replacement occurred. When authorized, exact-folder replacement will not be independently recoverable unless separately tracked or backed up. The delivery folder remains untracked by repository convention and no PNG is included in this commit.
