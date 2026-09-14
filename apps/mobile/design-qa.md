# NotarioPH mobile design QA

Status: **approved and published**

This record covers the Task 7 reference screen pack regenerated, independently reviewed, and published on 2026-09-15.

## Capture contract

- Logical viewport: 390 × 844.
- Device pixel ratio: 2.0.
- PNG output: 780 × 1688, 8-bit RGBA, non-interlaced.
- Locale: English (`en`). No pseudo-locale frames are in the manifest.
- Text scale: 100%.
- Manifest: 65 full route/meaningful-state frames covering all 35 published `RouteRegistry` names.
- Naming: descriptive, unique, continuous `01`–`65`, each ending in `-final.png`.
- Candidate render directory: `/tmp/notarioph-task7-definitive.6HcukL/current-run`.
- Source HEAD: `04c89b4a`; no Task 7 code or fixture change was required.
- Freshness: the configured directory must not exist before the run. Every run also uses
  a unique build-evidence namespace; pre-existing source or destination files fail closed.
- Intended delivery directory: `/Users/sean/PROJECTS/qlegal-new/notario screen/`.
- Publication target: `/Users/sean/PROJECTS/qlegal-new/notario screen/`.
- Publication result: PASS. The final delivery is byte-identical to the approved candidate across all 65 SHA-256 hashes.
- Recoverable prior delivery: `/tmp/notarioph-screen-backup.CceoDe/notario screen-pre-publication/` (65/65 pre-publication files preserved and hash-verified).

## Automated verification

| Invocation (from `apps/mobile`) | Result | Evidence |
|---|---|---|
| `dart format --output=none --set-exit-if-changed lib test` | PASS: 636 files, 0 changed | `.omo/evidence/notarioph-task-7-final-candidate/dart-format.log` |
| `flutter analyze` | PASS: no issues | `.omo/evidence/notarioph-task-7-final-candidate/flutter-analyze.log` |
| `NOTARIO_SCREEN_PACK_DIR=/tmp/notarioph-task7-definitive.6HcukL/current-run flutter test test/design/notario_reference_screen_pack_test.dart test/design/notario_screen_fixture_contract_test.dart` | PASS: 14 tests; 65 PNGs plus real-shell navigation, raster decode, and visual/semantic behavioral contracts pass | `.omo/evidence/notarioph-task-7-final-candidate/focused-export.log` |
| `flutter test test/core/theme/wn242_tablet_width_test.dart` | PASS: 7 tests | `.omo/evidence/notarioph-task-7-final-candidate/wn242.log` |
| Current-HEAD full/onboarding regression | PASS: 2,455/2,455 and 340/340 | `.omo/evidence/notarioph-final-product-fidelity-fix-4/full-flutter-test.log`, `onboarding.log` |
| `git diff --check` | PASS: exit 0, no whitespace diagnostics | `.omo/evidence/notarioph-task-7-final-candidate/git-diff-check.log` |
| In-process and shell PNG contract | PASS: exact 65-name set; every file codec-decodes at 780 × 1688; every IHDR is 8-bit RGBA; continuous numbering; 65 unique SHA-256 hashes; 0 unexpected files | `.omo/evidence/notarioph-task-7-final-candidate/focused-export.log`, `final-audit-summary.txt`, `sha256.txt` |
| Independent visual review A (`notario_visual_definitive_a`) | PASS: all 65 frames reviewed at original detail; no blocker | Controller-recorded independent verdict |
| Independent visual review B (`notario_visual_definitive_b`) | PASS: corrected verdict after source-pixel audit; all 65 frames covered; no blocker | Controller-recorded independent verdict |
| Clone/design-system fidelity | APPROVE: 65/65 native-resolution review; no Critical, High, Medium, or Low finding | `.omo/evidence/notarioph-task7-fix7-clone-fidelity.md` |
| Final reference-board gate | APPROVE/PASS: 65/65 original-resolution coverage; no blocker | `.omo/evidence/notarioph-reference-approved-gate-review.md` |
| Current production and Task 7 code review | APPROVE/CLEAR: current `04c89b4a` production polish and Task 7 fixture implementation have no blocker | `.omo/evidence/notarioph-final-product-fidelity-fix-4-code-review.md`, `.omo/evidence/notarioph-task7-fix7-code-review.md` |
| Atomic publication | PASS: exact 65-name set, 780 × 1688 RGBA, 65 unique hashes, zero extras, final/candidate SHA-256 identity 65/65; old pack recoverable | `.omo/evidence/notarioph-task-7-publication/publication-validation.txt`, `final-candidate-sha-diff.txt`, `backup-old-sha-diff.txt` |

## Final manifest

Onboarding and authentication:

