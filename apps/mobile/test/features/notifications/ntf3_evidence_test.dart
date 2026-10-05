import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/widgets/request_sent_screen.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';

import '../../support/evidence.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// NTF-3 — the two surfaces that gained a pre-prompt, checked at every contractual scale
/// and captured as a phone screen scrolled to the prompt (`build/evidence/ntf-3/`).
void main() {
  String? evidenceFamily;
  const Key captureKey = Key('ntf3-capture');

  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  Widget preferences(BuildContext _) => NotificationPreferencesScreen(
    preferences: const NotificationPreferences(),
    onCategoryChanged: (NotificationCategory _, bool _) {},
    onQuietHoursChanged: (QuietHours? _) {},
    onOverrideChanged: (bool _) {},
    onBack: () {},
    prePromptCategory: NotificationCategory.session,
  );

  Widget requestSent(BuildContext _) => RequestSentScreen(
    request: const SubmittedRequest(
      id: 'request-1',
      reference: 'NPH-2026-1001-001',
    ),
    onDone: () {},
    askForNotifications: true,
  );

  final Map<String, (WidgetBuilder, PermissionMoment)> surfaces =
      <String, (WidgetBuilder, PermissionMoment)>{
        'preferences': (preferences, PermissionMoment.preferenceEnabled),
        'request-sent': (requestSent, PermissionMoment.requestSubmitted),
      };

  for (final MapEntry<String, (WidgetBuilder, PermissionMoment)> surface
      in surfaces.entries) {
    testWidgets('${surface.key}: the prompt survives every scale', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'ntf-3/${surface.key}-layout',
        builder: surface.value.$1,
        chrome: PumpChrome.bare,
        fontFamily: evidenceFamily,
        capture: false,
      );
    });

    for (final double scale in <double>[1.0, 2.0]) {
      testWidgets(
        '${surface.key}: phone screen at ${(scale * 100).round()}%, scrolled to the prompt',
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
                child: Scaffold(body: Builder(builder: surface.value.$1)),
              ),
            ),
          );
          await tester.pumpAndSettle();
          final Finder prompt = find.byWidgetPredicate(
            (Widget w) =>
                w.key == const Key('notification-preferences-pre-prompt') ||
                w.key == const Key('request-sent-pre-prompt'),
          );
          await tester.ensureVisible(prompt);
          await tester.pumpAndSettle();

          expect(tester.takeException(), isNull);
          await captureEvidence(
            tester,
            captureKey,
            'ntf-3/${surface.key}@${(scale * 100).round()}',
          );
        },
      );
    }
  }
}
