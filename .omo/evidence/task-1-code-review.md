# Task 1 code review — NotarioPH mobile redesign

## Verdict

- `codeQualityStatus`: WATCH
- `recommendation`: APPROVE
- Spec compliance: ✅
- Task quality: Approved
- Blockers: none

The reviewed patch is `151366ad0b29db27bac475b53a06cac5a0bfcfef..1f1e70df`. The supplied focused, shared-suite, analysis, and commit-boundary logs exist and their claimed success output matches the artifacts. I did not rerun those evidenced tests.

## Findings

### CRITICAL

None.

### HIGH

None.

### MEDIUM

1. `apps/mobile/lib/shared/widgets/q_button.dart:54,76,103,128,156,223,300,306,313,323` adds a public `WidgetStatesController` parameter solely for a gallery/test presentation hook, and `apps/mobile/test/shared/widgets/q_button_test.dart:122-143` only asserts that the same object is forwarded into `FilledButton`. This is needless API surface plus an implementation-mirroring tautology; it would remain green if the pressed/focus visual styling regressed. Fix by removing this product-facing hook unless a real product caller needs external state control, and test the observable focus/pressed style through normal Flutter interaction or the resolved `ButtonStyle`.

2. `apps/mobile/test/shared/widgets/q_card_test.dart:15-19` locates `find.byType(DecoratedBox).last` and asserts an internal decoration value. It is brittle to harmless widget-tree refactors and does not establish the card's rendered/public contract. Fix by assertively measuring/rendering the card’s public visual/state contract, or keep only a token-level contract test if geometry is the intended contract.

3. `apps/mobile/lib/core/theme/app_theme.dart` (318 nonblank/non-comment LOC) and `apps/mobile/lib/shared/widgets/q_button.dart` (305) exceed the `remove-ai-slops` 250 pure-LOC limit. The changed code compounds already broad responsibilities with additional theme/state plumbing. Fix by extracting coherent, named responsibilities (for example theme scheme/component construction and button presentation/state styling) only where project conventions support it; do not introduce a catch-all helper.

### LOW

1. `apps/mobile/test/core/text_scale/q_form_layout_test.dart:42-56,150-165` verifies 375×667 (`kSmallestSupportedScreen`), not the binding 390×844 reference viewport. The smaller test size is a useful conservative layout stressor, so this does not demonstrate a defect; add a focused 390×844 viewport assertion or visual artifact to make the requested reference-board validation explicit.

## Skill-perspective check

Ran: `omo:programming` and `omo:remove-ai-slops` were loaded and applied.

- Programming perspective: violated by the brittle implementation-mirroring widget tests and the test-only public `statesController` escape hatch.
- Remove-AI-Slops perspective: violated by the needless abstraction/API and tautological tests above; it also identifies the two oversized modules. No deletion-only test, prose/prompt test, production parsing/normalization, untyped escape hatch, or boundary-validation issue was found in this patch.

## Cannot verify

- ⚠️ No rendered screenshot/visual-QA artifact at 390×844 is supplied, so exact reference-board appearance at that viewport cannot be independently verified.
- ⚠️ The supplied suite demonstrates 100/150/200% text scales and key OTP semantics/footer geometry, but does not independently demonstrate system bold text, high-contrast mode, or reduced-motion settings. The patch adds no animation and preserves the relevant semantics path, but those system-mode outcomes cannot be verified from this evidence.
- ⚠️ Provider/API/storage/security/localization preservation is supported by the bounded 11-file commit and no direct edits to those layers, but the supplied suite is not a whole-app integration run.
