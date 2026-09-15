# Code review — notarioph-task-6-fix-5

**Review range:** `fe6cff52..1e9e7117`  
**Status:** BLOCK  
**Recommendation:** REQUEST_CHANGES

## Scope and evidence inspected

- Diff: `.superpowers/sdd/2026-09-14-notarioph-mobile-redesign/task-6-fix-5-review.diff` and the actual Git range.
- Changed files: `settings_screen.dart`, `compact_settings_switch.dart`, and `notarioph_settings_redesign_test.dart`.
- Commit-linked main frame: `.omo/evidence/notarioph-task-6-fix-5/frame50-1e9e7117/50-settings-main-final.png`; its SHA-256 matches the recorded `9619735b50289ba069a5debd01d3ebcec8477b0c13f906a4459643dc5fcf8179` and its dimensions are 780x1688 (390x844 at 2x).
- Supporting frames 53, 54, and 59; focused test, formatter, analyzer, RED, and screen-pack logs.
- Fresh checks: `flutter test test/features/settings/notarioph_settings_redesign_test.dart --plain-name 'settings has one continuation cue between complete feedback groups'` and targeted `flutter analyze`; both pass. `git diff --check` is clean.

The final main frame does show one cue, one compact divided Haptics/Sounds group, no `spaceBetween`/viewport-filler code in the changed production path, 8dp cue-to-Notifications spacing, and a fully visible Notifications row. The changed production files are under 250 pure LOC (237 and 67). The changed test module is not.

## Findings

### CRITICAL

None.

### HIGH

1. **Frame 53 contains a clipped actionable switch, so the claimed clean-frame and fully-visible-action gate is not met.** In `captures-20260915T-task6-round5-pending/53-settings-notifications-final.png`, the next notification card begins at the bottom edge and its blue switch is visibly cut off. This directly contradicts the report's claim that frame 53 was clean and the final requirement that every intersecting action be wholly visible. The frame is a current-build artifact, not merely a stale report reference. Fix the natural fold so the next actionable card is entirely below the fold (or fully visible), then recapture and verify it.

2. **The changed test file violates the explicit 250-LOC ceiling.** `apps/mobile/test/features/settings/notarioph_settings_redesign_test.dart` is 561 pure LOC at `1e9e7117` (up from 522 at the base); the final success criteria say files must be at most 250 LOC. This is also a `remove-ai-slops` oversized-module violation. Split it by independent screen responsibility while retaining focused behavioral coverage.

### MEDIUM

1. **The new main-frame geometry test does not assert the required full Notifications visibility.** [notarioph_settings_redesign_test.dart](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/features/settings/notarioph_settings_redesign_test.dart:247) accepts either a fully visible Notifications group *or* one whose top starts at/after the viewport bottom:

   ```dart
   followingGroup.bottom <= _referenceViewport.height ||
       followingGroup.top >= _referenceViewport.height
   ```

   It therefore passes when Notifications is entirely below the fold, despite the final requirement and artifact claim that it is fully visible at 390x844. The subsequent `ensureVisible` scroll makes the notification tap test a reachability test rather than an initial-viewport geometry test. Replace this with direct top-and-bottom containment assertions for the Notifications row/group before scrolling; for each initially intersecting actionable row, assert full containment. This is a behavior-relevant geometry gap, not a prose or implementation-mirroring test issue.

### LOW

None.

## Skill-perspective check

Ran: `omo:programming` and `omo:remove-ai-slops` were loaded and applied before maintainability/test-relevance judgment.

- **Programming:** no untyped escape hatches, parsing/validation, prompt-text tests, or needless production abstraction were introduced by this diff. It does violate the skill's 250-LOC module ceiling through the changed test module, and the weak geometry assertion provides brittle/false confidence rather than directly pinning the observable viewport contract.
- **Remove AI Slops:** no unnecessary production parsing, normalization, extraction, artificial filler, dead production code, or deletion-only/tautological test was found in this range. The changed test module violates its oversized-module criterion, and the complete-or-below-fold assertion is insufficient behavioral coverage for the claimed full-visibility result.

## Blockers

1. Make frame 53's first-viewport action boundary clean; recapture the current build and demonstrate that no intersecting action is clipped.
2. Split the 561-pure-LOC changed test module so every resulting source/test file is at most 250 pure LOC.
3. Strengthen the main-settings geometry test to require initial 390x844 full containment of Notifications and all initially intersecting actionable rows, without using `ensureVisible` before the visibility assertion.
