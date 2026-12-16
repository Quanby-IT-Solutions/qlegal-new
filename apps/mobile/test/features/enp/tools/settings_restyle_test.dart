import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';

/// ENP phase p6: Settings, Profile, Notifications and Help use the grey grouping surface
/// (spec §1.1, §4.16) through [GuardedSoftCard] and [SettingsGroup].
void main() {
  Future<void> pump(WidgetTester tester, Widget child) => tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(body: child),
    ),
  );

  Color? fillOf(WidgetTester tester) {
    final Material m = tester.widget<Material>(
      find
          .descendant(
            of: find.byType(GuardedSoftCard),
            matching: find.byType(Material),
          )
          .first,
    );
    return m.color;
  }

  testWidgets(
    'a settings group is the grey #F3F3F3 card with hairline dividers',
    (WidgetTester tester) async {
      await pump(
        tester,
        const SettingsGroup(children: <Widget>[Text('One'), Text('Two')]),
      );
      expect(fillOf(tester), const Color(0xFFF3F3F3));
      final Divider d = tester.widget<Divider>(find.byType(Divider));
      expect(d.color, const Color(0xFFDCDCDC));
    },
  );

  testWidgets('a tinted card uses the active-row blue', (
    WidgetTester tester,
  ) async {
    await pump(
      tester,
      const GuardedSoftCard(tinted: true, child: Text('Unread')),
    );
    expect(fillOf(tester), const Color(0xFFE8F1FF));
  });

  testWidgets('a tappable card runs its action once for a burst of taps', (
    WidgetTester tester,
  ) async {
    int runs = 0;
    await pump(
      tester,
      GuardedSoftCard(
        semanticLabel: 'Open',
        onTap: () async {
          runs++;
          await Future<void>.delayed(const Duration(milliseconds: 200));
        },
        child: const Text('Open me'),
      ),
    );
    await tester.tap(find.text('Open me'));
    await tester.tap(find.text('Open me'));
    await tester.tap(find.text('Open me'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(runs, 1);
  });
}
