# Task 5 integration fix round 3

Commit: `2b62389f`

## Frame 46 — review and sign

- Reproduction: original pack frame 46 exposed only the upper edge of the lower `I'll sign later` control.
- RED: `flutter test test/features/session/vid2_test.dart --plain-name 'review continuation frames the next control and every scale can tap it'` failed because `review-sign-continuation` did not exist (`red-round-3-review-continuation.log`).
- GREEN observable: at 390x844/100%, the noninteractive localized continuation cue is fully inside the viewport and `review-sign-later` starts wholly after it/below the fold. At 375x667 and 100/150/200/310%, the real `OutlinedButton` is scrolled into view, hit-testable, tapped, and increments its callback exactly once without a warning.
- Capture: `captures-20260915T-round3-2b62389f/46-session-review-and-sign-final.png`.

## Frame 49 — notarized document

- Reproduction: original pack frame 49 began the verification card at the lower viewport edge.
- RED: `flutter test test/features/delivery/del1_test.dart --plain-name 'verification continuation is intentional and every action remains tappable'` failed because `document-verification-continuation` did not exist (`red-round-3-delivery-continuation.log`).
- GREEN observable: at 390x844/100%, the cue is fully visible and `document-verification-section` starts wholly below the fold. At 375x667 and 100/150/200/310%, the real Copy code, Check it now, Download, and Share `OutlinedButton` surfaces are each scrolled into view, hit-testable, tapped, and increment their callbacks exactly once without warnings.
- Capture: `captures-20260915T-round3-2b62389f/49-delivery-notarized-document-final.png`.

## Verification

- Full Task 5 invocation: `flutter test test/features/session test/features/delivery`.
- Observable: 366 tests passed, zero failed (`green-round-3-final.log`).
- Analyzer invocation: targeted `flutter analyze` over the five touched production files and two tests.
- Observable: seven items, no issues (`analyzer-round-3-final.log`).
- Screen-pack invocation: `NOTARIO_SCREEN_PACK_DIR=.../captures-20260915T-round3-2b62389f flutter test test/design/notario_reference_screen_pack_test.dart`.
- Observable: five tests passed; 65 PNGs; zero files differ from 780x1688 RGBA (`screen-pack-round-3-2b62389f.log`, pack `dimensions.txt`, and `manifest.sha256`).
- Direct inspection: new frames 46 and 49 at original detail, plus Task 5 review/delivery 100%, 200%, and 310% renders.
- Pure LOC: review/sign screen 181; notarized-document screen 231; continuation cue 41; details 75; verification 144.
