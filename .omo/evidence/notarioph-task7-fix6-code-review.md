# Code review — notarioph-task7-fix6

## Disposition

- **codeQualityStatus:** BLOCK
- **recommendation:** REQUEST_CHANGES
- **Spec:** FAIL
- **Skill-perspective check:** Ran. I read `omo:remove-ai-slops` and `omo:programming` before judging maintainability and test relevance. The diff does not violate either perspective for needless parsing/normalization, raw-color use, untyped escape hatches, needless abstractions, oversized files, or tautological/deletion-only tests. The one finding below is a visual-truthfulness/correctness defect, not an AI-slop violation.

`omo ulw-loop status --json` is unavailable in this environment (`omo: command not found`), so `currentAttemptDir` cannot be resolved. This required fallback artifact is at the path above.

## Evidence inspected

- Commit range and supplied immutable review diff: `4a5491dd..57c234fc`; `git diff --check 4a5491dd 57c234fc` exits cleanly.
- Spec: [`2026-09-14-notarioph-mobile-redesign-design.md`](../../docs/superpowers/specs/2026-09-14-notarioph-mobile-redesign-design.md:82) requires a live session with a dominant remote video region, self-view, secure header, and five labelled controls.
- Task report and QA record: [task-7-report.md](../../.superpowers/sdd/2026-09-14-notarioph-mobile-redesign/task-7-report.md:1), [design-qa.md](../../apps/mobile/design-qa.md:1).
- Candidate `/tmp/notarioph-task7-fix6-final.r1OKFa/current-run`: independently found 65 `*-final.png` files, continuous 01–65, and 65 distinct digests. Frames 09, 45, and 46 decode as 780 x 1688 RGBA PNGs; frames 09/45/46 were opened at original resolution.
- Evidence artifacts are present and their reported outcomes are consistent: `final-focused-export.log` (13 tests), `full-flutter-test.log` (2,454), `wn242.log` (7), `final-flutter-analyze.log` (no issues), `final-dart-format.log` (636 unchanged), `final-audit-summary.txt` (65 exact frames), and `final-vs-inspected-sha-comparison.txt` (zero differences). The report cites actual artifact paths; there is no misleading success output without artifacts.
- Independent local focused check: `cd apps/mobile && flutter test test/design/notario_screen_fixture_contract_test.dart` passed 7/7.

## Findings

### CRITICAL

None.

### HIGH

1. **Frame 45 calls a static generic-avatar illustration a connected remote/self camera feed, so it does not meet the required visibly human/video-like and non-misleading video state.**

   The actual candidate shows a large Material `person` icon inside a circular badge over a line-drawn office, plus the same generic icon in the self-view. It contains no human/video-like visual treatment (face, photographic/illustrative human scene, or other video-specific representation). Yet production-facing visible copy says `Notary video` and `Connected`, and the accessibility labels say `Remote notary video` / `Self-view video preview`; see [notario_session_video_fixtures.dart](../../apps/mobile/test/design/support/notario_session_video_fixtures.dart:13), [notario_session_video_fixtures.dart](../../apps/mobile/test/design/support/notario_session_video_fixtures.dart:52), and the generic icon implementation at [notario_session_video_fixtures.dart](../../apps/mobile/test/design/support/notario_session_video_fixtures.dart:149). The fixture is correctly passed through the production `NotarialSessionScreen.video` and `.selfView` APIs at [notario_session_delivery_screens.dart](../../apps/mobile/test/design/support/notario_session_delivery_screens.dart:49), but that does not make its depicted feed truthful.

   This conflicts with the task's explicit frame-45 acceptance condition and makes the unqualified connection/video claims misleading. The checked test only verifies keys, strings, semantics, containment, and relative area ([notario_screen_fixture_contract_test.dart](../../apps/mobile/test/design/notario_screen_fixture_contract_test.dart:121)); it cannot detect this visual-semantic failure. Replace the icon-only visual with a clearly human/video-like synthetic fixture that is explicitly fictional/illustrative where needed, or change the state and accessibility/visible copy so it makes no camera-feed claim.

### MEDIUM

None.

### LOW

None.

## Positive checks

- Frame 09 is safe and truthful: it visibly says `SAMPLE GOVERNMENT ID`, uses a generic person icon rather than a real identity portrait, provides the readable fictional `MARIA SANTOS` and masked `ID No. •••• 4821`, and retains the production Retake/Use actions. Its code is token/theme driven with no raw colors or raster pasting: [notario_sample_id_fixture.dart](../../apps/mobile/test/design/support/notario_sample_id_fixture.dart:12).
- Frame 45 uses real production injection points, remote bounds equal the video stage, and the self-view is contained and smaller. It retains the secure header and five controls. Frame 46 is preserved with a readable document preview; local focused contracts cover both.
- The new fixture files are 106 and 195 pure LOC respectively (under the 250-LOC ceiling); the split has distinct responsibilities and is maintainable. There is no backend invention, raw color literal, production parsing/normalization, or raster screen paste in the changed implementation.
- The tests assert public rendered semantics/text and geometry rather than source/private implementation details. They are not deletion-only, prompt-text, source-mirroring, or tautological tests. Exact visible product strings are legitimate UI/accessibility contracts here.
- Publication is intentionally withheld and outside the reviewed change; no publication finding is raised.

## Blockers

- Correct frame 45's icon-only depiction and its unqualified `video`/`Connected` claims so the delivered image is genuinely human/video-like and does not misrepresent a camera feed; extend the behavioral visual contract to distinguish the corrected public state.
