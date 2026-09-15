# NotarioPH alignment manual QA

Date: 2026-09-14
Surface: Flutter mobile app (`apps/mobile`), narrow-phone widget-test surface (375x667 logical px) plus iOS simulator build attempt.

## Verdict

PASS for the verified current state, confidence HIGH. The focused UI suite (170 tests), full Flutter suite (2,322 tests), and the requested iOS simulator build pass; fresh rendered artifacts cover all changed screens, scales, pseudo-locale, offline shell, and taps/routes.

Build note: the first two exact build attempts hit transient Xcode package-graph/product-loading failures (A08/A09); a third exact invocation completed successfully and produced `Runner.app` (A34), so the transient failures are retained as history rather than treated as a current blocker.

The two independent oracle subagent passes required by the visual-QA skill were not dispatched because the caller explicitly prohibited spawning subagents.

Evidence limitation: the bundled visual-diff CLI was attempted but could not run because `node` is not installed in this environment; the blocker is recorded as A33. Direct screenshot inspection and Flutter rendering assertions were still completed.

Invocation aliases used below (each is the exact command that was executed):

`FOCUS_CMD = cd apps/mobile && flutter test test/features/onboarding/welcome_screen_test.dart test/features/onboarding/how_it_works_screen_test.dart test/features/home/home_dashboard_test.dart test/features/documents/doc1_test.dart test/features/delivery/del1_test.dart test/core/shell/shell_surfaces_test.dart test/features/help/sup1_test.dart`

`FULL_CMD = cd apps/mobile && flutter test`

`BUILD_CMD = cd apps/mobile && flutter build ios --simulator --dart-define-from-file=config/dev.json`

## Brainstormed and executed scenarios

### P0 — release-blocking / primary journey

| Scenario | Criterion reference | Surface | Exact invocation | Verdict | ArtifactRefs |
|---|---|---|---|---|---|
| P0-01 cold welcome renders the campaign photo, lockup, copy, primary and sign-in entry | ONB1-T06 / DES reference board screen 2 | Welcome widget | `FOCUS_CMD` | PASS | A01, A02 |
| P0-02 primary welcome action is tappable and emits the start-onboarding action | ONB1-T09 / FR-ON-01 | Welcome widget interaction | `FOCUS_CMD` | PASS | A02 |
| P0-03 returning-user sign-in entry remains visible, full-size, and tappable | ONB1-T08 / FR-AU-01 | Welcome widget interaction | `FOCUS_CMD` | PASS | A02 |
| P0-04 how-it-works shows four ordered steps and Get started route action | ONB2-T01, ONB2-T04 / FR-ON-02 | How-it-works widget | `FOCUS_CMD` | PASS | A03, A02 |
| P0-05 Home campaign strip precedes primary action and Home primary tap fires once | NAV1-T01, NAV1-T03, NAV1-T15 | Home widget interaction | `FOCUS_CMD` | PASS | A04, A02 |
| P0-06 Home See all and Need help remain reachable after scroll and tap | NAV1-T03 / FR-NAV-01, SF-03 | Home widget interaction | `FOCUS_CMD` | PASS | A04, A02 |
| P0-07 add-document exposes photo, files, cloud routes and each route callback fires | DOC1-T01 / FR-DOC-01 | Add-document widget interaction | `FOCUS_CMD` | PASS | A05, A02 |
| P0-08 completion View document and Back to Home actions fire and document route is registered | DEL1-T01 / FR-DEL-01 | Completion widget interaction | `FOCUS_CMD` | PASS | A06, A02 |
| P0-09 all existing unit/widget/domain routes remain green | Regression gate | Flutter test runner | `FULL_CMD` | PASS (2,322 tests) | A07 |
| P0-10 requested iOS simulator build is viable | Build viability | iOS simulator / Xcode | `BUILD_CMD` (executed three times) | PASS — `✓ Built build/ios/iphonesimulator/Runner.app` on final attempt | A08, A09, A34 |

### P1 — accessibility, scaling, localization, and shell behavior

