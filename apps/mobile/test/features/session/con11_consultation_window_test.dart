import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/ph_formats.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/domain/session_appointment.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';

import '../../support/harness.dart';

/// CON-11 (PAL-62) — the consultation window, stated in the lobby.
///
/// The rule is `computeCanStart`'s: a confirmed consultation may start any time until
/// `scheduledAt + durationMinutes`, with no lead-minutes rule. A closed window offers what
/// the app can actually do (book again, message the lawyer), not the server's "Reschedule
/// to continue", which names a route a consultation cannot use.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  final DateTime now = DateTime.utc(2026, 10, 6, 6);

  SessionAppointment appointment({
    required AppointmentPurpose purpose,
    required DateTime at,
    int minutes = 60,
  }) => SessionAppointment(
    purpose: purpose,
    scheduledAt: at,
    durationMinutes: minutes,
    status: 'confirmed',
  );

  test('CON11-T01: a consultation confirmed for three hours from now is '
      'startable; the same notarisation is not modelled as startable', () {
    final DateTime later = now.add(const Duration(hours: 3));
    expect(
      appointment(
        purpose: AppointmentPurpose.consultation,
        at: later,
      ).consultationCanStart(now),
      isTrue,
    );
    expect(
      appointment(
        purpose: AppointmentPurpose.notarization,
        at: later,
      ).consultationCanStart(now),
      isFalse,
    );
  });

  test('CON11-T02: a consultation whose window ended is closed', () {
    final SessionAppointment ended = appointment(
      purpose: AppointmentPurpose.consultation,
      at: now.subtract(const Duration(hours: 2)),
    );
    expect(ended.consultationCanStart(now), isFalse);
    expect(ended.consultationWindowClosed(now), isTrue);
  });

  test('CON11-T03: the boundary — the end itself is closed, a minute before '
      'is open', () {
    final SessionAppointment a = appointment(
      purpose: AppointmentPurpose.consultation,
      at: now.subtract(const Duration(minutes: 60)),
    );
    expect(a.windowClosesAt, now);
    expect(a.consultationWindowClosed(now), isTrue);
    final DateTime minuteBefore = now.subtract(const Duration(minutes: 1));
    expect(a.consultationCanStart(minuteBefore), isTrue);
    expect(a.consultationWindowClosed(minuteBefore), isFalse);
  });

  group('CON11-T04: the lobby says it in catalogue copy', () {
    Future<void> pumpLobby(
      WidgetTester tester,
      LobbyConsultation consultation,
    ) => pumpComponent(
      tester,
      SessionLobbyScreen(
        readiness: SessionReadiness(
          results: const <CheckResult>[
            CheckResult.passed(ReadinessCheck.camera),
            CheckResult.passed(ReadinessCheck.microphone),
          ],
          hasConfirmedSelfView: true,
          hasConfirmedAudio: true,
        ),
        scheduledAt: now,
        onJoin: () {},
        onReschedule: () {},
        onRecheck: () {},
        onConfirmSelfView: () {},
        onConfirmAudio: () {},
        onBack: () {},
        consultation: consultation,
        onMessage: () {},
      ),
      chrome: PumpChrome.page,
      theme: AppTheme.light(),
    );

    testWidgets('open: names the end of the window and the booked length', (
      WidgetTester tester,
    ) async {
      final DateTime closes = now.add(const Duration(hours: 1));
      await pumpLobby(tester, LobbyConsultation(closesAt: closes, minutes: 60));
      expect(find.text('Your consultation'), findsOneWidget);
      expect(
        find.text(
          'Your lawyer can start it any time until '
          '${PhFormats.dateTime(closes)}.',
        ),
        findsOneWidget,
      );
      expect(find.text('Booked for 1 hour.'), findsOneWidget);
      expect(find.text('Your notary session is ready!'), findsNothing);
      expect(find.text('Reschedule'), findsNothing);
      expect(find.text('Book a new consultation'), findsOneWidget);
    });

    testWidgets('closed: what the client can do, never "Reschedule to '
        'continue"', (WidgetTester tester) async {
      final DateTime closed = now.subtract(const Duration(minutes: 5));
      await pumpLobby(
        tester,
        LobbyConsultation(closesAt: closed, minutes: 60, isClosed: true),
      );
      expect(
        find.text('The time for this consultation has passed'),
        findsOneWidget,
      );
      expect(
        find.text(
          'It was booked until ${PhFormats.dateTime(closed)}. A consultation '
          "can't be moved to a new time, but you can book a new one or "
          'message your lawyer.',
        ),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('lobby-consultation-book-new')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('lobby-consultation-message')),
        findsOneWidget,
      );
      expect(find.textContaining('Reschedule to continue'), findsNothing);
    });
  });
}
