import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';

import '../../core/shell/in_memory_secure_store.dart';
import 'notarioph_settings_test_support.dart';

/// NTF-6 — quiet hours are editable, and the window is described only while it is in force.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  const Key range = Key('notification-quiet-hours-range');
  const Key times = Key('notification-quiet-hours-times');
  const Key fromRow = Key('notification-quiet-hours-from');
  const Key toRow = Key('notification-quiet-hours-to');
  const Key sameTime = Key('notification-quiet-hours-same-time');
  const Key switchGroup = Key('notification-quiet-hours-group');

  DateTime manila(int hour, int minute) =>
      DateTime.utc(2026, 10, 2, hour, minute).subtract(PhFormats.manilaOffset);

  /// The screen, holding its own preferences so a change re-renders as it does in the app.
  Widget editable(
    NotificationPreferences initial, {
    void Function(QuietHours? quietHours)? onSaved,
  }) {
    NotificationPreferences current = initial;
    return StatefulBuilder(
      builder: (BuildContext context, StateSetter setState) =>
          NotificationPreferencesScreen(
            preferences: current,
            onCategoryChanged: (NotificationCategory _, bool _) {},
            onOverrideChanged: (bool _) {},
            onBack: () {},
            onQuietHoursChanged: (QuietHours? quiet) {
              onSaved?.call(quiet);
              setState(
                () => current = quiet == null
                    ? current.copyWith(clearQuietHours: true)
                    : current.copyWith(quietHours: quiet),
              );
            },
          ),
    );
  }

  /// Picks a time through the real platform dialog, using its keyboard entry mode.
  Future<void> pickTime(
    WidgetTester tester,
    Key row, {
    required int hour,
    required int minute,
    required bool pm,
  }) async {
    await tester.ensureVisible(find.byKey(row));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(row));
    await tester.pumpAndSettle();
    final Finder dialog = find.byType(Dialog);
    expect(dialog, findsOneWidget);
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

  group('NTF6-T01 the window is stated only while it is in force', () {
    testWidgets('off: no range sentence and no time rows', (
      WidgetTester tester,
    ) async {
      await pumpSettingsSurface(
        tester,
        editable(const NotificationPreferences()),
      );

      expect(find.byKey(range), findsNothing);
      expect(find.byKey(times), findsNothing);
      expect(find.textContaining('No messages between'), findsNothing);
    });

    testWidgets(
      'on: the sentence sits under its switch and matches the stored window',
      (WidgetTester tester) async {
        const QuietHours stored = QuietHours(
          fromMinute: 22 * 60 + 30,
          toMinute: 5 * 60 + 45,
        );
        await pumpSettingsSurface(
          tester,
          editable(const NotificationPreferences(quietHours: stored)),
        );

        final AppL10n l10n = tester
            .element(find.byType(NotificationPreferencesScreen))
            .l10n;
        final Text sentence = tester.widget<Text>(find.byKey(range));
        expect(
          sentence.data,
          l10n.notQuietHoursRange(stored.describeFrom(), stored.describeTo()),
        );
        expect(sentence.data, contains(PhFormats.time(manila(22, 30))));
        expect(sentence.data, contains(PhFormats.time(manila(5, 45))));

        final Rect control = tester.getRect(find.byKey(switchGroup));
        final Rect text = tester.getRect(find.byKey(range));
        expect(text.top, greaterThanOrEqualTo(control.bottom));
        expect(text.top - control.bottom, lessThanOrEqualTo(16));
      },
    );

    testWidgets('switching on proposes 9pm to 7am and shows it', (
      WidgetTester tester,
    ) async {
      QuietHours? saved;
      await pumpSettingsSurface(
        tester,
        editable(
          const NotificationPreferences(),
          onSaved: (QuietHours? quiet) => saved = quiet,
        ),
      );

      await tester.tap(
        find.descendant(
          of: find.byKey(switchGroup),
          matching: find.byType(Switch),
        ),
      );
      await tester.pumpAndSettle();

      expect(saved, QuietHours.nightly);
      expect(find.byKey(range), findsOneWidget);
      expect(find.byKey(times), findsOneWidget);
    });
  });

  testWidgets('NTF6-T02 editing "From" persists and re-reads after a rebuild', (
    WidgetTester tester,
  ) async {
    final InMemorySecureStore secure = InMemorySecureStore();
    final NotificationStore store = NotificationStore(secure);
    await store.savePreferences(
      const NotificationPreferences(quietHours: QuietHours.nightly),
    );
    final NotificationPreferences initial =
        await tester.runAsync(store.readPreferences) as NotificationPreferences;

    await pumpSettingsSurface(
      tester,
      editable(
        initial,
        onSaved: (QuietHours? quiet) =>
            store.savePreferences(initial.copyWith(quietHours: quiet)),
      ),
    );
    await pickTime(tester, fromRow, hour: 10, minute: 0, pm: true);

    const QuietHours expected = QuietHours(
      fromMinute: 22 * 60,
      toMinute: 7 * 60,
    );
    expect(
      find.descendant(
        of: find.byKey(fromRow),
        matching: find.text(PhFormats.time(manila(22, 0))),
      ),
      findsOneWidget,
    );
    // A fresh store over the same storage stands in for a restart (FR-SET-07).
    final NotificationPreferences reread =
        await tester.runAsync(() => NotificationStore(secure).readPreferences())
            as NotificationPreferences;
    expect(reread.quietHours, expected);

    // And the rebuilt screen reads the window back from what was stored.
    await pumpSettingsSurface(tester, editable(reread));
    expect(
      find.descendant(
        of: find.byKey(fromRow),
        matching: find.text(PhFormats.time(manila(22, 0))),
      ),
      findsOneWidget,
    );
  });

  testWidgets('NTF6-T02b a window crossing midnight is accepted', (
    WidgetTester tester,
  ) async {
    QuietHours? saved;
    await pumpSettingsSurface(
      tester,
      editable(
        const NotificationPreferences(quietHours: QuietHours.nightly),
        onSaved: (QuietHours? quiet) => saved = quiet,
      ),
    );

    await pickTime(tester, fromRow, hour: 10, minute: 0, pm: true);
    await pickTime(tester, toRow, hour: 6, minute: 0, pm: false);

    expect(saved, const QuietHours(fromMinute: 22 * 60, toMinute: 6 * 60));
    expect(find.byKey(sameTime), findsNothing);
  });

  test(
    'NTF6-T03 a 22:00-06:00 window suppresses a 23:30 document banner and still records it',
    () async {
      final NotificationStore store = NotificationStore(InMemorySecureStore());
      await store.savePreferences(
        const NotificationPreferences(
          quietHours: QuietHours(fromMinute: 22 * 60, toMinute: 6 * 60),
        ),
      );
      final PushGateway gateway = PushGateway(store);

      final PushDecision decision = await gateway.receive(
        PushPayload(
          id: 'ntf6-doc',
          category: NotificationCategory.document,
          title: 'Your document is ready',
          body: 'ready to download',
          sentAt: manila(23, 30),
        ),
        at: manila(23, 30),
        locked: false,
        redacted: const LockScreenPreview(title: 'NotarioPH', body: 'x'),
      );

      expect(decision.shouldDisplay, isFalse);
      expect(decision.suppressedBy, PushSuppression.quietHours);
      final NotificationInbox inbox = await store.readInbox();
      expect(inbox.notifications.single.id, 'ntf6-doc');
    },
  );

  testWidgets('NTF6-T04 the same start and end time is refused, and says why', (
    WidgetTester tester,
  ) async {
    final List<QuietHours?> saved = <QuietHours?>[];
    await pumpSettingsSurface(
      tester,
      editable(
        const NotificationPreferences(quietHours: QuietHours.nightly),
        onSaved: saved.add,
      ),
    );

    // From is 9:00 PM; setting To to 9:00 PM would be a zero-length window.
    await pickTime(tester, toRow, hour: 9, minute: 0, pm: true);

    expect(saved, isEmpty);
    expect(find.byKey(sameTime), findsOneWidget);
    expect(
      find.descendant(
        of: find.byKey(toRow),
        matching: find.text(PhFormats.time(manila(7, 0))),
      ),
      findsOneWidget,
    );

    // A valid choice afterwards clears the message and is saved.
    await pickTime(tester, toRow, hour: 6, minute: 0, pm: false);
    expect(
      saved.single,
      const QuietHours(fromMinute: 21 * 60, toMinute: 6 * 60),
    );
    expect(find.byKey(sameTime), findsNothing);
  });

  testWidgets(
    'NTF6-T05 the time rows stay reachable and tappable at 100/150/200/310%',
    (WidgetTester tester) async {
      for (final double scale in <double>[1, 1.5, 2, 3.1]) {
        await pumpSettingsSurface(
          tester,
          buildNotifications(),
          surfaceSize: shortPhoneViewport,
          textScale: scale,
        );
        for (final Key row in <Key>[fromRow, toRow]) {
          await tester.ensureVisible(find.byKey(row));
          await tester.pumpAndSettle();
          expect(find.byKey(row).hitTestable(), findsOneWidget);
          expect(
            tester.getSize(find.byKey(row)).height,
            greaterThanOrEqualTo(kMinInteractiveDimension),
          );
        }
        expect(tester.takeException(), isNull);
      }
    },
  );
}
