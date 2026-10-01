import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/help/data/support_messages.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';

import '../../support/evidence.dart';

/// NTF-5 — a support reply in the notification centre, now drawn as a message (chat icon),
/// captured as a phone screen (`build/evidence/ntf-5/`).
void main() {
  String? evidenceFamily;
  const Key captureKey = Key('ntf5-capture');

  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  Widget centre(BuildContext _) => NotificationCentreScreen(
    inbox: NotificationInbox(<AppNotification>[
      supportReplyNotification(
        SupportConversation(
          id: 'c1',
          unreadCount: 1,
          lastMessageAt: DateTime(2026, 10, 1, 9, 30),
        ),
        title: 'New message from Atty. Reyes',
      ),
    ]),
    now: DateTime(2026, 10, 1, 12),
    onOpen: (AppNotification _) {},
    onMarkAllRead: () {},
  );

  final Map<String, WidgetBuilder> surfaces = <String, WidgetBuilder>{
    'centre': centre,
  };

  for (final MapEntry<String, WidgetBuilder> surface in surfaces.entries) {
    for (final double scale in <double>[1.0, 2.0]) {
      testWidgets(
        '${surface.key}: phone screen at ${(scale * 100).round()}%, ',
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

          expect(tester.takeException(), isNull);
          await captureEvidence(
            tester,
            captureKey,
            'ntf-5/${surface.key}@${(scale * 100).round()}',
          );
        },
      );
    }
  }
}
