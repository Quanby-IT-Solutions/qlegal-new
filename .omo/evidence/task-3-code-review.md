# Task 3 Code Review — NotarioPH mobile redesign

**Base:** `8263865b`  
**Head:** `043eb18a`  
**Status:** BLOCK  
**Recommendation:** REQUEST_CHANGES

## Scope and evidence checked

Reviewed the supplied Task 3 brief, report, and `task-3-review.diff`; the Task 3 production/test diff at the stated base/head; `DESIGN.md` specification and implementation plan; the 19-case geometry receipt; the eight representative PNGs; and the reported test/analyzer artifacts.

Fresh verification:

- `cd apps/mobile && flutter test test/features/home test/features/documents test/features/notifications test/features/help` — **PASS** (371 tests).
- `cd apps/mobile && flutter analyze` — **PASS** (`No issues found`).
- PNG receipt dimensions are 780 × 1688 for each listed case. The report's focused-test and analyzer evidence exists and agrees with the current result.

The skill-perspective check **ran**. I consulted `omo:programming` and `omo:remove-ai-slops` before judging maintainability/test relevance. The Task 3 diff has no untyped escape hatch, needless production parsing/normalization, prompt test, tautological test, deletion-only test, or implementation-constant-only test that warrants a finding. The tests use stable public `Key`s for the new structural contracts and test interactive notification filtering behavior; this does not violate either skill perspective.

## Findings

### CRITICAL

None.

### HIGH

1. **Document preview represents an unavailable raster as a previewable page.** `PreviewDocument.isAvailable` is true when `pagePaths` is merely non-empty, not when the selected raster exists ([document_preview.dart:21](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/documents/domain/document_preview.dart:21)). The screen consequently selects `_page` and renders paging/zoom controls ([document_preview_screen.dart:190](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/documents/presentation/screens/document_preview_screen.dart:190), [document_preview_screen.dart:194](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/documents/presentation/screens/document_preview_screen.dart:194)). `_page` detects an absent local file but silently replaces it with a generic icon ([document_preview_screen.dart:214](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/documents/presentation/screens/document_preview_screen.dart:214), [document_preview_screen.dart:233](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/documents/presentation/screens/document_preview_screen.dart:233), [document_preview_screen.dart:241](/Users/sean/PROJECTS/qlegal-new/apps/mobile/lib/features/documents/presentation/screens/document_preview_screen.dart:241)).

   The supplied `document-preview.png` visibly shows this exact state: a blank page with an icon plus `Page 1 of 3`, not the honest unavailable panel. This violates the Task 3/spec requirement for an honest unavailable behavior when no raster exists. The committed DOC-3 test fixture uses three nonexistent `/tmp/*.jpg` paths ([doc3_test.dart:38](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/features/documents/doc3_test.dart:38)) but only asserts the controls, so it masks the failure rather than checking the unavailable branch. Add a behavior test for non-existent paths and make that state show the unavailable/open-original treatment without page navigation or zoom controls.

### MEDIUM

None.

### LOW

None.

## Spec compliance

**FAIL.** Home ordering, upload hierarchy, compact rows, accessibility labels, localized copy usage, route/domain scope, exact-dimension coverage, and fresh focused checks are otherwise supported. The false document-preview state fails an explicit Task 3 requirement.

## Task quality

**NOT APPROVED.** The high-severity preview-truthfulness defect must be corrected and exercised by a focused regression before approval.

## Required blockers

1. Handle an absent configured page raster as unavailable (with honest user-facing recovery), rather than presenting it as an actual page.
2. Add a regression test whose fixture has non-empty, nonexistent page paths and verifies unavailable behavior and absence of preview-only controls.
