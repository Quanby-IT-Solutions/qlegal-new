import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import 'set1_test_support.dart';

/// MQA-13 P (iOS walk, 2026-11-06, `1106-73`): Language lists English only, yet its
/// Settings row carried a chevron and opened a page with one choice under "You can change
/// it back any time". With one selectable language the row says which one it is and leads
/// nowhere.
void main() {
  late Set1TestHarness harness;
  setUp(() async => harness = await Set1TestHarness.create());

  testWidgets(
    'MQA13-P one language: the row names it, has no chevron, does nothing',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      expect(
        AppLocale.selectable,
        hasLength(1),
        reason: 'test assumes one language',
      );
      var opened = 0;
      await tester.pumpWidget(harness.settings(onLanguage: () => opened++));
      await tester.pumpAndSettle();

      final Finder row = find.byKey(const Key('settings-row-language'));
      await tester.ensureVisible(row);
      await tester.pumpAndSettle();
      expect(
        find.descendant(of: row, matching: find.text(l10n.localeNameEnglish)),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: row,
          matching: find.byWidgetPredicate(
            (Widget w) => w is QIcon && w.asset == QIcons.next,
          ),
        ),
        findsNothing,
      );
      await tester.tap(row);
      await tester.pumpAndSettle();
      expect(opened, 0);
    },
  );
}
