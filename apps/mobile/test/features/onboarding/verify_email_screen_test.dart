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
import '../task2_geometry.dart';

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

          // No eyebrow (`NPH-OB-1` AC8): it repeated the headline.
          expect(find.text('Verify your account'), findsNothing);
          expect(find.text('VERIFY YOUR ACCOUNT'), findsNothing);
          expect(find.text('Verify your email.'), findsOneWidget);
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
                'We sent a verification code to juan@example.ph. '
                'Enter the 6-digit code from the email to confirm your email '
                'address.',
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

        await tester.enterText(find.byType(EditableText), '12ab34567');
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
      expect(find.byType(QOtpField), findsOneWidget);

      await tester.pumpWidget(const SizedBox.shrink());
    });
  });

  group('ONB6-T04 — resend, counted from the server (AC 3)', () {
    testWidgets('the countdown is shown and announced, then resend enables', (
      WidgetTester tester,
    ) async {
      verifier.resendAvailableAt = base.add(const Duration(seconds: 45));
      await tester.pumpWidget(screen());
      await tester.pump();
      await tester.pump();

      // The label is steady and the countdown is the control's stated reason for being
      // unavailable, so the same sentence is not printed twice.
      expect(find.text('Resend email'), findsOneWidget);
      expect(
        find.textContaining('You can ask for a new code in 0:45'),
        findsOneWidget,
      );

      now = base.add(const Duration(seconds: 46));
      await tester.pump(const Duration(seconds: 1));

      expect(find.text('Resend email'), findsOneWidget);
      expect(find.textContaining('You can ask for a new code'), findsNothing);

      await tester.pumpWidget(const SizedBox.shrink());
    });

    testWidgets('a long wait reads m:ss, the form the login code screen uses '
        '(MQA-1 F5)', (WidgetTester tester) async {
      verifier.resendAvailableAt = base.add(const Duration(seconds: 286));
      await tester.pumpWidget(screen());
      await tester.pump();
      await tester.pump();

      expect(
        find.textContaining('You can ask for a new code in 4:46'),
        findsOneWidget,
      );
      expect(find.textContaining('286s'), findsNothing);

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

      expect(verifier.requestCalls, 1);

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

        await tester.enterText(find.byType(EditableText), '123456');
        await tester.tap(find.byKey(const Key('verify-email-primary')));
        await tester.pumpAndSettle();

        expect(find.textContaining("didn't match"), findsOneWidget);
        expect(find.textContaining('ask for a new one'), findsOneWidget);
        expect(find.textContaining('invalid'), findsNothing);

        await tester.pumpWidget(const SizedBox.shrink());
      });

      testWidgets('a short code cannot be submitted at all (SF-08)', (
        WidgetTester tester,
      ) async {
        await tester.pumpWidget(screen());
        await tester.pump();

        await tester.enterText(find.byType(EditableText), '123');
        await tester.pump();

        // **Stronger than the message it replaces.** The screen used to accept a
        // three-digit code and then explain that it wanted six; now Continue stays
        // unavailable and says why, which teaches the shape before the mistake rather
        // than after it.
        final QButton submit = tester.widget<QButton>(
          find.byKey(const Key('verify-email-primary')),
        );
        expect(submit.onPressed, isNull);
        expect(submit.disabledReason, 'Enter all 6 digits to continue.');
        expect(verifier.submitCalls, 0);
      });

      testWidgets('CONDEV10-T02 no code sent yet is not "expired" (PAL-89)', (
        WidgetTester tester,
      ) async {
        // A fresh account: the server has no active code, which it reports as no expiry,
        // exactly as it reports a lapsed one.
        verifier.expiresAt = null;
        await tester.pumpWidget(screen());
        await tester.pump();
        await tester.pump();

        expect(find.text('That code has expired'), findsNothing);
        expect(find.text('Resend email'), findsOneWidget);

        await tester.pumpWidget(const SizedBox.shrink());
      });

      testWidgets('CONDEV10-T03 a code this screen sent that then lapses is '
          '"expired"', (WidgetTester tester) async {
        verifier.expiresAt = null;
        await tester.pumpWidget(screen());
        await tester.pump();
        await tester.pump();
        await tester.ensureVisible(find.text('Resend email'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Resend email'));
        await tester.pumpAndSettle();
        expect(find.text('That code has expired'), findsNothing);

        // The code lapses: the server's answer goes back to no expiry.
        verifier.expiresAt = null;
        await tester.pump(const Duration(seconds: 6));
        await tester.pump();

        expect(find.text('That code has expired'), findsOneWidget);

        await tester.pumpWidget(const SizedBox.shrink());
      });

      testWidgets('an expired code offers a new one in one tap (AC 5, SF-26)', (
        WidgetTester tester,
      ) async {
        verifier.expiresAt = base.subtract(const Duration(minutes: 1));
        verifier.resendAvailableAt = base.subtract(const Duration(minutes: 1));
        await tester.pumpWidget(screen());
        await tester.pump();
        await tester.pump();

        expect(find.text('That code has expired'), findsOneWidget);
        expect(find.text('Send me a new code'), findsOneWidget);

        await tester.ensureVisible(find.text('Send me a new code'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Send me a new code'));
        await tester.pumpAndSettle();

        expect(verifier.requestCalls, 1);

        await tester.pumpWidget(const SizedBox.shrink());
      });

      testWidgets('a correct code advances', (WidgetTester tester) async {
        bool verified = false;
        await tester.pumpWidget(screen(onVerified: () => verified = true));
        await tester.pump();

        await tester.enterText(find.byType(EditableText), '004821');
        await tester.tap(find.byKey(const Key('verify-email-primary')));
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
    testWidgets('disabled open-email action retains an explanation', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();
      final QButton action = tester.widget<QButton>(
        find.byKey(const Key('verify-email-open-action')),
      );
      expect(action.onPressed, isNull);
      expect(action.disabledReason, isNotNull);
      expect(action.disabledReason, isNotEmpty);
    });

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
        surfaceSize: const Size(390, 844),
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

    testWidgets('390x844 keeps the title, guidance, and action separated', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();

      final Rect header = tester.getRect(
        find.byKey(const Key('verify-email-header')),
      );
      final Rect title = tester.getRect(
        find.byKey(const Key('verify-email-title')),
      );
      final Rect recovery = tester.getRect(
        find.byKey(const Key('verify-email-recovery-actions')),
      );
      expectInsideTask2Surface(title);
      expect(header.top, greaterThanOrEqualTo(0));
      expect(header.bottom, lessThanOrEqualTo(title.top));
      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));

      // The recovery links sit with the code boxes, above the actions — see
      // `VerifyEmailContent` on why they moved there.
      expect(title.bottom, lessThanOrEqualTo(recovery.top));

      // The page scrolls, so the actions are reached rather than always on screen.
      await tester.scrollUntilVisible(
        find.byKey(const Key('verify-email-open-action')),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      final Rect open = tester.getRect(
        find.byKey(const Key('verify-email-open-action')),
      );
      final Rect guidance = tester.getRect(
        find.byKey(const Key('verify-email-last-content')),
      );
      expectInsideTask2Surface(open);
      expectVerticallySeparated(guidance, open);
      expect(open.bottom, lessThanOrEqualTo(844));
      expect(tester.takeException(), isNull);
    });

    testWidgets('available Open Email is enabled and invokes its callback', (
      WidgetTester tester,
    ) async {
      int opens = 0;
      await tester.pumpWidget(
        screen(
          onOpenEmailApp: () async {
            opens++;
          },
        ),
      );
      await tester.pumpAndSettle();
      final QButton open = tester.widget<QButton>(
        find.byKey(const Key('verify-email-open-action')),
      );
      expect(open.onPressed, isNotNull);
      expect(open.disabledReason, isNull);
      // The page scrolls, so the action has to be reached before it can be pressed.
      await tester.scrollUntilVisible(
        find.byKey(const Key('verify-email-open-action')),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('verify-email-open-action')));
      await tester.pump();
      expect(opens, 1);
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
    expiresAt = DateTime.utc(2026, 8, 27, 12, 10);
    resendAvailableAt = null;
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
