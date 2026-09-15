# Task 7 fix 3 code review

## Verdict

- `codeQualityStatus`: **CLEAR**
- `recommendation`: **APPROVE**
- Spec compliance: **PASS**
- Task quality: **APPROVED**
- Blockers: none.

## Scope and evidence inspected

Reviewed commit `d66338e6` against `58eef34c`, the final patch artifact, Task 7 report,
design QA record, candidate `/tmp/notarioph-task7-fix3-approved.lpFWWY/current-run`, and
the referenced fix-3 evidence under `.omo/evidence/notarioph-task-7/`.

The candidate has 65 PNGs. The recorded audit and direct recheck agree on 65 expected names,
65 unique hashes, no extras, 780x1688 dimensions, and PNG RGBA/8-bit IHDR values. The candidate
does not equal the untracked delivery-folder contents; its directory is separate, so the reviewed
candidate has not been published to `notario screen/`.

The evidence is substantive: focused export 6/6, WN-242 7/7, full suite 2,428/0, formatter and
analyzer logs are present. I reran the focused export test, WN-242 test, formatter, and analyzer
on the reviewed tree; all passed.

## Correctness review

`_FreshPrimaryScrollScope` gives every manifest entry a new keyed state, a fresh
`ScrollController(keepScrollOffset: false)`, and disposal at
`apps/mobile/test/design/support/notario_screen_pack_capture.dart:84-144`. A nearer primary
controller correctly shadows an optionally supplied inherited controller. The frame-53 regression
at `apps/mobile/test/design/notario_reference_screen_pack_test.dart:84-158` seeds the real route
at 80dp, verifies the pre-fix failure condition, then proves the exported entry has an unattached
inherited controller, a distinct current controller at zero, a hit-testable Back control at y=24,
and byte equality with a zero-offset baseline. The export itself additionally decodes the emitted
frame and tests its Back-arrow pixel region at lines 192-198. No PageStorage or stale-evidence
loophole was found: per-entry evidence names include a run ID, pre-existing evidence/output paths
fail closed, and fresh configured destinations must not already exist.

The PNG validator at `notario_screen_pack_validation.dart:23-67` fails closed for exact file sets,
continuous numbering, header color/bit-depth/dimensions, decoder dimensions, and duplicate bytes.
Negative mutations exercise unexpected, missing, duplicate, and non-RGBA cases.

WN-242's added exemptions are individually named and paired with representative public-root
geometry tests for help, capture, booking quote, delivery, operations, and session content. The
public-root checks measure meaningful action geometry at tablet width rather than only token values.

## Skill-perspective check

Ran the available `omo:remove-ai-slops` and `omo:programming` perspectives. The reviewed code is
under the 250 pure-LOC ceiling (78-245 for changed Dart files), contains no untyped escape hatch,
unnecessary parsing/normalization, prompt/prose assertion, deletion-only test, or tautological
test. The source-sweep portion of WN-242 is implementation-coupled, but it is an existing bounded
architectural guard and this change supplements it with real public-root geometry coverage; it is
not a new Medium-or-higher concern. No violation requiring a change was found.

## Findings

### CRITICAL

None.

### HIGH

None.

### MEDIUM

None.

### LOW

None.

## Residual note

Independent controller visual approval remains intentionally pending. That is a delivery gate,
not a code-quality or evidence-integrity failure in this review.
