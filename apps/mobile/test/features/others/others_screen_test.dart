import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/others/presentation/screens/others_route.dart';

/// VD-26 — the Others tab: account card, grouped menu, separators inset to the label.
void main() {
  Future<void> pump(WidgetTester tester, {bool verified = true}) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: OthersScreen(
          name: 'Gener Vencent Delute',
          email: 'gener@example.test',
          isVerified: verified,
          textScale: AppTextScale.normal,
          locale: const Locale('en'),
          hapticEnabled: true,
          soundEnabled: false,
          onHapticChanged: (bool _) {},
          onSoundChanged: (bool _) {},
          onOpenProfile: () {},
          onAppearance: () {},
          onLanguage: null,
          onNotifications: () {},
          onDeleteAccount: () {},
          onHelp: () {},
          onContact: () {},
          onLegal: () {},
          onSignOut: () {},
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('sections and rows, in order', (WidgetTester tester) async {
    await pump(tester);
    final List<String> expected = <String>[
      'Others',
      'Gener Vencent Delute',
      'APPEARANCE',
      'Text size',
      'Appearance',
      'Language',
      'SOUNDS AND VIBRATION',
      'Vibration',
      'Sounds',
      'NOTIFICATIONS AND PRIVACY',
      'Notifications',
      'MFA',
      'Delete my account',
      'ABOUT US',
      'Terms and Privacy Notice',
      'Contact us',
      'Help me',
      'Sign out',
    ];
    final List<double> tops = <double>[
      for (final String label in expected)
        tester.getTopLeft(find.text(label).first).dy,
    ];
    for (int i = 1; i < tops.length; i++) {
      expect(
        tops[i],
        greaterThan(tops[i - 1]),
        reason: '${expected[i]} comes after ${expected[i - 1]}',
      );
    }
    expect(find.text('Normal'), findsOneWidget);
    expect(find.text('Light'), findsOneWidget);
    expect(find.text('English'), findsOneWidget);
    expect(find.byType(Switch), findsNWidgets(2));
  });

  testWidgets('the Verified chip shows only when verified', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    expect(find.byKey(const Key('others-verified-chip')), findsOneWidget);
    await pump(tester, verified: false);
    expect(find.byKey(const Key('others-verified-chip')), findsNothing);
  });

  testWidgets('each row has a separator starting where its label starts', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    final Finder dividers = find.byKey(const Key('others-divider'));
    expect(dividers, findsNWidgets(12));
    for (final String label in <String>[
      'Text size',
      'Vibration',
      'MFA',
      'Contact us',
      'Help me',
      'Sign out',
    ]) {
      final double labelLeft = tester.getTopLeft(find.text(label)).dx;
      final Iterable<double> lefts = tester
          .widgetList(dividers)
          .map((Widget w) => tester.getTopLeft(find.byWidget(w)).dx);
      expect(
        lefts.any((double dx) => (dx - labelLeft).abs() < 0.5),
        isTrue,
        reason: label,
      );
      expect(labelLeft, greaterThan(tester.getTopLeft(find.text('Others')).dx));
    }
  });
}
