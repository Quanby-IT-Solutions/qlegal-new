# Task 5 fix-round code review

Reviewed range: `4c5f3306..c3a97416`  
Task brief: `.superpowers/sdd/2026-09-14-notarioph-mobile-redesign/task-5-brief.md`  
Executor report: `.superpowers/sdd/2026-09-14-notarioph-mobile-redesign/task-5-report.md`

## Result

- **codeQualityStatus:** BLOCK
- **recommendation:** REQUEST_CHANGES
- **Spec Compliance:** FAIL
- **Task Quality:** NOT APPROVED

## Verification performed

- The mandated `omo:programming` and `omo:remove-ai-slops` perspectives were loaded and applied. The new Dart code has no untyped escape hatches, unnecessary parsing/normalization, or needless production data extraction; the two focused extracted widgets are coherent. The new behavioral tests are not deletion-only, tautological, prompt/prose, or implementation-constant tests.
- `git diff --check 4c5f3306 c3a97416`: clean.
- `cd apps/mobile && flutter test test/features/session/vid1_test.dart test/features/session/vid2_test.dart`: 88 passed.
- `flutter analyze` over the six changed Task 5 session files: no issues.
- All 59 render hashes validate when checked from the repository root. Direct visual inspection confirmed the scrolled lobby frame has both final readiness rows above the footer and the ended frame has the honest signed/preparing panel with reachable Continue.

## Original-finding verdicts

1. **ADDRESSED.** The last readiness row is keyed and exercised at 1x, 1.5x, 2x, and 3.1x after scrolling; it is hit-testable and above the pinned actions. The inspected scrolled render visibly includes `Where you are` and `Identity check` above Join/Reschedule.
2. **ADDRESSED.** The real `ConnectionPhase.ended` branch retains its existing transition and Continue callback while adding the signing-complete/document-preparing panel. The geometry/hit-test test is behaviorally relevant.
3. **NOT ADDRESSED.** See MEDIUM-1: the report's exact-frame statement is false, and the lobby pseudo-localized captures are not taken at the claimed 390x844 viewport.
4. **ADDRESSED.** The swap test now asserts and taps the actual labelled semantic button, confirms it is hit-testable, and the fresh focused run emitted no tap warning.
5. **NOT ADDRESSED.** See MEDIUM-2: the remaining documented live-session file-size exception is not justified under the required maintainability standard.

## Findings

### CRITICAL

None.

### HIGH

None.

### MEDIUM

1. **The render report is materially untruthful and the lobby pseudo-localization coverage is at the wrong viewport.** [task-5-report.md:45](/Users/sean/PROJECTS/qlegal-new/.superpowers/sdd/2026-09-14-notarioph-mobile-redesign/task-5-report.md:45) says all 59 PNGs are 780x1688 / 390x844. The linked dimension manifest instead records `lobby-pseudo-pseudo@100/@150/@200` as 750x1334 (375x667 logical), plus `reconnecting-pseudo-pseudo@200-scrolled` at that size. The direct cause for the lobby captures is [vid1_test.dart:768](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/features/session/vid1_test.dart:768): `verifyPseudoLocalised` receives no `surfaceSize`, so it uses [the 375x667 default](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/support/snapshot_harness.dart:167). This fails the explicit requirement for an honest, valid matrix and leaves the claimed 390x844 pseudo-localized lobby unverified. Fix the viewport/captures and manifests, or accurately scope the report to their actual dimensions.

2. **The remaining live-session size exception remains an unresolved maintainability defect.** [notarial_session_screen.dart:1](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/session/presentation/screens/notarial_session_screen.dart:1) is 943 physical lines / 750 nonblank, non-comment lines. The report merely says splitting was avoided [task-5-report.md:24](/Users/sean/PROJECTS/qlegal-new/.superpowers/sdd/2026-09-14-notarioph-mobile-redesign/task-5-report.md:24); it does not establish that this is a genuinely indivisible, self-contained unit. The file still contains distinct layout/state sections alongside provider/media and overlay orchestration. Under the applied programming/slop perspective's 250 pure-LOC limit, this needs a responsibility-based extraction plan and execution (or an explicit, defensible project-approved exception), not a retrospective assertion that extraction is too risky. This is scope-authorized by the recorded presentation-only extraction ruling.

### LOW

None.

## Blockers

1. Correct/recreate the pseudo-localized lobby renders at 390x844 (or correct every affected report/matrix claim) and provide a truthful, validated dimension manifest.
2. Resolve the 750 pure-LOC live-session screen with responsibility-based presentation extraction, or obtain and document a concrete approved exception that meets the project size policy.
