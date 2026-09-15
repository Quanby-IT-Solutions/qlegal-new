# Task 6 fix 1 evidence

- RED — first-frame density: `flutter test test/features/settings/notarioph_settings_redesign_test.dart --plain-name 'first viewport shows profile, display and feedback choices'`; failed because `settings-text-size-control` did not exist. Artifact: `red-first-viewport.log`.
- RED — controller behavior: `flutter test test/features/settings/notarioph_settings_redesign_test.dart --plain-name 'compact text-size control updates the existing controller'`; failed because `settings-text-size-control` did not exist. Artifact: `red-text-scale-behavior.log`.
- GREEN — focused suite: `flutter test test/features/settings test/features/ops test/core/shell --reporter compact`; 220 tests passed, 0 failed. Artifact: `focused-suite-green.log`.
- Analyzer: `flutter analyze`; `No issues found!`. Artifact: `analyzer.log`.
- Format: `dart format --output=none --set-exit-if-changed <8 Task 6 files>`; 8 files, 0 changed. Artifact: `format.log`.
- Geometry/render: the snapshot tests render exact 390 × 844 logical viewports at 100/150/200/310%. Manifest contains 44 PNGs; `file` reports all 44 as 780 × 1688 and 0 mismatches. Artifacts: `render-manifest.txt`, `render-dimensions.txt`, `render-sha256.txt`.
- Direct visual inspection: inspected `settings-normal@100.png` plus all eleven `@310.png` exports. Settings 100% shows the complete Display group, Feedback group heading, and full vibration row. The 310% initial viewports contain unclipped text at the left/top and represent scrollable, non-stitched phone frames.
- Production structure: `settings_screen.dart` is 278 lines. Extracted presentation files are 132 (`compact_text_size_control.dart`), 218 (`settings_group.dart`), and 127 (`settings_profile_summary.dart`) lines.
- Commit: `29d3a888 fix(mobile): compact settings first viewport`.
