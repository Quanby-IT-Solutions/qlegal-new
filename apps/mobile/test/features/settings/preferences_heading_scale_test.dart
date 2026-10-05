import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';

/// NTF-19 row 22 (iOS) — the notification settings heading broke as "Notification" / "s"
/// at the largest text size, the same defect the notification centre heading had.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  Future<void> pumpScreen(WidgetTester tester, double scale) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        builder: (BuildContext context, Widget? child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(scale)),
          child: child!,
        ),
        home: Scaffold(
          body: NotificationPreferencesScreen(
            preferences: const NotificationPreferences(),
            onCategoryChanged: (NotificationCategory _, bool _) {},
            onQuietHoursChanged: (QuietHours? _) {},
            onOverrideChanged: (bool _) {},
            onBack: () {},
            onAllowNotifications: () {},
            onDeclineNotifications: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  for (final double scale in <double>[1, 2, 3.1]) {
    testWidgets('at ${scale}x the settings heading is one line', (
      WidgetTester tester,
    ) async {
      await pumpScreen(tester, scale);
      final Finder heading = find.descendant(
        of: find.byKey(const Key('settings-detail-header')),
        matching: find.text(l10n.setNotifications),
      );
      expect(heading, findsOneWidget);

      final int lines = tester
          .renderObject<RenderParagraph>(heading)
          .getBoxesForSelection(
            TextSelection(
              baseOffset: 0,
              extentOffset: l10n.setNotifications.length,
            ),
          )
          .map((TextBox b) => b.top)
          .toSet()
          .length;
      expect(lines, 1);
      expect(tester.getRect(heading).right, lessThanOrEqualTo(375));
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('NTF-22: at 3.1x no word in a category label breaks', (
    WidgetTester tester,
  ) async {
    await pumpScreen(tester, 3.1);
    final String label = NotificationCategory.document.labelOf(l10n);
    final Finder text = find.text(label);
    expect(text, findsOneWidget);
    final RenderParagraph paragraph = tester.renderObject<RenderParagraph>(
      text,
    );
    int start = 0;
    for (final String word in label.split(' ')) {
      final Set<double> tops = paragraph
          .getBoxesForSelection(
            TextSelection(baseOffset: start, extentOffset: start + word.length),
          )
          .map((TextBox b) => b.top)
          .toSet();
      expect(tops, hasLength(1), reason: '"$word" is broken across lines');
      start += word.length + 1;
    }
    expect(tester.takeException(), isNull);
  });
}
