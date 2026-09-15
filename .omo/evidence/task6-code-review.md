# Task 6 code review — d1b5a1f1..056e1f03

## Verdict

- Spec Compliance: **FAIL**
- Task Quality: **NOT APPROVED**
- codeQualityStatus: **BLOCK**
- recommendation: **REQUEST_CHANGES**

## Scope and evidence inspected

Reviewed the Task 6 brief, design spec, reference board, Task 6 diff, all eight owned production screens, all four Task 6 test files, and the Task 6 report/evidence manifest.

The committed Task 6 files are clean relative to `056e1f03`; unrelated working-tree changes were not considered. `git diff --check d1b5a1f1 056e1f03` is clean. The supplied focused-suite and analyzer logs report green; they are supporting evidence only, not a substitute for the review.

The 33 manifest-listed Task 6 PNGs exist and each is `780 x 1688`; the manifest is truthful for its stated 100/150/200% captures, including pseudo/error/loading variants. The snapshot harness also runs a non-captured 310% guardrail. There are no `@310.png` files, so 310% cannot be visually audited from the delivery evidence.

## Skill-perspective check

Ran: **yes**. I fully consulted `omo:remove-ai-slops` and `omo:programming` before judging maintainability and test relevance.

- `remove-ai-slops`: violated by an oversized owned production module and by avoidable explanatory/comment volume around presentation code. No deletion-only or tautological Task 6 tests were found; the geometry and callback tests exercise observable widget behavior.
- `programming`: violated by the oversized module. No untyped escape hatches, brittle source-text inspection tests, or unnecessary parsing/normalization were introduced in the Task 6 production diff.

## Findings

### CRITICAL

None.

### HIGH

1. **The normal settings first viewport does not meet the required compact grouped-settings/reference-board composition.**
   - [settings_screen.dart:123](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/settings/presentation/screens/settings_screen.dart:123) mounts the complete five-choice `QTextSizeControl` before the appearance, language, notification, privacy, and about rows. The inspected `settings-normal@100.png` shows the profile followed by the oversized text-size card and its choices; none of the intended compact settings rows are visible in the initial 390×844 viewport. This materially conflicts with the Task 6 brief/spec requirement for compact profile/settings groups and reference board screen 15’s information-dense list hierarchy.
   - The new structure test only checks off-screen group keys and geometry ([notarioph_settings_redesign_test.dart:107](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/features/settings/notarioph_settings_redesign_test.dart:107)); it does not assert that a representative compact settings row is visible in the normal viewport. Therefore it permits the regression it is meant to guard against.

### MEDIUM

1. **The Task 6 settings screen is an oversized source module: 566 pure LOC, up from 439 at the base.**
   - [settings_screen.dart:1](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/settings/presentation/screens/settings_screen.dart:1)
   - This exceeds the 250-pure-LOC ceiling required by both consulted quality perspectives, without a documented `SIZE_OK` exception. The Task 6 changes add presentation helpers and 131 total lines to an already large module instead of extracting the profile/group/row concerns. This is a maintainability and reviewability failure, but not shown to cause a runtime regression yet.

2. **310% is tested but not exported, so the report’s visual-inspection claim at that scale is not independently auditable.**
   - [snapshot_harness.dart:68](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/support/snapshot_harness.dart:68) deliberately captures only 100/150/200%; [snapshot_harness.dart:71](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/support/snapshot_harness.dart:71) marks 310% as a non-captured guardrail.
   - This does not violate the design spec’s export contract (which specifies 100/150/200), but it falls short of the Task 6 report’s stated direct visual coverage / requested exact 310% review evidence. Add a clearly labelled 310% visual-audit capture or revise the claim to say it was automated-only.

### LOW

None.

## Positive verification

- Detail pages use screen-owned `SingleChildScrollView`s with 24dp padding, and `AppearanceScreen`/`LanguageScreen` correctly use compact `QOptionTile`s ([appearance_screen.dart:54](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/settings/presentation/screens/appearance_screen.dart:54), [language_screen.dart:42](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/settings/presentation/screens/language_screen.dart:42)). The inspected pseudo-localized 200% language capture retains top/left content insets and reflows rather than clipping.
- Notification categories are grouped with dividers and quiet-hours/override callbacks remain routed through the existing preference API ([notification_preferences_screen.dart:74](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/settings/presentation/screens/notification_preferences_screen.dart:74)). Privacy callback and availability behavior remains intact.
- Operational screens share a real viewport-sized scroll composition, preserving their supplied callbacks and allowing large text to scroll rather than using a component crop ([feature_gate.dart:82](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/ops/presentation/screens/feature_gate.dart:82)). The normal and loading 100% evidence confirms title/body/action states rather than a component-only crop.

## Required blockers before approval

1. Rework the normal settings composition so its first 390×844 viewport is genuinely compact and exposes representative grouped settings rows while retaining the accessible text-size capability; add a behavioral viewport assertion that catches this.
2. Split `settings_screen.dart` by cohesive presentation responsibilities until it meets the applicable size rule, with no behavioral contract changes.

The 310% export-audit gap should also be resolved or accurately scoped before claiming direct visual inspection at 310%.
