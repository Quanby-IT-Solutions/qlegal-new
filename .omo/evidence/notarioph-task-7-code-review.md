# Task 7 code/evidence review

Reviewed range: `29d3a888..f7fadbc5`  
Task brief/plan: `docs/superpowers/plans/2026-09-14-notarioph-mobile-redesign.md` (Task 7)  
Executor report: `.superpowers/sdd/2026-09-14-notarioph-mobile-redesign/task-7-report.md`  
Evidence inspected: `.omo/evidence/notarioph-task-7/`, candidate `/tmp/notarioph-task7-pack.WSYGYB`, `apps/mobile/design-qa.md`, and the reference board.

## Result

- **codeQualityStatus:** BLOCK
- **recommendation:** REQUEST_CHANGES
- **Task 7 code/evidence quality:** NOT APPROVED
- **Final pack acceptance:** REJECT

## Review basis

- Loaded and applied `omo:remove-ai-slops` and `omo:programming` before assessing tests and maintainability. The perspective check ran. The patch has no untyped escape hatch, needless production parsing/normalization, or production behavior invented by the fixtures. It does violate both perspectives through exporter-test loopholes and changed oversized test-support modules.
- `git diff --check 29d3a888 f7fadbc5` is clean.
- The referenced focused-export, analyzer, formatting, WN-242, PNG-audit, full-suite-failure, and overlap-reproduction artifacts exist and substantiate the executor's stated results. The candidate currently contains 65 files; local `file` inspection confirms sampled artifacts are 780x1688 8-bit RGBA PNGs and the current hashes have no duplicate.
- The report is appropriately candid that publication was withheld, that `notario screen/` remains the old 65-file directory, and that the full regression has a real overlap failure. The visual-inspection report is also candid about the frame-59 unlabelled primary control and the listed framing defects. These known production blockers are not hidden.
- Route-set coverage is real: the manifest set is compared to all 35 `RouteRegistry` names. The 65 builders overwhelmingly instantiate production screens with real domain models/providers; no invented notary-selection behavior was found. The fixed locale, 1.0 scale, 390x844 logical surface, page chrome, zero padding, and 2x capture settings are correctly centralized in `captureScreenPackEntry`.

## Findings

### CRITICAL

None.

### HIGH

1. **A screen-pack pass can publish stale evidence and stale output rather than a fresh render.** [notario_reference_screen_pack_test.dart:59](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/design/notario_reference_screen_pack_test.dart:59) accepts any pre-existing `NOTARIO_SCREEN_PACK_DIR`, creates it without clearing it, and only asserts the final top-level file count at [line 97](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/design/notario_reference_screen_pack_test.dart:97). More seriously, [snapshot_harness.dart:112](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/support/snapshot_harness.dart:112) reads the stable `build/evidence/notario-screen-pack/...` source after `captureEvidence`; `captureEvidence` simply returns when PNG encoding returns null [evidence.dart:156](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/support/evidence.dart:156). A previous same-named evidence PNG then satisfies the existence assertion and is copied as if current. This defeats the required fresh/atomic/stale-output guarantee and gives false confidence in the final artifact. Use an invocation-unique evidence/output staging directory, fail when capture did not write a fresh file, require an initially empty staging directory, and validate the exact manifest filename set before atomic publication.

2. **The automated contract does not validate RGBA encoding or artifact uniqueness, despite claiming both.** [notario_reference_screen_pack_test.dart:78](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/design/notario_reference_screen_pack_test.dart:78) checks only the PNG magic bytes and decoded dimensions. It never checks the decoded pixel format/channel count, unique content hashes, or exact output names. The one-off `file`/SHA evidence documents a good candidate but is not a regression guard. A future non-RGBA, duplicated, or stale pack can pass the committed test. This is a test loophole in the central delivery verifier, not merely an omitted cosmetic assertion.

### MEDIUM

1. **Two modified Dart files exceed the required 250 pure-LOC ceiling, contrary to the claimed focused split.** [snapshot_harness.dart:1](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/support/snapshot_harness.dart:1) measures 320 pure LOC and [notario_workflow_screens.dart:1](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/design/support/notario_workflow_screens.dart:1) measures 338. The report's “≤350” criterion is not the applicable programming/slop ceiling. The latter bundles entry list construction, request, booking, session, delivery, signature controller lifecycle, and callbacks; the harness similarly combines capture, accessibility verification, and rendering checks. Split by responsibility (or obtain a concrete, justified `SIZE_OK` exception where genuinely indivisible).

2. **The WN-242 source sweep remains a brittle lexical test, and its new exemptions rely on untested ancestry assertions.** [wn242_tablet_width_test.dart:118](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/core/theme/wn242_tablet_width_test.dart:118) decides both content and capping by `source.contains`; the added allowlist at [lines 155-179](/Users/sean/PROJECTS/qlegal-new/apps/mobile/test/core/theme/wn242_tablet_width_test.dart:155) therefore proves neither that the listed child is actually within a capped parent nor that future structural changes preserve that fact. The prose is narrower than the removed generic `FeatureGate` exemption and the existing four geometry/one phone checks were retained, but a behavioral pump of each newly exempt root/route at tablet width is needed to make the exemption robust.

### LOW

None.

## Existing production blockers (accurately reported, not reclassified as Task 7 concealment)

- Full `flutter test` evidence shows 2,400 passed / one failure: the fourth `ChooseOptionScreen` tile overlaps the persistent help affordance at 375x667.
- Implementer visual QA identifies clipping/tight initial framing on the listed frames and an unlabelled blue “Try again” control in frame 59.
- Publication was correctly withheld; the intended delivery folder was not replaced. These facts require final-pack rejection independently of the exporter-code findings above.

## Blockers

1. Make capture/export staging fresh and exact-set validated; remove stale evidence/output paths and ensure configured output cannot silently reuse or contaminate an existing folder.
2. Lock the PNG contract in automated verification: decode each artifact, assert RGBA and 780x1688, exact manifest names/count, and unique hashes.
3. Split or explicitly justify both changed files over the 250 pure-LOC policy ceiling.
4. Replace/augment newly added WN-242 source exemptions with behavioral tablet-width tests for the actual owning routes/parents.
5. Resolve the documented production overlap, visual framing, and frame-59 label defects; then regenerate, audit, reinspect, and atomically publish a new pack before final acceptance.
