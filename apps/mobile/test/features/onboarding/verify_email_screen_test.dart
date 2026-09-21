import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/otp.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';
import 'package:mobile/features/onboarding/presentation/screens/verify_email_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// ONB-6 — FR-ON-06, SF-22, SF-23, SF-26, Annex A screen 6 (see WN-029).
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;
  late _FakeVerifier verifier;
  late DateTime now;

  final DateTime base = DateTime.utc(2026, 8, 27, 12);

  setUp(() {
    now = base;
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
    verifier = _FakeVerifier();
  });

  Widget screen({
    VoidCallback? onVerified,
    VoidCallback? onChangeEmail,
    Future<void> Function()? onOpenEmailApp,
    String email = 'juan@example.ph',
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: VerifyEmailScreen(
        email: email,
        verifier: verifier,
        onVerified: onVerified ?? () {},
        onChangeEmail: onChangeEmail ?? () {},
        onBack: () {},
        onOpenEmailApp: onOpenEmailApp,
        clock: () => now,
      ),
    ),
  );

  group('ONB6-T01 — the code shape is the server\'s (WN-029)', () {
    test('six digits, leading zeros kept', () {
      expect(VerificationCode.length, 6);
      expect(VerificationCode.isWellFormed('004821'), isTrue);
      expect(
        VerificationCode.isWellFormed('4821'),
        isFalse,
        reason:
            'the server pads to six; parsing the code as a number turns 004821 into 4821 '
            'and it is rejected',
      );
      expect(VerificationCode.isWellFormed('12345a'), isFalse);
      expect(VerificationCode.isWellFormed(''), isFalse);
    });

    test('the life is the server\'s own five minutes', () {
      expect(VerificationCode.life, const Duration(minutes: 5));
    });

    test('SF-22 caps the countdown at 60s, which the server does not honour', () {
      // The server sets resendAvailableAt = expiresAt, so a resend is refused for the
      // full five minutes. Recorded in WN-029; the client shows the truth.
      expect(VerificationCode.maxResendCountdown, const Duration(seconds: 60));
      expect(
        VerificationCode.life > VerificationCode.maxResendCountdown,
        isTrue,
        reason:
            'this inequality is the conformance gap, asserted so it cannot be lost',
      );
    });
  });

  group(
    'ONB6-T02 — the screen matches Annex A where it still applies (AC 1)',
    () {
      testWidgets(
        'the exact address, the instruction and both recovery links',
        (WidgetTester tester) async {
          await tester.pumpWidget(screen());
          await tester.pump();

          expect(find.text("Let's verify your email"), findsOneWidget);
          expect(find.text('juan@example.ph'), findsOneWidget);
          expect(find.text("Didn't receive the email?"), findsOneWidget);
          expect(find.text('Change email'), findsOneWidget);
          expect(find.text('Open Email'), findsOneWidget);
        },
      );

      testWidgets('the spam-folder reminder is present (AC 1)', (
        WidgetTester tester,
      ) async {
        await tester.pumpWidget(screen());
        await tester.pump();
        expect(find.textContaining('spam or junk folder'), findsOneWidget);
      });

      testWidgets(
        'the address is announced with its sentence, not as a fragment',
        (WidgetTester tester) async {
          final SemanticsHandle handle = tester.ensureSemantics();
          await tester.pumpWidget(screen());
          await tester.pump();

          try {
            expect(
              find.bySemanticsLabel(
                'We sent a verification code to juan@example.ph',
              ),
              findsOneWidget,
            );
          } finally {
            handle.dispose();
          }
        },
      );

      testWidgets('the code field takes digits only, six of them', (
        WidgetTester tester,
      ) async {
        await tester.pumpWidget(screen());
        await tester.pump();

        await tester.enterText(find.byType(TextField), '12ab34567');
        await tester.pump();

        expect(find.text('123456'), findsOneWidget);
      });
    },
  );

  group('ONB6-T03 — the app notices by itself (AC 2)', () {
    testWidgets('polling advances without the user doing anything', (
      WidgetTester tester,
    ) async {
      bool verified = false;
      await tester.pumpWidget(screen(onVerified: () => verified = true));
      await tester.pump();
      expect(verified, isFalse);

      // Verified elsewhere — on a laptop, in a mail client.
      verifier.isVerified = true;
      await tester.pump(const Duration(seconds: 5));
      await tester.pump();

      expect(
        verified,
        isTrue,
        reason:
            'AC 2: verification on another device advances the app without manual '
            'navigation',
      );

      await tester.pumpWidget(const SizedBox.shrink());
    });

    testWidgets('polling stops when the screen leaves', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();
      final int afterMount = verifier.statusCalls;

      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump(const Duration(seconds: 30));

      expect(
        verifier.statusCalls,
        afterMount,
        reason:
            'a poll that outlives its screen is a radio wake nobody asked for',
      );
    });

    testWidgets('a failed poll is not shown to the user', (
      WidgetTester tester,
    ) async {
      verifier.statusThrows = true;
      await tester.pumpWidget(screen());
      await tester.pump();
      await tester.pump(const Duration(seconds: 5));

      expect(find.byType(QErrorView), findsNothing);
      expect(find.byType(QTextField), findsOneWidget);

      await tester.pumpWidget(const SizedBox.shrink());
    });
  });

  group('ONB6-T10 — the code field comes before the advice about it', () {
    testWidgets('the field precedes the guidance card', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();

      // **`QA-ONB-2` F7.** The field was built *after* the guidance card, and
      // `QFormLayout` scrolls its children while pinning the actions beneath them. So on a
      // handset the title, the mascot, the address block and the card filled the viewport,
      // the field fell below the fold, and "Verify my email" sat pinned directly under the
      // card — the screen read as having no input at all, on the step this ticket calls the
      // highest-abandonment one.
      //
      // Asserted as an ORDER, not as a pixel fold, on purpose: the fold moves with screen
      // height and text scale, so a coordinate would pass here and prove nothing about a
      // smaller phone. Note that `findsOneWidget` held throughout the defect — a widget
      // test surface has no fold — which is exactly why no existing test saw it.
      expect(
        tester.getTopLeft(find.byType(QTextField)).dy,
        lessThan(tester.getTopLeft(find.byType(QGuidanceSlot)).dy),
        reason:
            'the way through the screen must come before the advice about it',
      );

      await tester.pumpWidget(const SizedBox.shrink());
    });
  });

  group('ONB6-T07 — the code the screen claims to have sent is actually sent', () {
    testWidgets('opening the screen requests one', (WidgetTester tester) async {
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();

      expect(
        verifier.requestCalls,
        1,
        reason:
            'sign-up posts to /auth/sign-up/email and stops, and the only other caller of '
            'requestCode is this screen\'s Resend button — so without this the screen said '
            '"We sent a verification code to <address>" having sent nothing, then reported '
            'the code it never sent as expired',
      );
    });

    testWidgets('and only one, however often the screen rebuilds', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();
      // The countdown redraws this screen every second; a send per rebuild would spend the
      // server's five-a-minute allowance and invalidate the code already on its way.
      now = base.add(const Duration(seconds: 3));
      await tester.pump(const Duration(seconds: 3));
      await tester.pumpAndSettle();

      expect(verifier.requestCalls, 1);
    });

    testWidgets('a fresh code is not announced as expired', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();
      // Past one poll, which is where the banner used to appear.
      now = base.add(const Duration(seconds: 6));
      await tester.pump(const Duration(seconds: 6));
      await tester.pumpAndSettle();

      expect(find.text('That code has expired'), findsNothing);
    });
  });

  group('ONB6-T04 — resend, counted from the server (AC 3)', () {
    testWidgets('the countdown is shown and announced, then resend enables', (
      WidgetTester tester,
    ) async {
      verifier.resendAvailableAt = base.add(const Duration(seconds: 45));
      // The server is mid-countdown; the screen's opening send must not reset it.
      verifier.pinStatus = true;
      await tester.pumpWidget(screen());
      await tester.pump();
      await tester.pump();

      expect(find.textContaining('Resend email in 45s'), findsWidgets);

      now = base.add(const Duration(seconds: 46));
      await tester.pump(const Duration(seconds: 1));

      expect(find.text('Resend email'), findsOneWidget);

      await tester.pumpWidget(const SizedBox.shrink());
    });

    testWidgets('resending asks the server and announces it', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();
      await tester.pump();

      await tester.ensureVisible(find.text('Resend email'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Resend email'));
      await tester.pumpAndSettle();

      // Two: the screen now sends the first code when it opens, because nothing else in
      // the flow ever did, and this is the second.
      expect(verifier.requestCalls, 2);

      await tester.pumpWidget(const SizedBox.shrink());
    });
  });

  group(
    'ONB6-T05 — a wrong code is not a fault; an expired one is not a dead end',
    () {
      testWidgets('a wrong code explains and keeps the way forward (SF-19)', (
        WidgetTester tester,
      ) async {
        verifier.acceptsCode = false;
        await tester.pumpWidget(screen());
        await tester.pump();

        await tester.enterText(find.byType(TextField), '123456');
        await tester.tap(find.text('Verify my email'));
        await tester.pumpAndSettle();

        expect(find.textContaining("didn't match"), findsOneWidget);
        expect(find.textContaining('ask for a new one'), findsOneWidget);
        expect(find.textContaining('invalid'), findsNothing);

        await tester.pumpWidget(const SizedBox.shrink());
      });

      testWidgets(
        'a short code teaches the shape rather than reporting a failure',
        (WidgetTester tester) async {
          await tester.pumpWidget(screen());
          await tester.pump();

          await tester.enterText(find.byType(TextField), '123');
          await tester.tap(find.text('Verify my email'));
          await tester.pumpAndSettle();

          expect(
            find.text('The code is 6 digits. Please enter all of them.'),
            findsOneWidget,
          );
          expect(
            verifier.submitCalls,
            0,
            reason: 'a code that cannot be right is not worth a round trip',
          );

          await tester.pumpWidget(const SizedBox.shrink());
        },
      );

      testWidgets('an expired code offers a new one in one tap (AC 5, SF-26)', (
        WidgetTester tester,
      ) async {
        verifier.expiresAt = base.subtract(const Duration(minutes: 1));
        verifier.resendAvailableAt = base.subtract(const Duration(minutes: 1));
        // A genuinely expired code, which is the case this test is about — so the opening
        // send must not quietly replace it with a fresh one.
        verifier.pinStatus = true;
        await tester.pumpWidget(screen());
        await tester.pump();
        await tester.pump();

        expect(find.text('That code has expired'), findsOneWidget);
        expect(find.text('Send me a new code'), findsOneWidget);

        await tester.ensureVisible(find.text('Send me a new code'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Send me a new code'));
        await tester.pumpAndSettle();

        // Two, counting the one the screen sends on open.
        expect(verifier.requestCalls, 2);

        await tester.pumpWidget(const SizedBox.shrink());
      });

      testWidgets('a correct code advances', (WidgetTester tester) async {
        bool verified = false;
        await tester.pumpWidget(screen(onVerified: () => verified = true));
        await tester.pump();

        await tester.enterText(find.byType(TextField), '004821');
        await tester.tap(find.text('Verify my email'));
        await tester.pumpAndSettle();

        expect(verifier.submitted, <String>['004821']);
        expect(verified, isTrue);

        await tester.pumpWidget(const SizedBox.shrink());
      });
    },
  );

  group('ONB6-T06 — Change email reopens screen 5 (AC 4)', () {
    testWidgets('it is available from the start, not behind a failure', (
      WidgetTester tester,
    ) async {
      int changes = 0;
      await tester.pumpWidget(screen(onChangeEmail: () => changes++));
      await tester.pump();

      await tester.ensureVisible(find.text('Change email'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Change email'));
      await tester.pump();

      expect(
        changes,
        1,
        reason:
            'someone whose mail is slow should not have to fail first to find the way '
            'out',
      );

      await tester.pumpWidget(const SizedBox.shrink());
    });
  });

  group('ONB6-T07 — the shipped verifier refuses, and every scale holds', () {
    test('nothing is faked while the transport is missing', () async {
      const EmailVerifier shipped = UnavailableEmailVerifier();
      await expectLater(shipped.status(), throwsA(anything));
      await expectLater(shipped.requestCode(), throwsA(anything));
      await expectLater(shipped.submitCode('123456'), throwsA(anything));
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-6/verify-email',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => VerifyEmailScreen(
          email: 'juan@example.ph',
          verifier: _FakeVerifier(),
          onVerified: () {},
          onChangeEmail: () {},
          onBack: () {},
          clock: () => base,
        ),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'onb-6/verify-email-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => VerifyEmailScreen(
          email: 'juan@example.ph',
          verifier: _FakeVerifier(),
          onVerified: () {},
          onChangeEmail: () {},
          onBack: () {},
          clock: () => base,
        ),
      );
    });
  });
}

class _FakeVerifier implements EmailVerifier {
  bool isVerified = false;
  bool acceptsCode = true;
  bool statusThrows = false;
  DateTime? expiresAt = DateTime.utc(2026, 8, 27, 12, 5);
  DateTime? resendAvailableAt;

  /// Holds [expiresAt] and [resendAvailableAt] against [requestCode]'s own mutation.
  ///
  /// The screen sends the first code when it opens, so a test that arranges a server state
  /// before mounting — an expired code, a resend still counting down — would have it
  /// overwritten by that send before a single frame was drawn. Pinning lets those tests
  /// describe the server rather than race the screen.
  bool pinStatus = false;

  int statusCalls = 0;
  int requestCalls = 0;
  int submitCalls = 0;
  final List<String> submitted = <String>[];

  @override
  Future<EmailVerificationStatus> status() async {
    statusCalls++;
    if (statusThrows) throw StateError('offline');
    return EmailVerificationStatus(
      isVerified: isVerified,
      expiresAt: expiresAt,
      resendAvailableAt: resendAvailableAt,
    );
  }

  @override
  Future<EmailVerificationStatus> requestCode() async {
    requestCalls++;
    if (!pinStatus) {
      expiresAt = DateTime.utc(2026, 8, 27, 12, 10);
      resendAvailableAt = null;
    }
    return EmailVerificationStatus(
      isVerified: false,
      expiresAt: expiresAt,
      resendAvailableAt: resendAvailableAt,
    );
  }

  @override
  Future<bool> submitCode(String code) async {
    submitCalls++;
    submitted.add(code);
    return acceptsCode;
  }
}
