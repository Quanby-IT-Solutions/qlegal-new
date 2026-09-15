# Code review — Task 4 integration fix 3

**Scope reviewed:** `4fd3dc89..199a6262`, Task 4 brief, current Task 4 report, supplied cached diff, and fresh capture set `captures-20260915T003007-199a6262`.

## Result

- `codeQualityStatus`: WATCH
- `recommendation`: REQUEST_CHANGES
- `specCompliance`: PASS
- `taskQuality`: NOT APPROVED

## Evidence independently checked

- Opened frames 28, 30, 31, 32, and 34 at original detail. All requested visible headers, disabled reason, and actionable controls are clear of the 390x844 frame edges. Frame 31 ends after the complete Signature witnessing action card; only its explanatory continuation crosses the edge.
- Ran `flutter test test/features/request/task4_request_integration_geometry_test.dart test/features/documents/doc1_test.dart test/features/documents/doc1_reachable_test.dart`: **47 passed**.
- Ran focused analyzer on all ten touched production files plus the changed/new request tests: **No issues found**.
- `git diff --check 4fd3dc89 199a6262`: clean. The reviewed import graph is screen -> focused presentation widgets -> domain/shared primitives; no cycle found. Callback types remain explicit and the request screen retains controller/navigation ownership.
- All ten touched production files are below the 250-pure-LOC ceiling (the recorded maximum is 177); the split has coherent widget responsibilities and introduces no unnecessary parsing/normalization or duplicate implementation logic.

## Skill-perspective check

The required `remove-ai-slops` and `programming` skill perspectives were loaded and applied. Production code does not violate either perspective: no untyped escape hatch, needless production abstraction, unnecessary boundary parsing, or oversized module was found. The changed test described below does violate both perspectives because it reads source text and asserts implementation tokens rather than observable behavior.

## Findings

### CRITICAL

None.

### HIGH

None.

### MEDIUM

1. **Implementation-mirroring source tests preserve a brittle, non-behavioral check.** [req2_quote_test.dart:128](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/features/request/req2_quote_test.dart:128) and [req2_quote_test.dart:191](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/features/request/req2_quote_test.dart:191) were updated to read the newly extracted `booking_quote_content.dart` file and assert source fragments such as `value.isVideoMeeting` and `reqQuotePerDocumentTitle`. These tests pass if the branch is not rendered or wired into the quote screen, and fail on a behavior-preserving rename/restructure. Replace them with widget tests that pump video and in-person accepted quotes, and a per-document quote, then assert the distinct localized output/content. This is MEDIUM because it gives false confidence and couples a behavioral suite to private structure.

### LOW

None.

## Blockers before approval

1. Replace the two changed source-text assertions above with stable observable widget behavior tests; do not retain them as implementation-location checks.

The new geometry test is otherwise relevant: it uses stable public keys, verifies actual callbacks/hit testing, and exercises the requested 390x844 and 375x667 scale cases. It is not a deletion-only or tautological test.