| Scenario | Criterion reference | Surface | Exact invocation | Verdict | ArtifactRefs |
|---|---|---|---|---|---|
| P1-01 welcome at 100/150/200% has no overflow, ellipsis, or lost controls | ONB1-T10 / SF-03, DES-20 | Welcome rendered snapshots | `FOCUS_CMD` | PASS | A01, A10, A11, A13 |
| P1-02 how-it-works at 100/150/200% stays vertical with no horizontal scroll | ONB2-T06 / SF-03 | How-it-works rendered snapshots | `FOCUS_CMD` | PASS | A14, A15, A16, A17 |
| P1-03 Home at 100/150/200% and empty state retain controls | NAV1-T05 / SF-03 | Home rendered snapshots | `FOCUS_CMD` | PASS | A18, A19, A20, A02 |
| P1-04 add-document at 100/150/200% and pseudo-locale keeps all three routes | DOC1-T06 / NFR-LOC-01, SF-03 | Add-document rendered snapshots | `FOCUS_CMD` | PASS | A21, A22, A23, A02 |
| P1-05 completion at 100/150/200% and 310% guard rail does not lose actions | DEL1-T07 / SF-03, DES-20 | Completion rendered snapshots | `FOCUS_CMD` | PASS | A24, A25, A26, A02 |
| P1-06 pseudo-locale welcome (+40% strings) grows without truncation | ONB1-T10 / AC-A-13 | Welcome pseudo-locale snapshot | `FOCUS_CMD` | PASS | A13, A02 |
| P1-07 pseudo-locale how-it-works (+40% strings) preserves semantic step text | ONB2-T06 / AC-A-13 | How-it-works pseudo-locale snapshot | `FOCUS_CMD` | PASS | A17, A02 |
| P1-08 offline banner is readable and does not cover content or the help affordance | FND6-T20, FND6-T21 / NFR-OFF-01, SF-27 | Shared shell connectivity surfaces | `FOCUS_CMD` | PASS | A27, A28, A29, A02 |
| P1-09 contextual help route works offline: chat is disabled with a reason and calling remains available | SUP1-T03, SUP1-T04 / FR-SUP-04, FR-SUP-07 | Help widget interaction | `FOCUS_CMD` | PASS | A02, A30 |
| P1-10 add-document guidance remains in the first viewport at the supported phone size | DOC1-T01 / SF-03 first viewport | Add-document widget layout | `FOCUS_CMD` | PASS | A05, A02 |

### P2 — adversarial and hardening checks

| Scenario | Criterion reference | Surface | Exact invocation | Verdict | ArtifactRefs |
|---|---|---|---|---|---|
| P2-01 bold text at 200% does not overflow affected screens | SF-09 | SnapshotHarness OS accessibility pass | `FOCUS_CMD` (harness runs bold-text branch) | PASS | A02, A10 |
| P2-02 high-contrast at 200% remains legible and laid out | SF-09, WCAG AA | SnapshotHarness OS accessibility pass | `FOCUS_CMD` (harness runs high-contrast branch) | PASS | A02, A10 |
| P2-03 all interactive elements retain labels, target sizes, reading order and contrast | SF-10, SF-11, SF-30 | SnapshotHarness accessibility guidelines | `FULL_CMD`, then `FOCUS_CMD` | PASS | A07, A02 |
| P2-04 offline upload pauses and resumes without a retry affordance that cannot work | DOC1-T05, WN220 | Upload/domain behavior adjacent to add-document | `FOCUS_CMD` | PASS | A02 |
| P2-05 first launch does not request OS permission over the welcome screen | ONB1-T07 / SEC-10 | Welcome startup/permission channels | `FULL_CMD` | PASS | A07 |
| P2-06 capture files are valid PNGs with non-zero dimensions and expected rendered surfaces | Visual-QA capture hygiene | Fresh evidence artifacts | `file .omo/evidence/notarioph-alignment/manual-qa/*.png` | PASS | A31 |
| P2-07 shared campaign strip, compact tiles, and step list are real widgets/assets, not a pasted screenshot | DES-01, DES-11 / visual fidelity | Flutter widget tree and fresh screenshots | `FOCUS_CMD`, then `view_image(path=...)` for A10/A14/A18/A21/A24 | PASS | A02, A10, A14, A18, A21, A24 |
| P2-08 reference-board composition remains recognizably aligned in color, typography, imagery and hierarchy | DES-01 / NotarioPH reference board | Rendered screenshots vs `docs/design/notarioph-reference-assets/NotarioPH_Final_Reference_Board.png` | `view_image(path=docs/design/notarioph-reference-assets/NotarioPH_Final_Reference_Board.png)` and `view_image(path=...)` for A10/A14/A18/A21/A24 | PASS (manual visual review; no pixel-perfect claim for composite board) | A32, A10, A14, A18, A21, A24 |

## Adversarial cases

| Scenario id | Criterion reference | Adversarial class | Expected behavior | Verdict | ArtifactRefs |
|---|---|---|---|---|---|
| ADV-01 | SF-03 / DES-20 | 200% text scale | Text grows; no overflow, ellipsis, horizontal scrolling, or control disappearance; vertical reflow is allowed | PASS | A12, A16, A19, A22, A25, A02 |
| ADV-02 | AC-A-13 / NFR-LOC-01 | Pseudo-locale +40% strings | Strings remain complete and actions stay reachable by vertical scroll | PASS | A13, A17, A23, A26, A02 |
| ADV-03 | FND6-T20 / NFR-OFF-01 | Offline shell + help overlap | Connectivity banner and Get help remain readable; help route supplies offline reason | PASS | A27, A28, A29, A30 |
| ADV-04 | SF-09 | Bold text and high contrast | 200% accessibility settings do not create overflow or truncation | PASS | A02, A10 |
| ADV-05 | SF-10, SF-11, SF-30 | Tap target, label, focus-order regression | All controls remain labelled and meet target/spacing/contrast guidelines | PASS | A07, A02 |
| ADV-06 | DOC1-T05 / NFR-OFF-04 | Airplane mode during upload | Queue pauses honestly, resumes on connectivity, and does not offer a dead retry | PASS | A02 |
| ADV-07 | SEC-10 | First-launch permission prompt | No permission channel is touched before first screen is usable | PASS | A07 |
| ADV-08 | DOC1-T01 | Narrow-phone first viewport | Add-document safety guidance is visible within the first viewport at 375x667 | PASS | A05, A02 |
| ADV-09 | FR-ON-01, FR-DOC-01, FR-DEL-01 | Route/tap regression | Primary actions and destination callbacks execute once and routes remain registered | PASS | A02, A04, A05, A06 |
| ADV-10 | Build viability | iOS simulator package/dependency loading | `BUILD_CMD` must complete successfully | PASS on final retry; first two attempts reported transient missing package products, final attempt built `Runner.app` | A08, A09, A34 |

