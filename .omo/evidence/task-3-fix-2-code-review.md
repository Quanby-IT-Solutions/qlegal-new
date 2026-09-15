# Code review — Task 3 fix round 2

**Review target:** `5fbb40f5..36ae531b`  
**Status:** BLOCK  
**Recommendation:** REQUEST_CHANGES  
**Spec compliance:** FAIL  
**Task quality:** NOT APPROVED

## Scope and evidence inspected

- Task spec, implementation plan, Task 3 brief, and updated Task 3 report.
- Immutable patch artifact: `.superpowers/sdd/2026-09-14-notarioph-mobile-redesign/task-3-fix-2-review.diff`.
- Source/test diff and the current committed files at `36ae531b`.
- Frame-24 capture and manifest under `.omo/evidence/task-3-fix-2/captures-20260914T154330Z-36ae531b/`. The manifest hash, dimensions (`780x1688`), and commit match the supplied receipt. I inspected `24-help-centre-final.png` at original detail.
- Local verification run by this reviewer: `flutter test test/features/help/sup1_test.dart`, `flutter test test/features/help`, and `flutter analyze`; all passed. `git diff --check 5fbb40f5 36ae531b` also passed.

## Skill-perspective check

Ran: `omo:remove-ai-slops` and `omo:programming` (including its TypeScript reference; the production patch is Dart, so TypeScript-specific type rules are not applicable). The diff has no deletion-only test, natural-language prompt test, parsing/normalization, untyped escape hatch, or needless data abstraction. Both touched production files are within the 250 pure-LOC ceiling (250 and 24 respectively).

The diff does violate the skills' shared/YAGNI and maintainability perspective by adding a full-viewport layout mechanism solely to force a cosmetic initial-frame boundary, at the cost of a conspicuous blank region. The new regression test also partly mirrors that mechanism rather than testing every required user action.

## Findings

### CRITICAL

None.

### HIGH

1. **The initial Help frame is not compact or information-rich.**  
   [help_screen.dart:186](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/help/presentation/screens/help_screen.dart:186) uses `SliverFillRemaining(hasScrollBody: false)` to expand the gap after FAQ 5 and pin the non-interactive continuation to the bottom. In the reviewer-inspected, manifest-verified frame 24, FAQ 5 ends at about 583 logical dp while `Still stuck?` begins around 798 logical dp: roughly **215 dp of blank space**. The cue is complete and honest, and no card is clipped, but this is a large empty operational-screen region. It fails the spec's compact, information-rich Help hierarchy and prohibition on large decorative empty areas, as well as this fix's stated compact-hierarchy acceptance condition. Replace the viewport-filling spacer with a compact section treatment that still ensures no support card is partially exposed at the initial boundary.

### MEDIUM

1. **The new regression does not prove the required support-action usability at every scale.**  
   [sup1_test.dart:339](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/features/help/sup1_test.dart:339) checks the default-scale geometry and scrolls only until the leave-message key is built; it never taps that action. The only callback check is for the refresher at default scale ([sup1_test.dart:241](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/features/help/sup1_test.dart:241)). The 100/150/200/310 harness at [sup1_test.dart:389](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/features/help/sup1_test.dart:389) establishes no overflow and semantic target retention, but does not scroll to and invoke both support actions (or each FAQ action). Add behavioral scroll-and-tap coverage that proves all FAQ/support callbacks remain usable at each required scale. Also avoid treating `findsNothing` for lazily unbuilt sliver children as proof of a clean visual boundary; assert the visible geometry instead.

### LOW

None.

## Positive verification

- Frame 24 is the exact required `390x844` logical viewport at 2x density, with a matching manifest hash and commit.
- No actionable card/control is clipped in that frame. The continuation is localized and noninteractive.
- The support callbacks and router wiring in the production route are unchanged by the diff.
- Focused and full Help suites plus analyzer pass under local review.

## Required blockers

1. Remove the large viewport-filling blank region while retaining a clean, non-clipped initial action boundary and an honest continuation cue.
2. Add behavioral reachability/usability coverage for every FAQ/support action at 100%, 150%, 200%, and the 310% guard rail; cover both support callbacks after scrolling.
