import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_stage.dart';

import '../../support/harness.dart';

/// FLOW-4 (PAL-191) — a REN room counts down its booked block.
///
/// Traced on staging 10/27: the phone room counted up the whole time, with no warning,
/// and the server ended the meeting about two minutes after the block hit zero. Miguel's
/// call: the countdown replaces the elapsed time, amber from five minutes, red from two,
/// with web's warning in words under the header.
void main() {
  group('the countdown', () {
    NotarialSessionState left(Duration d) => NotarialSessionState(timeLeft: d);

    test('tones follow web\'s thresholds', () {
      expect(const NotarialSessionState().timeLeftTone, TimeLeftTone.normal);
      expect(
        left(const Duration(minutes: 5, seconds: 1)).timeLeftTone,
        TimeLeftTone.normal,
      );
      expect(
        left(const Duration(minutes: 5)).timeLeftTone,
        TimeLeftTone.warning,
      );
      expect(
        left(const Duration(minutes: 2)).timeLeftTone,
        TimeLeftTone.danger,
      );
      expect(left(Duration.zero).timeLeftTone, TimeLeftTone.expired);
    });

    test('formats as web draws it', () {
      expect(
        NotarialSessionState.formatTimeLeft(
          const Duration(minutes: 24, seconds: 31),
        ),
        '24:31',
      );
      expect(
        NotarialSessionState.formatTimeLeft(
          const Duration(hours: 1, minutes: 5),
        ),
        '1:05:00',
      );
      expect(
        NotarialSessionState.formatTimeLeft(const Duration(seconds: -4)),
        '00:00',
      );
    });
  });

  group('session:meeting-time-block', () {
    test('reads the new end and its ids', () {
      final MeetingTimeBlock? block =
          MeetingTimeBlock.fromJson(<String, Object?>{
            'sessionRoomId': 'room-1',
            'appointmentId': 'appt-1',
            'meetingEndsAt': '2026-10-27T08:43:40.000Z',
            'tokensCharged': 1,
          });
      expect(block?.meetingEndsAt, DateTime.utc(2026, 10, 27, 8, 43, 40));
      expect(block!.isFor(sessionRoomId: 'room-1'), isTrue);
      expect(block.isFor(appointmentId: 'appt-1'), isTrue);
      expect(
        block.isFor(appointmentId: 'other', sessionRoomId: 'other'),
        isFalse,
      );
    });

    test('a payload with no end moves nothing', () {
      expect(
        MeetingTimeBlock.fromJson(<String, Object?>{'meetingEndsAt': null}),
        isNull,
      );
      expect(MeetingTimeBlock.fromJson('nonsense'), isNull);
    });
  });

  group('the room', () {
    Future<void> pump(WidgetTester tester, NotarialSessionState state) async {
      await tester.binding.setSurfaceSize(const Size(375, 667));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: NotarialSessionScreen(
              state: state,
              notaryName: 'Atty. Reyes',
              onToggle: (_) {},
              onHelp: () {},
              onLeave: () {},
              onRejoin: () {},
              onDone: () {},
            ),
          ),
        ),
      );
      await tester.pump();
    }

    testWidgets('no booked end keeps the elapsed time', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        const NotarialSessionState(elapsed: Duration(minutes: 5)),
      );
      expect(find.text('00:05:00'), findsOneWidget);
      expect(find.byKey(const Key('session-time-left')), findsNothing);
      expect(find.byKey(const Key('session-time-warning')), findsNothing);
    });

    testWidgets('a REN block counts down in place of it, quietly', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        const NotarialSessionState(
          elapsed: Duration(minutes: 5),
          timeLeft: Duration(minutes: 24, seconds: 31),
        ),
      );
      expect(find.text('24:31 left'), findsOneWidget);
      expect(find.text('00:05:00'), findsNothing);
      expect(find.byKey(const Key('session-time-warning')), findsNothing);
      expect(
        tester.getSemantics(find.byKey(const Key('session-time-left'))).label,
        '24 minutes left in this session',
      );
    });

    testWidgets('the last five minutes are said in words', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        const NotarialSessionState(timeLeft: Duration(minutes: 4, seconds: 12)),
      );
      expect(find.text('04:12 left'), findsOneWidget);
      expect(
        find.text(
          '4 minutes left. Finish signing: the session ends on its own when '
          'time is up.',
        ),
        findsOneWidget,
      );
      expect(
        tester
            .getSemantics(find.byKey(const Key('session-time-warning')))
            .flagsCollection
            .isLiveRegion,
        isTrue,
      );
    });

    testWidgets('under a minute, and at zero', (WidgetTester tester) async {
      await pump(
        tester,
        const NotarialSessionState(timeLeft: Duration(seconds: 40)),
      );
      expect(find.textContaining('Less than a minute left.'), findsOneWidget);

      await pump(tester, const NotarialSessionState(timeLeft: Duration.zero));
      expect(find.text('00:00 left'), findsOneWidget);
      expect(
        tester.getSemantics(find.byKey(const Key('session-time-left'))).label,
        'Time is up in this session',
      );
      expect(
        find.text(
          'Time is up. Your notary can add 30 minutes, or the session ends '
          'shortly.',
        ),
        findsOneWidget,
      );
    });
  });

  testWidgets('the room still fits at 375x667 and 2.0 text with the strip up', (
    WidgetTester tester,
  ) async {
    await pumpComponent(
      tester,
      NotarialSessionScreen(
        state: const NotarialSessionState(timeLeft: Duration.zero),
        notaryName: 'Atty. Reyes',
        onToggle: (_) {},
        onHelp: () {},
        onLeave: () {},
        onRejoin: () {},
        onDone: () {},
        onManageDocuments: () {},
      ),
      chrome: PumpChrome.page,
      theme: AppTheme.light(),
      textScale: 2.0,
      surfaceSize: kSmallestSupportedScreen,
    );
    // An overflow is reported to the test as an error.
    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('session-time-warning')), findsOneWidget);
    expect(
      tester.getRect(find.byType(SessionVideoPlaceholder)).height,
      greaterThan(0),
    );
  });

  testWidgets('signing stays above the warning, and in reach', (
    WidgetTester tester,
  ) async {
    await pumpComponent(
      tester,
      NotarialSessionScreen(
        state: const NotarialSessionState(
          timeLeft: Duration(minutes: 4, seconds: 9),
        ),
        notaryName: 'Atty. Reyes',
        onToggle: (_) {},
        onHelp: () {},
        onLeave: () {},
        onRejoin: () {},
        onDone: () {},
        onSign: () {},
        signingStatus: "It's your turn to sign.",
      ),
      chrome: PumpChrome.page,
      theme: AppTheme.light(),
      surfaceSize: kSmallestSupportedScreen,
    );
    final Finder sign = find.byKey(const Key('session-sign-action'));
    final Finder warning = find.byKey(const Key('session-time-warning'));
    expect(tester.getRect(sign).top, lessThan(tester.getRect(warning).top));
    expect(sign.hitTestable(), findsOneWidget);
  });
}
