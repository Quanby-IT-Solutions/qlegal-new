import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import 'notarioph_settings_test_support.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('appearance and language share an unclipped detail header', (
    WidgetTester tester,
  ) async {
    for (final Widget screen in <Widget>[buildAppearance(), buildLanguage()]) {
      await pumpSettingsSurface(tester, screen);
      final Rect header = tester.getRect(
        find.byKey(const Key('settings-detail-header')),
      );
      expect(header.left, 24);
      expect(header.top, greaterThanOrEqualTo(48));
      expect(header.right, lessThanOrEqualTo(366));
      expect(find.byKey(const Key('settings-detail-scroll')), findsOneWidget);
      expect(tester.takeException(), isNull);
    }
  });

  testWidgets('detail choices use QOptionTile row anatomy', (
    WidgetTester tester,
  ) async {
    await pumpSettingsSurface(tester, buildLanguage());

    expect(
      find.byType(QOptionTile),
      findsNWidgets(AppLocale.selectable.length),
    );
    final Rect first = tester.getRect(find.byType(QOptionTile).first);
    expect(first.left, 24);
    expect(first.right, 366);
    expect(first.height, greaterThanOrEqualTo(48));
    expect(find.byKey(const Key('language-options-group')), findsOneWidget);
  });

  testWidgets('appearance choices survive 100/150/200/310%', (
    WidgetTester tester,
  ) async {
    await verifySettingsViewport(
      tester,
      name: 'task-6/appearance',
      builder: (_) => buildAppearance(),
    );
  });

  testWidgets('language pseudo-localisation is a complete viewport', (
    WidgetTester tester,
  ) async {
    await verifySettingsViewport(
      tester,
      name: 'task-6/language',
      pseudo: true,
      builder: (_) => buildLanguage(),
    );
  });
}
