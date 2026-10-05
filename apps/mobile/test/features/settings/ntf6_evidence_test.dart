import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';

import '../../support/evidence.dart';

/// NTF-6 — every state the quiet-hours section can now show, captured as a phone screen
/// (`build/evidence/ntf-6/`).
void main() {
  String? evidenceFamily;
  const Key captureKey = Key('ntf6-capture');
  const Key times = Key('notification-quiet-hours-times');

  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  Widget editable(NotificationPreferences initial) {
    NotificationPreferences current = initial;
    return StatefulBuilder(
      builder: (BuildContext context, StateSetter setState) =>
          NotificationPreferencesScreen(
            preferences: current,
            onCategoryChanged: (NotificationCategory _, bool _) {},
            onOverrideChanged: (bool _) {},
            onBack: () {},
            onQuietHoursChanged: (QuietHours? quiet) => setState(
              () => current = quiet == null
                  ? current.copyWith(clearQuietHours: true)
                  : current.copyWith(quietHours: quiet),
            ),
          ),
    );
  }

  Future<void> openPicker(WidgetTester tester, String row) async {
    await tester.ensureVisible(
      find.byKey(Key('notification-quiet-hours-$row')),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(Key('notification-quiet-hours-$row')));
    await tester.pumpAndSettle();
  }

  Future<void> enterTime(
    WidgetTester tester, {
    required int hour,
    required int minute,
    required bool pm,
  }) async {
    final Finder dialog = find.byType(Dialog);
    await tester.tap(find.byIcon(Icons.keyboard_outlined));
    await tester.pumpAndSettle();
    final Finder fields = find.descendant(
      of: dialog,
      matching: find.byType(TextField),
    );
    await tester.enterText(fields.at(0), '$hour');
    await tester.enterText(fields.at(1), minute.toString().padLeft(2, '0'));
    await tester.tap(
      find.descendant(of: dialog, matching: find.text(pm ? 'PM' : 'AM')),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.descendant(of: dialog, matching: find.text('OK')));
    await tester.pumpAndSettle();
  }

  final List<
    (
      String name,
      NotificationPreferences initial,
      double scale,
      Future<void> Function(WidgetTester tester)? act,
    )
  >
  states =
      <
        (
          String,
          NotificationPreferences,
          double,
          Future<void> Function(WidgetTester)?,
        )
      >[
        (
          '01-ac1-quiet-hours-off-no-sentence',
          const NotificationPreferences(),
          1,
          null,
        ),
        (
          '02-ac2-quiet-hours-on-default-9pm-7am',
          const NotificationPreferences(quietHours: QuietHours.nightly),
          1,
          (WidgetTester tester) async {
            await tester.ensureVisible(find.byKey(times));
            await tester.pumpAndSettle();
          },
        ),
        (
          '03-ac3-time-picker-12-hour',
          const NotificationPreferences(quietHours: QuietHours.nightly),
          1,
          (WidgetTester tester) => openPicker(tester, 'from'),
        ),
        (
          '04-ac3-edited-10pm-to-6am-crosses-midnight',
          const NotificationPreferences(quietHours: QuietHours.nightly),
          1,
          (WidgetTester tester) async {
            await openPicker(tester, 'from');
            await enterTime(tester, hour: 10, minute: 0, pm: true);
            await openPicker(tester, 'to');
            await enterTime(tester, hour: 6, minute: 0, pm: false);
          },
        ),
        (
          '05-ac4-same-time-refused',
          const NotificationPreferences(quietHours: QuietHours.nightly),
          1,
          (WidgetTester tester) async {
            await openPicker(tester, 'to');
            await enterTime(tester, hour: 9, minute: 0, pm: true);
          },
        ),
        for (final double scale in <double>[1.5, 2, 3.1])
          (
            '06-ac5-time-rows',
            const NotificationPreferences(quietHours: QuietHours.nightly),
            scale,
            (WidgetTester tester) async {
              await tester.ensureVisible(find.byKey(times));
              await tester.pumpAndSettle();
            },
          ),
      ];

  for (final (
        String name,
        NotificationPreferences initial,
        double scale,
        Future<void> Function(WidgetTester)? act,
      )
      in states) {
    final String file = '$name@${(scale * 100).round()}';
    testWidgets('NTF-6 evidence: $file', (WidgetTester tester) async {
      tester.view.physicalSize = const Size(750, 1334);
      tester.view.devicePixelRatio = 2;
      addTearDown(tester.view.reset);

      await tester.pumpWidget(
        RepaintBoundary(
          key: captureKey,
          child: MaterialApp(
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
            home: Scaffold(body: editable(initial)),
          ),
        ),
      );
      await tester.pumpAndSettle();
      if (act != null) await act(tester);

      expect(tester.takeException(), isNull);
      await captureEvidence(tester, captureKey, 'ntf-6/$file');
    });
  }
}
