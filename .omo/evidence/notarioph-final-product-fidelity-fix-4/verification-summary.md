# Round 4 verification summary

Committed result: `04c89b4a` (`fix(mobile): clarify identity assurance continuation`).

| Criterion | Invocation | Binary observable | Artifact |
|---|---|---|---|
| Regression RED | Focused identity geometry test before production change | Missing `identity-intro-assurance-heading`; failed | `red-focused.log` |
| Measured root cause | Temporary public render-geometry probe | FilledButton y=700–756; first assurance icon y=732–752, an overlap | `debug-rectangles.log` |
| Focused GREEN | `flutter test test/features/onboarding/identity_intro_consent_geometry_test.dart test/features/onboarding/identity_intro_screen_test.dart` | 20/20 passed | `green-focused-final.log` |
| Onboarding regression | `flutter test test/features/onboarding` | 340/340 passed | `onboarding.log` |
| Tablet width guard | `flutter test test/core/theme/wn242_tablet_width_test.dart` | 7/7 passed | `wn242.log` |
| Complete Flutter suite | `flutter test` | 2455/2455 passed | `full-flutter-test.log` |
| Static analysis | `flutter analyze` | No issues found | `flutter-analyze.log` |
| Fail-closed reference export | Exact English 2x screen-pack command | 1/1 passed; 65 PNGs | `screen-pack-final.log` |
| Visual acceptance | Original-detail inspection of frames 07 and 64 | Heading visible; no clipped green assurance icon | `visual-inspection.md`, `frame07-original.png`, `frame64-original.png` |
| Formatting/diff | `dart format --output=none --set-exit-if-changed ...`; `git diff --check` | zero changes; zero errors | `final-gates.log` |
| Pure LOC | nonblank/non-line-comment count | production 250; test 135 | `final-gates.log` |