1. `01-onboarding-welcome-final.png`
2. `02-onboarding-how-it-works-final.png`
3. `03-onboarding-choose-option-final.png`
4. `04-onboarding-your-name-final.png`
5. `05-onboarding-your-email-final.png`
6. `06-onboarding-verify-email-final.png`
7. `07-onboarding-identity-intro-final.png`
8. `08-onboarding-id-capture-final.png`
9. `09-onboarding-id-review-final.png`
10. `10-onboarding-liveness-final.png`
11. `11-onboarding-success-final.png`
12. `12-onboarding-pending-review-final.png`
13. `13-auth-sign-in-final.png`
14. `14-auth-login-code-final.png`
15. `15-auth-mfa-verification-final.png`
16. `16-auth-account-recovery-final.png`
17. `17-auth-recovery-email-final.png`

Core, documents, and support:

18. `18-main-home-dashboard-final.png`
19. `19-main-home-empty-final.png`
20. `20-documents-list-final.png`
21. `21-documents-list-offline-final.png`
22. `22-documents-preview-final.png`
23. `23-notifications-centre-final.png`
24. `24-help-centre-final.png`
25. `25-help-topic-final.png`
26. `26-help-support-chat-final.png`
27. `27-help-support-ticket-final.png`

Request, payment, booking, session, and delivery:

28. `28-request-document-step-final.png`
29. `29-request-add-document-final.png`
30. `30-request-capture-pages-final.png`
31. `31-request-notarial-act-step-final.png`
32. `32-request-session-mode-step-final.png`
33. `33-request-review-step-final.png`
34. `34-request-sent-final.png`
35. `35-request-notary-quote-final.png`
36. `36-payment-handoff-final.png`
37. `37-payment-success-final.png`
38. `38-booking-link-ready-final.png`
39. `39-booking-link-expired-final.png`
40. `40-booking-link-unavailable-final.png`
41. `41-signing-invitation-ready-final.png`
42. `42-signing-invitation-mismatch-final.png`
43. `43-signing-holding-final.png`
44. `44-session-lobby-final.png`
45. `45-session-live-final.png`
46. `46-session-review-and-sign-final.png`
47. `47-session-ended-final.png`
48. `48-delivery-completed-final.png`
49. `49-delivery-notarized-document-final.png`

Settings and operational states:

50. `50-settings-main-final.png`
51. `51-settings-appearance-final.png`
52. `52-settings-language-final.png`
53. `53-settings-notifications-final.png`
54. `54-settings-privacy-final.png`
55. `55-state-camera-permission-denied-final.png`
56. `56-state-id-capture-rejected-final.png`
57. `57-state-loading-final.png`
58. `58-state-error-final.png`
59. `59-state-connection-required-final.png`
60. `60-state-timeout-warning-final.png`
61. `61-state-timeout-expired-final.png`
62. `62-state-feature-unavailable-final.png`
63. `63-state-maintenance-final.png`
64. `64-state-security-notice-final.png`
65. `65-state-security-explainer-final.png`

## Implementer visual inspection

The reference board and all 65 candidate PNGs were viewed at original detail. The final candidate's 65 hashes identify the inspected candidate exactly. No frame is pseudo-localised, duplicated, blank, shifted, malformed, overlapped, or a component crop; visible actions and card boundaries are fully framed. Frames 18–21, 23–24 use the real production shell and four-tab navigation with the correct selected destination. Frame 45 presents a meaningful notary-camera state, and frame 46 contains a readable affidavit preview; its visible continuation cue is natural scroll continuation, not a clipped action. Frame 51 remains light-only, frame 54 uses generic `Continue`, frame 58 shows `Support reference: QL20`, frame 09 remains balanced, and frames 07/64 retain action reservation. Frames 57–61 are fully rounded home-shell states with top breathing room and navigation.

Frames 07 and 64 now show localized `What this means for you` copy without the prior clipped green semicircle. Frame 45 preserves the fictional portrait composition, contained self-view, secure header, five controls, and unobstructed status overlay. Hash comparison changes only 07/64 from the fully inspected fix-7 pack. Exact disposition is recorded in `.omo/evidence/notarioph-task-7-final-candidate/visual-inspection.md`. Two independent visual reviews subsequently passed all 65 frames, including a corrected source-pixel audit, and the clone-fidelity and reference-board gates approved the result.

## Delivery disposition

The approved candidate was staged on the workspace filesystem, verified byte-for-byte, and atomically swapped into `/Users/sean/PROJECTS/qlegal-new/notario screen/`. Post-publication validation proves exactly 65 expected PNGs, continuous numbering, 780 × 1688 8-bit RGBA output, 65 unique hashes, no extra entries, and 65/65 SHA-256 identity with `/tmp/notarioph-task7-definitive.6HcukL/current-run`. The former delivery folder remains recoverable at `/tmp/notarioph-screen-backup.CceoDe/notario screen-pre-publication/`; its 65 files are byte-identical to the recorded pre-swap inventory. The delivery PNG folder remains untracked and is not part of the report commit. No blocker remains.
