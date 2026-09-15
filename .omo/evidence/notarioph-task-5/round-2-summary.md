# Task 5 fix round 2 evidence

Commit: `d1b5a1f1`

## Exact-frame contract

- Scenario: decode every one of the 59 Task 5 PNGs immediately after capture and compare its physical size with 780x1688, corresponding to the required 390x844 logical surface at 2x.
- RED invocation: `flutter test test/features/session/vid1_test.dart --plain-name 'and at +40% message length'` before supplying the pseudo-lobby surface.
- RED observable: pseudo lobby was 750x1334 instead of 780x1688.
- RED artifact: `red-round-2-frame-contract.log`.
- GREEN invocation: `flutter test test/features/session test/features/delivery` after every snapshot/custom capture supplied or retained the exact Task 5 surface and invoked the decode contract.
- GREEN observable: 364 tests passed; the fresh manifest contains 59 frames and zero dimension mismatches.
- GREEN artifacts: `green-round-2-final.log`, `render-dimensions-round-2.txt`, `render-sha256-round-2.txt`, and `renders-round-2/`.

## Live-session extraction

- Scenario: preserve public screen API, protected surface, provider media children, phase transitions, controls, chat/signing overlays, screen-share semantics, analytics, and callbacks while extracting presentation composition.
- Structure: `notarial_session_screen.dart` is 198 lines; `session_live_view.dart` is 223; `session_live_stage.dart` is 274; `session_live_controls.dart` is 196.
- Test invocation: `flutter test test/features/session test/features/delivery`.
- Observable: all 364 scenarios pass, including VID2's 52 focused behavioral scenarios and 100/150/200/310 geometry checks.
- Analyzer invocation: targeted `flutter analyze` over 10 Task 5 production files and 4 Task 5 test/contract files.
- Analyzer observable: 14 items, no issues.
- Artifacts: `green-round-2-final.log` and `analyzer-round-2-final.log`.

## Direct render inspection

- Lobby: `renders-round-2/vid-1/lobby-last-readiness@100-scrolled.png` shows the final Identity row and confirmations above pinned Join/Reschedule actions.
- Live: `renders-round-2/vid-2/connected@100.png` shows a dominant video region and five labelled controls.
- Ended: `renders-round-2/vid-2/ended@100.png` shows signed/preparing checklist rows with Continue reachable.
- Delivery: `renders-round-2/del-1/notarized-document-pseudo@100.png` is a real pseudo-localized/offline 780x1688 frame.