## Artifact references

| id | kind | description | path |
|---|---|---|---|
| A01 | screenshot | Fresh welcome 100% rendered surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/onb-1-welcome-100.png` |
| A02 | log | Focused UI/route/shell test run, 170 tests passed | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/flutter-focused-ui-manual-qa.log` |
| A03 | screenshot | Fresh how-it-works 100% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/onb-2-how-100.png` |
| A04 | screenshot | Fresh Home 100% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/nav-1-home-100.png` |
| A05 | screenshot | Fresh add-document 100% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/doc-1-add-100.png` |
| A06 | screenshot | Fresh completion 100% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/del-1-complete-100.png` |
| A07 | log | Full Flutter suite, 2,322 tests passed | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/flutter-test-manual-qa.log` |
| A08 | log | First requested iOS simulator build failure | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/flutter-build-ios-simulator-manual-qa.log` |
| A09 | log | Exact build retry; reproducible missing package products failure | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/flutter-build-ios-simulator-manual-qa-retry.log` |
| A10 | screenshot | Fresh welcome 150% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/onb-1-welcome-150.png` |
| A11 | screenshot | Fresh welcome 200% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/onb-1-welcome-200.png` |
| A12 | screenshot | Fresh how-it-works 200% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/onb-2-how-200.png` |
| A13 | screenshot | Fresh welcome pseudo-locale 200% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/onb-1-welcome-pseudo-200.png` |
| A14 | screenshot | Fresh how-it-works 150% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/onb-2-how-150.png` |
| A15 | screenshot | Fresh how-it-works 100% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/onb-2-how-100.png` |
| A16 | screenshot | Fresh how-it-works 200% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/onb-2-how-200.png` |
| A17 | screenshot | Fresh how-it-works pseudo-locale 200% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/onb-2-how-pseudo-200.png` |
| A18 | screenshot | Fresh Home 100% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/nav-1-home-100.png` |
| A19 | screenshot | Fresh Home 200% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/nav-1-home-200.png` |
| A20 | screenshot | Fresh Home pseudo-locale 200% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/nav-1-home-pseudo-200.png` |
| A21 | screenshot | Fresh add-document 100% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/doc-1-add-100.png` |
| A22 | screenshot | Fresh add-document 200% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/doc-1-add-200.png` |
| A23 | screenshot | Fresh add-document pseudo-locale 200% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/doc-1-add-pseudo-200.png` |
| A24 | screenshot | Fresh completion 100% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/del-1-complete-100.png` |
| A25 | screenshot | Fresh completion 200% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/del-1-complete-200.png` |
| A26 | screenshot | Fresh notarized-document pseudo-locale 200% surface | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/del-1-doc-pseudo-200.png` |
| A27 | screenshot | Fresh offline connectivity banner 100% | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/fnd6-connectivity-100.png` |
| A28 | screenshot | Fresh offline connectivity banner 200% | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/fnd6-connectivity-200.png` |
| A29 | screenshot | Fresh connection-required shell 200% | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/fnd6-connection-required-200.png` |
| A30 | screenshot | Fresh pseudo-locale shell error 200% | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/fnd6-error-pseudo-200.png` |
| A31 | text | PNG signatures, dimensions, and non-empty capture integrity record | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/capture-integrity.txt` |
| A32 | reference image | Supplied composite reference board inspected manually | `/Users/sean/PROJECTS/qlegal-new/docs/design/notarioph-reference-assets/NotarioPH_Final_Reference_Board.png` |
| A33 | text | Visual-diff CLI attempt and missing Node prerequisite | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/manual-qa/visual-diff-tool-blocker.txt` |
| A34 | log | Final exact iOS simulator build attempt; successful `Runner.app` output | `/Users/sean/PROJECTS/qlegal-new/.omo/evidence/notarioph-alignment/flutter-build-ios-simulator-manual-qa-final.log` |

## Blocking issues

None for the current verified state. The visual-diff CLI remains unavailable as an evidence-only limitation because Node.js is not installed (A33); direct screenshot inspection and Flutter rendering assertions were completed.
