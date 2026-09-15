# Task 7 fix round 2 — code review

**Reviewed range:** `d28679dd..7bb70bc5`  
**Scope:** restoration of the four in-test negative PNG mutations and corresponding evidence/report paths.  
**Skill-perspective check:** Ran. Consulted `omo:programming` and `omo:remove-ai-slops`; the diff violates neither perspective.

## Result

- `codeQualityStatus`: **CLEAR**
- `recommendation`: **APPROVE** (Task 7 code/evidence only)
- `reportPath`: `.omo/evidence/task-7-code-review.md`
- `blockers`: none for this fix round

The overall delivery remains rejected for the previously recorded production visual and overlap defects; those are outside this test-only fix.

## Findings

### CRITICAL

None.

### HIGH

None.

### MEDIUM

None. The prior cleanup finding is addressed. Each of the unexpected-file, deletion, duplicate-content, and non-RGBA mutations supplies its original-state restoration callback at `apps/mobile/test/design/notario_reference_screen_pack_test.dart:116` through `:142`. `_expectRejectedMutationRestored` calls that callback unconditionally in `finally` at `:161`–`:163`, fully validates the 65-file pack afterward at `:165`, and rethrows any unexpected expectation failure only after successful restoration and validation at `:166`–`:168`. The outer final validation remains at `:144`.

### LOW

None.

## Verification and evidence audit

- Inspected the task brief, Task 7 report, `apps/mobile/design-qa.md`, the supplied review diff, and the referenced fix-2 evidence artifacts.
- Confirmed repository `HEAD` is `7bb70bc5`, and `git diff --check d28679dd 7bb70bc5` is clean.
- Independently ran `cd apps/mobile && flutter test test/design/notario_reference_screen_pack_test.dart`: PASS, 5/5 in 4 seconds.
- The supplied focused run log is present and reports the same 5/5 result: `.omo/evidence/notarioph-task-7/fix-2-focused.log`.
- `.omo/evidence/notarioph-task-7/fix-2-restoration.txt` records 65 candidates, four post-case full validations, a final full validation, and a matching pre-mutation SHA-256 set. The 65-entry SHA artifact exists at `.omo/evidence/notarioph-task-7/fix-2-sha256.txt`.

## Slop and maintainability pass

The small typed helper removes four duplicated mutation/expectation sequences without adding parsing, data extraction, untyped escape hatches, prompt assertions, or unnecessary abstraction. The negative tests exercise validator-observable failures; they are not deletion-only, tautological, or implementation-constant tests. Cleanup is synchronous and awaited validation occurs strictly after `finally`, so there is no async cleanup race or nested mutation.
