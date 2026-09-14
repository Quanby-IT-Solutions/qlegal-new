# NotarioPH mobile design QA

Status: **candidate ready — pending independent controller visual approval**

This record covers the Task 7 reference screen-pack candidate regenerated on 2026-09-15. It is implementer evidence only; independent visual approval has not been claimed.

## Capture contract

- Logical viewport: 390 × 844.
- Device pixel ratio: 2.0.
- PNG output: 780 × 1688, 8-bit RGBA, non-interlaced.
- Locale: English (`en`). No pseudo-locale frames are in the manifest.
- Text scale: 100%.
- Manifest: 65 full route/meaningful-state frames covering all 35 published `RouteRegistry` names.
- Naming: descriptive, unique, continuous `01`–`65`, each ending in `-final.png`.
- Candidate render directory: `/tmp/notarioph-task7-fix7-final.0karvT/current-run`.
- Source baseline HEAD: `57c234fc`, plus the Task 7 fixture/evidence changes in this attempt.
- Freshness: the configured directory must not exist before the run. Every run also uses
  a unique build-evidence namespace; pre-existing source or destination files fail closed.
- Intended delivery directory: `/Users/sean/PROJECTS/qlegal-new/notario screen/`.
- Publication: withheld. The previous delivery folder has not been replaced because independent controller visual approval is still pending.

## Automated verification

| Invocation (from `apps/mobile`) | Result | Evidence |
|---|---|---|
| `dart format --output=none --set-exit-if-changed lib test` | PASS: 636 files, 0 changed | `.omo/evidence/notarioph-task-7-fix-7/dart-format.log` |
| `flutter analyze` | PASS: no issues | `.omo/evidence/notarioph-task-7-fix-7/flutter-analyze.log` |
| `NOTARIO_SCREEN_PACK_DIR=/tmp/notarioph-task7-fix7-final.0karvT/current-run flutter test test/design/notario_reference_screen_pack_test.dart test/design/notario_screen_fixture_contract_test.dart` | PASS: 14 tests; 65 PNGs plus real-shell navigation, raster decode, and visual/semantic behavioral contracts pass | `.omo/evidence/notarioph-task-7-fix-7/final-focused-export.log` |
| `flutter test test/core/theme/wn242_tablet_width_test.dart` | PASS: 7 tests | `.omo/evidence/notarioph-task-7-fix-7/wn242.log` |
| `flutter test` | PASS: 2,455 tests, 0 failures | `.omo/evidence/notarioph-task-7-fix-7/full-flutter-test.log` |
| `git diff --check` | PASS: exit 0, no whitespace diagnostics | `.omo/evidence/notarioph-task-7-fix-7/git-diff-check.log` |
| In-process and shell PNG contract | PASS: exact 65-name set; every file codec-decodes at 780 × 1688; every IHDR is 8-bit RGBA; continuous numbering; 65 unique SHA-256 hashes; 0 unexpected files | `.omo/evidence/notarioph-task-7-fix-7/final-focused-export.log`, `final-audit-summary.txt`, `final-sha256.txt` |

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

Frame 45 uses two generated fictional, portrait-only demo WebPs inside the real remote/self video slots. The attorney portrait fills the dominant stage with `BoxFit.cover`; the user portrait fills the smaller self-view. Connected, Notary video, You, the secure header, and five controls are visible without overlap. Provenance is stored beside the test assets, which are not declared in pubspec and do not ship in the app binary. The other 64 frame hashes are unchanged from the fully inspected fix-6 pack, preserving frame 09 and all current production polish. Exact disposition is recorded in `.omo/evidence/notarioph-task-7-fix-7/visual-inspection.md`. Independent publication approval remains pending and is not claimed here.

## Delivery disposition

The exact delivery folder was deliberately not replaced. Therefore no prior PNG was removed, replacement irreversibility does not yet apply, and the current `notario screen/` contents must not be interpreted as this candidate. After independent controller visual approval, an atomic replacement may publish this exact candidate; that replacement will not be independently recoverable unless tracked or backed up.
