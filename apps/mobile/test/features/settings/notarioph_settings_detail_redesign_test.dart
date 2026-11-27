import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/settings/presentation/screens/appearance_screen.dart';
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

  testWidgets('appearance honestly exposes only selected Light', (
    WidgetTester tester,
  ) async {
    final List<ThemeMode> selected = <ThemeMode>[];
    await pumpSettingsSurface(
      tester,
      AppearanceScreen(
        selected: ThemeMode.dark,
        onSelect: selected.add,
        onBack: () {},
      ),
    );

    expect(find.text('Match my device'), findsNothing);
    expect(find.text('Dark'), findsNothing);
    expect(find.text('Light'), findsOneWidget);
    expect(find.byType(QOptionTile), findsOneWidget);
    expect(find.bySemanticsLabel(RegExp(r'Light\. Selected')), findsOneWidget);

    await tester.tap(find.text('Light'));
    await tester.pump();
    expect(selected, <ThemeMode>[ThemeMode.light]);
  });

  testWidgets('appearance keeps its public back path at the top', (
    WidgetTester tester,
  ) async {
    int backs = 0;
    await pumpSettingsSurface(
      tester,
      AppearanceScreen(
        selected: ThemeMode.system,
        onSelect: (_) {},
        onBack: () => backs++,
      ),
    );

    final Finder back = find.byType(QBackControl);
    expect(back.hitTestable(), findsOneWidget);
    expect(tester.getTopLeft(back).dy, 24);
    await tester.tap(back);
    await tester.pump();
    expect(backs, 1);
  });

  testWidgets('appearance does not restore another detail scroll offset', (
    WidgetTester tester,
  ) async {
    await pumpSettingsSurface(
      tester,
      buildAppearance(),
      surfaceSize: shortPhoneViewport,
      textScale: 3.1,
    );
    final ScrollableState scroll = tester.state<ScrollableState>(
      find.descendant(
        of: find.byKey(const Key('settings-detail-scroll')),
        matching: find.byType(Scrollable),
      ),
    );
    scroll.position.jumpTo(scroll.position.maxScrollExtent);
    await tester.pump();

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    await pumpSettingsSurface(tester, buildAppearance());

    expect(tester.getTopLeft(find.byType(QBackControl)).dy, 24);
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
