import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';

import '../../support/evidence.dart';

/// NTF-4 — the blocked notice on both screens, captured as a phone screen scrolled to it
/// (`build/evidence/ntf-4/`). Layout at every scale is `blocked_notice_test.dart`'s.
void main() {
  String? evidenceFamily;
  const Key captureKey = Key('ntf4-capture');

  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  Widget preferences(BuildContext _) => NotificationPreferencesScreen(
    preferences: const NotificationPreferences(),
    onCategoryChanged: (NotificationCategory _, bool _) {},
    onQuietHoursChanged: (QuietHours? _) {},
    onOverrideChanged: (bool _) {},
    onBack: () {},
    onOpenNotificationSettings: () {},
  );

  Widget centre(BuildContext _) => NotificationCentreScreen(
    inbox: NotificationInbox.empty,
    now: DateTime(2026, 10, 1),
    onOpen: (AppNotification _) {},
    onMarkAllRead: () {},
    onOpenNotificationSettings: () {},
  );

  final Map<String, WidgetBuilder> surfaces = <String, WidgetBuilder>{
    'centre': centre,
    'preferences': preferences,
  };

  for (final MapEntry<String, WidgetBuilder> surface in surfaces.entries) {
    for (final double scale in <double>[1.0, 2.0]) {
      testWidgets(
        '${surface.key}: phone screen at ${(scale * 100).round()}%, scrolled to the notice',
        (WidgetTester tester) async {
          tester.view.physicalSize = const Size(750, 1334);
          tester.view.devicePixelRatio = 2;
          addTearDown(tester.view.reset);

          await tester.pumpWidget(
            MaterialApp(
              debugShowCheckedModeBanner: false,
              theme: AppTheme.light(fontFamily: evidenceFamily),
              locale: AppLocale.english,
              localizationsDelegates: AppL10n.localizationsDelegates,
              supportedLocales: AppLocale.supported,
              builder: (BuildContext context, Widget? child) => MediaQuery(
                data: MediaQuery.of(
                  context,
                ).copyWith(textScaler: TextScaler.linear(scale)),
                child: child!,
              ),
              home: RepaintBoundary(
                key: captureKey,
                child: Scaffold(body: Builder(builder: surface.value)),
              ),
            ),
          );
          await tester.pumpAndSettle();
          await tester.ensureVisible(
            find.byKey(const Key('notifications-blocked-notice')),
          );
          await tester.pumpAndSettle();

          expect(tester.takeException(), isNull);
          await captureEvidence(
            tester,
            captureKey,
            'ntf-4/${surface.key}@${(scale * 100).round()}',
          );
        },
      );
    }
  }
}
