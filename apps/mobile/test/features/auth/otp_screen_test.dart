import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/auth/mfa_client.dart';
import 'package:mobile/core/auth/otp.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/screens/otp_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../task2_geometry.dart';

/// AUTH-2 — FR-AU-02, FR-AU-03, SF-19, SF-23.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;
  final DateTime fixedNow = DateTime.utc(2026, 8, 28, 9);

  setUp(() {
    sink = RecordingAnalyticsSink();
    analytics = AnalyticsService(
      sink: sink,
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  MfaChallenge challengeIn(Duration resendWait, {Duration? life}) =>
      MfaChallenge(
        expiresAt: fixedNow.add(life ?? OneTimeCode.life),
        resendAvailableAt: fixedNow.add(resendWait),
      );

  Widget screen({
    Future<MfaFailure?> Function(String)? onSubmit,
    Future<MfaChallenge> Function()? onResend,
    String? email = 'sean@example.com',
    MfaChallenge? challenge,
    bool isAvailable = true,
    VoidCallback? onBack,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: OtpScreen(
        email: email,
        challenge: challenge ?? challengeIn(const Duration(seconds: 42)),
        isAvailable: isAvailable,
        clock: () => fixedNow,
        onSubmit: onSubmit ?? (String _) async => null,
        onResend:
            onResend ?? () async => challengeIn(const Duration(seconds: 60)),
        onBack: onBack ?? () {},
      ),
    ),
  );

  group('AUTH2-T01 — the screen matches the proposed design (AC 1)', () {
    testWidgets('heading, the exact address, countdown and one action', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.text("Verify it's you."), findsOneWidget);
      expect(
        find.text('We sent a 6-digit code to sean@example.com.'),
        findsOneWidget,
        reason:
            'naming the address lets someone who mistyped it see that, rather than wait '
            'for an email that is never coming',
      );
      expect(find.text("Code expires in 5:00"), findsOneWidget);
      expect(find.text("Didn't get it? Resend in 0:42"), findsOneWidget);
      expect(find.widgetWithText(FilledButton, 'Verify'), findsOneWidget);
      expect(
        find.text(
          'We use multi-factor authentication to keep your information secure.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('single-purpose: no other input on the screen', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(
        find.byType(TextField),
        findsOneWidget,
        reason:
            'six boxes drawn as six fields would be six focus stops and six places for '
            'a paste to land — see QOtpField',
      );
    });

    testWidgets('with no address known, it says so rather than inventing one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(email: null));
      await tester.pump();

      expect(
        find.text('We sent a 6-digit code to your email address.'),
        findsOneWidget,
      );
      expect(find.textContaining('@'), findsNothing);
    });
  });

  group('AUTH2-T02 — paste and auto-fill (AC 2)', () {
    testWidgets('the field advertises the one-time-code hint', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      final TextField field = tester.widget<TextField>(find.byType(TextField));
      expect(field.autofillHints, contains(AutofillHints.oneTimeCode));
      expect(
        field.autofocus,
        isFalse,
        reason: 'initial focus must not displace or clip the integrated footer',
      );
      expect(
        field.keyboardType,
        TextInputType.number,
        reason:
            'a full keyboard for six digits is six chances to hit the wrong key',
      );
    });

    testWidgets('a whole code pasted at once lands intact', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      // What a paste actually is: the entire string arriving in one edit.
      await tester.enterText(find.byType(TextField), '481723');
      await tester.pump();

      for (final String digit in <String>['4', '8', '1', '7', '2', '3']) {
        expect(find.text(digit), findsWidgets, reason: digit);
      }
      expect(
        tester.widget<TextField>(find.byType(TextField)).controller!.text,
        '481723',
        reason:
            'AC 2 says paste always works; a six-field version truncates this to "4"',
      );
    });

    testWidgets('a pasted code with spaces or words keeps its digits', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      await tester.enterText(find.byType(TextField), 'Your code is 481 723');
      await tester.pump();

      expect(
        tester.widget<TextField>(find.byType(TextField)).controller!.text,
        '481723',
        reason:
            'people paste the whole line out of the email; rejecting it wholesale is a '
            'dead end they cannot see the cause of',
      );
    });

    testWidgets('it never accepts more than six digits', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();
      await tester.enterText(find.byType(TextField), '4817239999');
      await tester.pump();

      expect(
        tester.widget<TextField>(find.byType(TextField)).controller!.text,
        '481723',
      );
    });

    testWidgets('the whole code is one control to a screen reader', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(screen());
      await tester.pump();
      await tester.enterText(find.byType(TextField), '4817');
      await tester.pump();

      try {
        expect(
          find.bySemanticsLabel('6-digit code'),
          findsOneWidget,
          reason: 'one name, read once — not six unnamed edit boxes',
        );
      } finally {
        handle.dispose();
      }
    });
  });

  group('AUTH2-T03 — errors are plain and never blame (AC 3)', () {
    testWidgets('a wrong code says what to do, and names nobody', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(onSubmit: (String _) async => MfaFailure.wrongCode),
      );
      await tester.pump();
      await tester.enterText(find.byType(TextField), '000000');
      await tester.pump();
      await tester.tap(find.text('Verify'));
      await tester.pumpAndSettle();

      expect(
        find.text(
          "That code doesn't match. Check the six digits in your email and enter them again.",
        ),
        findsOneWidget,
      );
      for (final String blame in <String>[
        'You entered',
        'incorrect',
        'invalid',
        'failed',
        'wrong',
      ]) {
        expect(find.textContaining(blame), findsNothing, reason: blame);
      }
    });

    testWidgets('an expired code explains the way out', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(onSubmit: (String _) async => MfaFailure.expired),
      );
      await tester.pump();
      await tester.enterText(find.byType(TextField), '481723');
      await tester.pump();
      await tester.tap(find.text('Verify'));
      await tester.pumpAndSettle();

      expect(find.textContaining('expired'), findsOneWidget);
      expect(
        find.textContaining('send a new one'),
        findsOneWidget,
        reason:
            'SF-19: what happened → why → what to do, and the third part is the point',
      );
    });

    testWidgets('an unrecognised server message is shown as the safe one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(onSubmit: (String _) async => MfaFailure.unrecognised),
      );
      await tester.pump();
      await tester.enterText(find.byType(TextField), '481723');
      await tester.pump();
      await tester.tap(find.text('Verify'));
      await tester.pumpAndSettle();

      expect(find.textContaining("doesn't match"), findsOneWidget);
      expect(
        find.textContaining('expired'),
        findsNothing,
        reason:
            'telling someone their code expired when it did not sends them to resend and '
            're-enter for no reason',
      );
    });

    testWidgets('a short code is caught here, not at the server', (
      WidgetTester tester,
    ) async {
      final List<String> submitted = <String>[];
      await tester.pumpWidget(
        screen(
          onSubmit: (String code) async {
            submitted.add(code);
            return null;
          },
        ),
      );
      await tester.pump();
      await tester.enterText(find.byType(TextField), '4817');
      await tester.pump();
      await tester.tap(find.text('Verify'));
      await tester.pumpAndSettle();

      expect(find.text('Please enter all 6 digits.'), findsOneWidget);
      expect(
        submitted,
        isEmpty,
        reason:
            'a round trip that comes back as a failure is a slower way to say this',
      );
    });

    testWidgets('the error clears the moment the user edits', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(onSubmit: (String _) async => MfaFailure.wrongCode),
      );
      await tester.pump();
      await tester.enterText(find.byType(TextField), '000000');
      await tester.pump();
      await tester.tap(find.text('Verify'));
      await tester.pumpAndSettle();
      expect(find.textContaining("doesn't match"), findsOneWidget);

      await tester.enterText(find.byType(TextField), '00000');
      await tester.pump();
      expect(
        find.textContaining("doesn't match"),
        findsNothing,
        reason:
            'a message that outlives the mistake reads as "we are watching you fail"',
      );
    });

    testWidgets(
      'the error is announced, and carries an icon as well as colour',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          screen(onSubmit: (String _) async => MfaFailure.wrongCode),
        );
        await tester.pump();
        await tester.enterText(find.byType(TextField), '000000');
        await tester.pump();
        await tester.tap(find.text('Verify'));
        await tester.pumpAndSettle();

        expect(
          find.byIcon(Icons.error_outline),
          findsOneWidget,
          reason: 'SF-06 / DES-27: never colour alone',
        );
      },
    );
  });

  group('AUTH2-T04 — the resend countdown (AC 1)', () {
    testWidgets('the code life and the resend wait are two separate clocks', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(challenge: challengeIn(const Duration(seconds: 60))),
      );
      await tester.pump();

      expect(
        find.text("Code expires in 5:00"),
        findsOneWidget,
        reason: 'the server now keeps a code for five minutes (expiresAt)',
      );
      expect(
        find.text("Didn't get it? Resend in 1:00"),
        findsOneWidget,
        reason: 'and allows a resend after 60 seconds (resendAvailableAt)',
      );
      expect(find.text("Didn't get it? Send a new code"), findsNothing);
    });

    testWidgets('while waiting it is a sentence, not a disabled button', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(
        find.widgetWithText(TextButton, "Didn't get it? Resend in 0:42"),
        findsNothing,
        reason:
            'a disabled control is still a focus stop announcing itself unavailable every '
            'time a screen-reader user passes it',
      );
    });

    testWidgets('once the code has expired the line says so, not 0:00', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(challenge: challengeIn(Duration.zero, life: Duration.zero)),
      );
      await tester.pump();

      expect(find.textContaining('That code has expired'), findsOneWidget);
      expect(find.textContaining('Code expires in'), findsNothing);
      expect(find.text("Didn't get it? Send a new code"), findsOneWidget);
    });

    testWidgets(
      'once elapsed it becomes an action, and resending clears the code',
      (WidgetTester tester) async {
        int resends = 0;
        await tester.pumpWidget(
          screen(
            challenge: challengeIn(Duration.zero),
            onResend: () async {
              resends++;
              return challengeIn(const Duration(seconds: 60));
            },
          ),
        );
        await tester.pump();
        await tester.enterText(find.byType(TextField), '000000');
        await tester.pump();

        await tester.tap(find.text("Didn't get it? Send a new code"));
        await tester.pumpAndSettle();

        expect(resends, 1);
        expect(
          tester.widget<TextField>(find.byType(TextField)).controller!.text,
          isEmpty,
          reason:
              'the old code is dead; leaving it there invites submitting it again',
        );
        expect(find.text("Code expires in 5:00"), findsOneWidget);
        expect(find.text("Didn't get it? Resend in 1:00"), findsOneWidget);
      },
    );

    test('the countdown is formatted as the mock draws it', () {
      expect(
        OtpScreenState.formatCountdown(const Duration(seconds: 42)),
        '0:42',
      );
      expect(
        OtpScreenState.formatCountdown(const Duration(seconds: 5)),
        '0:05',
      );
      expect(
        OtpScreenState.formatCountdown(const Duration(minutes: 5)),
        '5:00',
      );
      expect(OtpScreenState.formatCountdown(Duration.zero), '0:00');
    });
  });

  group('AUTH2-T05 — no timeout under five minutes (AC 4, SF-23)', () {
    test('the code lives at least as long as SF-23 requires', () {
      expect(
        OneTimeCode.life,
        greaterThanOrEqualTo(const Duration(minutes: 5)),
        reason: 'SF-23: nothing may time out under five minutes',
      );
    });

    test(
      'a challenge reports its remaining life, and never a negative one',
      () {
        final MfaChallenge challenge = challengeIn(const Duration(seconds: 60));
        expect(challenge.remainingLifeFrom(fixedNow), OneTimeCode.life);
        expect(
          challenge.remainingLifeFrom(fixedNow.add(const Duration(hours: 1))),
          Duration.zero,
        );
        expect(
          challenge.resendWaitFrom(fixedNow.add(const Duration(hours: 1))),
          Duration.zero,
        );
      },
    );

    test('expiry is exclusive of the boundary', () {
      final MfaChallenge challenge = challengeIn(Duration.zero);
      expect(challenge.hasExpiredAt(challenge.expiresAt), isTrue);
      expect(
        challenge.hasExpiredAt(
          challenge.expiresAt.subtract(const Duration(seconds: 1)),
        ),
        isFalse,
      );
    });
  });

  group('AUTH2-T06 — the transport is missing, and the screen says so', () {
    testWidgets('no code field is offered when nothing can check it', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(isAvailable: false));
      await tester.pump();

      expect(find.text("We can't check your code yet"), findsOneWidget);
      expect(
        find.byType(QOtpField),
        findsNothing,
        reason:
            'a field that cannot succeed has the user type six digits and conclude the '
            'app is broken rather than unfinished',
      );
      expect(find.textContaining('Get help'), findsWidgets);
    });

    test('the shipped client refuses every call, status included', () {
      const MfaClient shipped = UnavailableMfaClient();
      expect(shipped.status(), throwsA(anything));
      expect(shipped.requestCode(), throwsA(anything));
      expect(shipped.verify('481723'), throwsA(anything));
      expect(shipped.preference(), throwsA(anything));
      expect(shipped.setPreference(enabled: true), throwsA(anything));
    });
  });

  group('AUTH2-T07 — the server\'s four BAD_REQUESTs are told apart', () {
    test('each message maps to its own outcome', () {
      expect(MfaFailure.fromMessage('Invalid OTP code.'), MfaFailure.wrongCode);
      expect(MfaFailure.fromMessage('OTP has expired.'), MfaFailure.expired);
      expect(
        MfaFailure.fromMessage('No active OTP found.'),
        MfaFailure.noChallenge,
      );
      expect(
        MfaFailure.fromMessage('OTP must be 6 digits.'),
        MfaFailure.malformed,
      );
    });

    test('an unknown message is not guessed at', () {
      expect(
        MfaFailure.fromMessage('Something else entirely'),
        MfaFailure.unrecognised,
      );
      expect(MfaFailure.fromMessage(null), MfaFailure.unrecognised);
      expect(
        MfaFailure.unrecognised.displayAs,
        MfaFailure.wrongCode,
        reason:
            'the only advice that is safe if any of the other three is what happened',
      );
    });

    test('the two recoverable-by-resending outcomes are marked as such', () {
      expect(MfaFailure.expired.isResolvedByResending, isTrue);
      expect(MfaFailure.noChallenge.isResolvedByResending, isTrue);
      expect(MfaFailure.wrongCode.isResolvedByResending, isFalse);
    });
  });

  group('AUTH2-T08 — status decides whether to challenge at all', () {
    test('both conditions, never one', () {
      const MfaStatus off = MfaStatus(enabled: false, mfaVerified: false);
      expect(
        off.requiresChallenge,
        isFalse,
        reason:
            'the schema is explicit: when disabled, clients must not challenge — asking '
            'for a code the server will not send',
      );
      expect(
        const MfaStatus(enabled: true, mfaVerified: true).requiresChallenge,
        isFalse,
      );
      expect(
        const MfaStatus(enabled: true, mfaVerified: false).requiresChallenge,
        isTrue,
      );
    });

    test('a malformed status is no status', () {
      expect(MfaStatus.fromJson(<String, Object?>{}), isNull);
      expect(
        MfaStatus.fromJson(<String, Object?>{
          'enabled': 'yes',
          'mfaVerified': false,
        }),
        isNull,
      );
      expect(
        MfaStatus.fromJson(<String, Object?>{
          'enabled': true,
          'mfaVerified': false,
          'expiresAt': null,
          'resendAvailableAt': null,
        })?.requiresChallenge,
        isTrue,
      );
    });
  });

  group('AUTH2-T09 — the funnel, and every scale', () {
    testWidgets('a distinct challenge starts at its own initial position', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(task2ReferenceSurface);
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen(email: 'first@example.ph'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.descendant(
          of: find.byKey(const Key('otp-code-field')),
          matching: find.byType(TextField),
        ),
        '481723',
      );

      await tester.pumpWidget(screen(email: 'second@example.ph'));
      await tester.pumpAndSettle();

      final TextField field = tester.widget<TextField>(
        find.descendant(
          of: find.byKey(const Key('otp-code-field')),
          matching: find.byType(TextField),
        ),
      );
      expect(field.controller!.text, isEmpty);
      expectInsideTask2Surface(
        tester.getRect(find.byKey(const Key('otp-title'))),
      );
      expectInsideTask2Surface(
        tester.getRect(find.byKey(const Key('otp-primary'))),
      );
    });

    testWidgets('mounting reports the challenge', (WidgetTester tester) async {
      await tester.pumpWidget(screen());
      await tester.pump();
      expect(
        sink.payloads.firstWhere(
          (Map<String, Object> p) => p['event'] == 'step_viewed',
        ),
        containsPair('step', 'mfa_otp'),
      );
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'auth-2/otp',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => OtpScreen(
          email: 'sean@example.com',
          challenge: challengeIn(const Duration(seconds: 42)),
          clock: () => fixedNow,
          onSubmit: (String _) async => null,
          onResend: () async => challengeIn(const Duration(seconds: 60)),
          onBack: () {},
        ),
      );
    });

    testWidgets(
      '390x844 keeps six visible boxes and guidance above the action',
      (WidgetTester tester) async {
        await tester.binding.setSurfaceSize(const Size(390, 844));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        await tester.pumpWidget(screen());
        await tester.pumpAndSettle();

        final Rect title = tester.getRect(find.byKey(const Key('otp-title')));
        final Rect field = tester.getRect(
          find.byKey(const Key('otp-code-field')),
        );
        final Rect guidance = tester.getRect(
          find.byKey(const Key('otp-last-content')),
        );
        final Rect action = tester.getRect(
          find.byKey(const Key('otp-primary')),
        );
        expectInsideTask2Surface(title);
        expectInsideTask2Surface(field);
        expectInsideTask2Surface(guidance);
        expectInsideTask2Surface(action);
        expectVerticallySeparated(guidance, action);

        expect(title.left, greaterThanOrEqualTo(0));
        expect(title.right, lessThanOrEqualTo(390));
        expect(field.width, greaterThanOrEqualTo(300));
        expect(field.height, greaterThanOrEqualTo(48));
        for (int index = 0; index < OneTimeCode.length; index++) {
          final Rect box = tester.getRect(find.byKey(Key('otp-box-$index')));
          expect(box.width, greaterThanOrEqualTo(QOtpField.minBoxWidth));
          expect(box.height, greaterThanOrEqualTo(48));
          expect(box.left, greaterThanOrEqualTo(0));
          expect(box.right, lessThanOrEqualTo(390));
        }
        expect(action.bottom, lessThanOrEqualTo(812));
        expect(guidance.bottom, lessThanOrEqualTo(action.top));
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'auth-2/otp-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => OtpScreen(
          email: 'sean@example.com',
          challenge: challengeIn(const Duration(seconds: 42)),
          clock: () => fixedNow,
          onSubmit: (String _) async => null,
          onResend: () async => challengeIn(const Duration(seconds: 60)),
          onBack: () {},
        ),
      );
    });
  });
}
