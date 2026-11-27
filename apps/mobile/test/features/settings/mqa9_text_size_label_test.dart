import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';

import 'set1_test_support.dart';

/// MQA-9 (PAL-184): the Text size row's spoken label read "...everywhere in the
/// app.. Normal", because the row added a full stop after a description that
/// already ends with one.
void main() {
  late Set1TestHarness harness;

  setUp(() async => harness = await Set1TestHarness.create());

  testWidgets('MQA9-T04 — the Text size label has no doubled full stop', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    await tester.pumpWidget(harness.settings());
    await tester.pump();
    final AppL10n l10n = AppL10n.of(
      tester.element(find.byType(SettingsScreen)),
    );

    // The row's own node: excludeSemantics folds the title, description and
    // step into one label, which is what a screen reader speaks.
    final String spoken = tester
        .getSemantics(find.byKey(const Key('settings-text-size-control')))
        .getSemanticsData()
        .label;

    expect(spoken, contains(l10n.textSizeDescription));
    expect(spoken, isNot(contains('..')));
    semantics.dispose();
  });
}
