import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';

/// MQA-9 (PAL-184), 2026-10-29: the pushed settings screens end under the help pill.
///
/// Walked on the emulator at 375x667 and 200% text: Notifications preferences with quiet
/// hours on, scrolled to the end, the Get help pill covered the last switch ("Let urgent
/// session alerts through"), and the page could not scroll it clear. Settings itself was fixed
/// on 10/27 (MQA-2 F4) by making the bottom inset the scroll view's end padding; the six
/// screens it pushes kept `SafeArea(bottom: false)` with no inset, from when Settings was a
/// tab and no pill was drawn.
void main() {
  testWidgets('at 200% the last switch stops clear of the bottom inset', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(375, 667));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    const double inset = 120;

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        builder: (BuildContext context, Widget? child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(
            padding: const EdgeInsets.only(bottom: inset),
            textScaler: const TextScaler.linear(2),
          ),
          child: child!,
        ),
        home: Scaffold(
          body: NotificationPreferencesScreen(
            preferences: const NotificationPreferences(
              quietHours: QuietHours.nightly,
            ),
            onCategoryChanged: (NotificationCategory _, bool _) {},
            onQuietHoursChanged: (QuietHours? _) {},
            onOverrideChanged: (bool _) {},
            onBack: () {},
          ),
        ),
      ),
    );
    await tester.pump();

    await tester.drag(
      find.byType(SingleChildScrollView).first,
      const Offset(0, -4000),
    );
    await tester.pumpAndSettle();

    final Finder lastSwitch = find.byType(Switch).last;
    expect(tester.getRect(lastSwitch).bottom, lessThanOrEqualTo(667 - inset));
  });

  testWidgets(
    'at 200% the quiet-hours cards keep their text off the card edge',
    (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(375, 667));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(2)),
            child: child!,
          ),
          home: Scaffold(
            body: NotificationPreferencesScreen(
              preferences: const NotificationPreferences(
                quietHours: QuietHours.nightly,
              ),
              onCategoryChanged: (NotificationCategory _, bool _) {},
              onQuietHoursChanged: (QuietHours? _) {},
              onOverrideChanged: (bool _) {},
              onBack: () {},
            ),
          ),
        ),
      );
      await tester.pump();

      for (final (String key, String title) in <(String, String)>[
        ('notification-quiet-hours-group', l10n.notQuietHours),
        (
          'notification-quiet-hours-override-group',
          l10n.notQuietHoursOverrideLabel,
        ),
      ]) {
        final Finder card = find.byKey(Key(key));
        final Finder text = find.descendant(
          of: card,
          matching: find.textContaining(title.split(' ').first),
        );
        expect(
          tester.getRect(text.first).left - tester.getRect(card).left,
          greaterThanOrEqualTo(16),
          reason: key,
        );
      }
    },
  );
}
