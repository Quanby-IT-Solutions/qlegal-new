# Code review — Task 6 integration fix round 2

**Review target:** `de15f8d6..2285e152` (`2285e152 fix(mobile): clarify settings scroll boundaries`)

**Status:** BLOCK  
**Recommendation:** REQUEST_CHANGES  
**Spec compliance:** FAIL  
**Task quality:** NOT APPROVED

## Scope and evidence inspected

- Reviewed the supplied Task 6 brief and the supplied fix-2 diff package.
- Inspected all nine changed Dart files and both changed test files against the commit range.
- Inspected the supplied verification summary, focused-suite/analyzer logs, and the commit-linked capture pack. SHA-256 validation of the pack succeeded.
- Visually inspected frames 50, 53, 54, and 59 at original 780x1688 resolution.
- Re-ran `flutter test test/features/settings/notarioph_settings_redesign_test.dart test/core/shell/shell_surfaces_test.dart test/shared/widgets/q_components_test.dart --reporter compact` and `flutter analyze` from `apps/mobile`: all passed; analyzer reported no issues.
- The supplied full focused-suite log also reports 226 passing settings/ops/shell tests. These logs are evidence, not a substitute for the review findings below.

## Required skill-perspective check

Ran the `omo:programming` and `omo:remove-ai-slops` reviews, including the TypeScript/Dart-adjacent strictness, behavioral-test, YAGNI, boundary, duplication, and overfit criteria. The production diff has no untyped escape hatch, parsing/normalization boundary violation, oversized changed module, or needless data transformation. It does violate the anti-slop/test perspective in the MEDIUM finding below: the new button test asserts the renderer's exact implementation constants instead of the user-observable contrast contract.

## Findings

### CRITICAL

None.

### HIGH

1. **The viewport helper produces the expressly prohibited blank void.**  
   [settings_viewport_chapter.dart:22](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/settings/presentation/widgets/settings_viewport_chapter.dart:22) gives the chapter a viewport `minHeight`, and [line 27](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/settings/presentation/widgets/settings_viewport_chapter.dart:27) uses `MainAxisAlignment.spaceBetween` to push the continuation cue to the bottom. In the original-size supplied captures, this creates a large empty region between the final complete first-chapter control and the cue: frame 50 (Settings) and frame 54 (Privacy) visibly leave roughly a third of the page blank; frame 53 has the same forced separation. This is not content-driven responsive layout and fails the requested “no blank void” condition, even though it avoids clipping an actionable boundary. The helper therefore fixes the fold by adding a hard viewport spacer rather than composing the screen naturally. The geometry tests at [notarioph_settings_redesign_test.dart:189](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/features/settings/notarioph_settings_redesign_test.dart:189), [304](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/features/settings/notarioph_settings_redesign_test.dart:304), and [331](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/features/settings/notarioph_settings_redesign_test.dart:331) only assert that the cue is above the fold and the next group below it; they do not bound or reject this visually obvious gap.

### MEDIUM

1. **The new QButton test mirrors renderer internals and incompletely covers the widened global change.**  
   The production edit changes shared foreground resolution for every primary, tertiary, and destructive `QButton` through [_focusStyle](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/shared/widgets/q_button_rendering.dart:41), including enabled, loading, and disabled states. But [shell_surfaces_test.dart:303](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/core/shell/shell_surfaces_test.dart:303) and [356](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/core/shell/shell_surfaces_test.dart:356) assert exact `foregroundColor.resolve(...)` values—the mechanism introduced by the patch—rather than rendered label/spinner contrast on each affected variant and theme. The loop covers only `QButton.primary`; tertiary/destructive and dark-theme behavior are untested. This is implementation-mirroring coverage under the `remove-ai-slops` and `programming` perspectives, and it can remain green while the actual Material composition/background pairing regresses. It should instead test observable legibility/contrast and preserve callback semantics for enabled, loading, and disabled controls across every affected variant/theme.

### LOW

None.

## Positive verification

- `SettingsViewportChapter` defensively maps unbounded/non-positive incoming height to zero at [settings_viewport_chapter.dart:24](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/settings/presentation/widgets/settings_viewport_chapter.dart:24), so this review found no infinite-layout failure from unbounded constraints.
- The changed source files are within the requested 250 pure-LOC ceiling (largest changed source: `settings_screen.dart`, 241 pure LOC).
- The connection retry control retains the existing callback route; enabled interaction is directly exercised at [shell_surfaces_test.dart:314](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/core/shell/shell_surfaces_test.dart:314). Frame 59 visibly presents the enabled Try again control. The supplied test also verifies label presence for loading and disabled primary states.
- The short-phone reachability test invokes the notification and privacy row callbacks at [notarioph_settings_redesign_test.dart:354](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/features/settings/notarioph_settings_redesign_test.dart:354). The 100/150/200/310 coverage is present in the Task 6 viewport tests.
- Frame hashes, focused-suite results, and analyzer evidence include concrete artifact paths; the evidence output is not pathless success output.

## Blockers before approval

1. Replace the forced `spaceBetween`/minimum-height composition or otherwise remove the large blank visual void while retaining complete non-interactive continuation cues and keeping actionable group boundaries out of the initial fold.
2. Replace the QButton implementation-mirroring test with behavioral rendered-state coverage for the global foreground change: enabled/loading/disabled callback semantics and visible contrast across primary, tertiary, and destructive variants in applicable themes.
