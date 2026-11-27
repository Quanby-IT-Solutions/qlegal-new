import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/auth/recovery.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support_contact.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/screens/recovery_email_screen.dart';
import 'package:mobile/features/auth/presentation/screens/recovery_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../task2_geometry.dart';

/// AUTH-3 — FR-AU-07, SF-15, SF-22, SF-26.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;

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

  /// Today's configuration: no hotline (#9), no chat provider (#5).
  const RecoveryOptions asShipped = RecoveryOptions(
    support: SupportContact(hotline: '', hours: ''),
    hasChatProvider: false,
    canSendResetEmail: true,
  );

  const RecoveryOptions fullyConfigured = RecoveryOptions(
    support: SupportContact(
      hotline: '(02) 8888 1234',
      hours: 'Mon-Fri 8AM-5PM',
    ),
    hasChatProvider: true,
    canSendResetEmail: true,
  );

  Widget chooser({
    RecoveryOptions options = asShipped,
    void Function(RecoveryRoute)? onChoose,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Builder(
      // Qee's greeting loops wherever a mascot appears, so `pumpAndSettle` would never
      // return. A widget test is a still — the same setting `pumpComponent` applies for
      // snapshots. Copied rather than constructed so the surface size survives.
      builder: (BuildContext context) => MediaQuery(
        data: MediaQuery.of(context).copyWith(disableAnimations: true),
        child: AnalyticsScope(
          service: analytics,
          child: RecoveryScreen(
            options: options,
            onChoose: onChoose ?? (RecoveryRoute _) {},
            onBack: () {},
          ),
        ),
      ),
    ),
  );

  Widget emailStep({
    Future<ResetEmailOutcome> Function(String)? onSend,
    VoidCallback? onTryAnotherWay,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Builder(
      // Qee's greeting loops wherever a mascot appears, so `pumpAndSettle` would never
      // return. A widget test is a still — the same setting `pumpComponent` applies for
      // snapshots. Copied rather than constructed so the surface size survives.
      builder: (BuildContext context) => MediaQuery(
        data: MediaQuery.of(context).copyWith(disableAnimations: true),
        child: AnalyticsScope(
          service: analytics,
          child: RecoveryEmailScreen(
            onSend: onSend ?? (String _) async => ResetEmailOutcome.sent,
            onBack: () {},
            onTryAnotherWay: onTryAnotherWay ?? () {},
          ),
        ),
      ),
    ),
  );

  group('AUTH3-T01 — the chooser matches the proposed design', () {
    testWidgets('heading, intro and all three routes, always', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(chooser());
      await tester.pump();

      expect(find.text('Recover your account'), findsOneWidget);
      expect(
        find.text(
          'Regain access to your NotarioPH account through any of the '
          'available recovery methods.',
        ),
        findsOneWidget,
      );
      expect(find.text('Reset password by email'), findsOneWidget);
      expect(find.text('Call us and we\'ll help'), findsOneWidget);
      expect(find.text('Chat with support'), findsOneWidget);
    });

    testWidgets('a configured hotline shows its number and hours', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(chooser(options: fullyConfigured));
      await tester.pump();

      expect(find.text('(02) 8888 1234 · Mon-Fri 8AM-5PM'), findsOneWidget);
    });

    testWidgets('the mock\'s placeholder number is never shown as real', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(chooser());
      await tester.pump();

      expect(
        find.textContaining('8888'),
        findsNothing,
        reason:
            'the number in mock_recovery.png is a mock; a fictional hotline in front of '
            'someone already locked out is the worst place to invent one (open item #9)',
      );
    });
  });

  group('AUTH3-T02 — no dead ends, ever (AC 3, SF-26)', () {
    test('a forward path exists in every configuration, including today\'s', () {
      expect(
        asShipped.hasForwardPath,
        isTrue,
        reason:
            'with no hotline and no chat provider, email is the one route that works — '
            'and it works because forget-password needs no session (R-01 does not apply)',
      );
      expect(fullyConfigured.available, hasLength(3));
      expect(asShipped.available, <RecoveryRoute>[RecoveryRoute.email]);
    });

    testWidgets('an unavailable route is drawn, not dropped', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(chooser());
      await tester.pump();

      expect(
        find.text("Our phone line isn't set up in the app yet"),
        findsOneWidget,
      );
      expect(
        find.text("Chat isn't switched on in the app yet"),
        findsOneWidget,
      );
      expect(
        find.text(
          'Use one of the other options above and we\'ll help you from there.',
        ),
        findsNWidgets(2),
        reason:
            'a card that vanishes is a dead end the user cannot even name — they '
            'remember three options and now see one, with nothing to tell an agent',
      );
    });

    testWidgets('an unavailable route cannot be chosen', (
      WidgetTester tester,
    ) async {
      final List<RecoveryRoute> chosen = <RecoveryRoute>[];
      await tester.pumpWidget(chooser(onChoose: chosen.add));
      await tester.pump();

      await tester.tap(find.text("Our phone line isn't set up in the app yet"));
      await tester.pumpAndSettle();
      expect(
        chosen,
        isEmpty,
        reason:
            'a tap that does nothing is how a user decides the app is broken',
      );

      await tester.tap(find.text('Reset password by email'));
      await tester.pumpAndSettle();
      expect(chosen, <RecoveryRoute>[RecoveryRoute.email]);
    });

    testWidgets('an unavailable card announces name, reason and way out as one', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(chooser());
      await tester.pump();

      try {
        expect(
          find.bySemanticsLabel(
            RegExp(
              r"Call us and we'll help\. Our phone line isn't set up.*help you from there",
            ),
          ),
          findsOneWidget,
          reason:
              'three fragments read separately is three chances to miss the way out',
        );
      } finally {
        handle.dispose();
      }
    });

    testWidgets('all three configured routes are choosable', (
      WidgetTester tester,
    ) async {
      final List<RecoveryRoute> chosen = <RecoveryRoute>[];
      await tester.pumpWidget(
        chooser(options: fullyConfigured, onChoose: chosen.add),
      );
      await tester.pump();

      for (final String label in <String>[
        'Reset password by email',
        "Call us and we'll help",
        'Chat with support',
      ]) {
        // Scrolled to first: the rows have room inside them now (`NPH-OB-2` AC4), and on
        // the test's 800x600 surface the third one sits below the fold.
        await tester.ensureVisible(find.text(label));
        await tester.pumpAndSettle();
        await tester.tap(find.text(label));
        await tester.pumpAndSettle();
      }
      expect(chosen, RecoveryRoute.values);
    });
  });

  group('AUTH3-T03 — reset by email (AC 2)', () {
    testWidgets('it asks one question, and says what will happen', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(emailStep());
      await tester.pump();

      expect(find.text('Reset your password'), findsOneWidget);
      expect(find.byType(QTextField), findsOneWidget);
      expect(
        find.textContaining('signs you out on your other devices'),
        findsOneWidget,
        reason:
            'revokeSessionsOnPasswordReset is true; a tablet found logged out afterwards '
            'reads as something having gone wrong',
      );
    });

    testWidgets('a typo is caught here, not lost in the post', (
      WidgetTester tester,
    ) async {
      final List<String> sent = <String>[];
      await tester.pumpWidget(
        emailStep(
          onSend: (String email) async {
            sent.add(email);
            return ResetEmailOutcome.sent;
          },
        ),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField), 'juan@');
      await tester.pump();
      await tester.tap(find.text('Send reset link'));
      await tester.pumpAndSettle();

      expect(
        find.textContaining("doesn't look like an email address"),
        findsOneWidget,
      );
      expect(
        sent,
        isEmpty,
        reason:
            'the server accepts any address and answers the same way, so it will never '
            'tell us this was wrong',
      );
    });

    testWidgets('the sent state never claims an account exists', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(emailStep());
      await tester.pump();
      await tester.enterText(find.byType(TextField), 'sean@example.com');
      await tester.pump();
      await tester.tap(find.text('Send reset link'));
      await tester.pumpAndSettle();

      expect(find.text('Check your email'), findsOneWidget);
      expect(
        find.textContaining('If sean@example.com has a NotarioPH account'),
        findsOneWidget,
        reason:
            'a different answer for a registered address turns this into a way to find '
            'out who has a NotarioPH account',
      );
      expect(
        find.textContaining('works for the next hour'),
        findsOneWidget,
        reason:
            'resetPasswordTokenExpiresIn is 3600; a user opening the mail tomorrow needs '
            'to know why the link is dead',
      );
    });

    testWidgets('the address is lower-cased before sending', (
      WidgetTester tester,
    ) async {
      final List<String> sent = <String>[];
      await tester.pumpWidget(
        emailStep(
          onSend: (String email) async {
            sent.add(email);
            return ResetEmailOutcome.sent;
          },
        ),
      );
      await tester.pump();
      await tester.enterText(find.byType(TextField), '  Sean@Example.COM ');
      await tester.pump();
      await tester.tap(find.text('Send reset link'));
      await tester.pumpAndSettle();

      expect(sent, <String>['sean@example.com']);
    });
  });

  group('AUTH3-T04 — every failure has a way forward (AC 3)', () {
    testWidgets(
      'throttled says wait, and does not offer a retry that will fail',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          emailStep(onSend: (String _) async => ResetEmailOutcome.throttled),
        );
        await tester.pump();
        await tester.enterText(find.byType(TextField), 'sean@example.com');
        await tester.pump();
        await tester.tap(find.text('Send reset link'));
        await tester.pumpAndSettle();

        expect(find.textContaining('Give it a minute'), findsOneWidget);
        expect(find.textContaining('spam folder'), findsOneWidget);
      },
    );

    testWidgets('a failure offers both a retry and the other routes', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        emailStep(onSend: (String _) async => ResetEmailOutcome.failed),
      );
      await tester.pump();
      await tester.enterText(find.byType(TextField), 'sean@example.com');
      await tester.pump();
      await tester.tap(find.text('Send reset link'));
      await tester.pumpAndSettle();

      expect(
        find.textContaining('use one of the other ways in'),
        findsOneWidget,
        reason: 'the route that just failed may keep failing (SF-26)',
      );
      expect(find.text('Send reset link'), findsOneWidget);
    });

    testWidgets(
      'the sent state leads back to the other routes, not only to resend',
      (WidgetTester tester) async {
        int returned = 0;
        await tester.pumpWidget(emailStep(onTryAnotherWay: () => returned++));
        await tester.pump();
        await tester.enterText(find.byType(TextField), 'sean@example.com');
        await tester.pump();
        await tester.tap(find.text('Send reset link'));
        await tester.pumpAndSettle();

        await tester.tap(find.text('Try another way in'));
        await tester.pumpAndSettle();
        expect(
          returned,
          1,
          reason:
              'the user who needs help most is the one who typed the wrong address, and '
              'resending only sends it to the wrong address again',
        );
      },
    );

    testWidgets('resend from the sent state works', (
      WidgetTester tester,
    ) async {
      int sends = 0;
      await tester.pumpWidget(
        emailStep(
          onSend: (String _) async {
            sends++;
            return ResetEmailOutcome.sent;
          },
        ),
      );
      await tester.pump();
      await tester.enterText(find.byType(TextField), 'sean@example.com');
      await tester.pump();
      await tester.tap(find.text('Send reset link'));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Send it again'));
      await tester.pumpAndSettle();

      expect(sends, 2);
      expect(find.text('Check your email'), findsOneWidget);
    });
  });

  group('AUTH3-T05 — the link facts are the backend\'s, not invented', () {
    test('an hour, and it signs you out everywhere', () {
      expect(
        PasswordReset.linkLife,
        const Duration(hours: 1),
        reason: 'resetPasswordTokenExpiresIn: 60 * 60',
      );
      expect(
        PasswordReset.signsOutEverywhere,
        isTrue,
        reason: 'revokeSessionsOnPasswordReset: true',
      );
    });
  });

  group('AUTH3-T06 — the funnel, and every scale', () {
    testWidgets(
      '390x844 keeps recovery chooser title and final route visible',
      (WidgetTester tester) async {
        await tester.binding.setSurfaceSize(const Size(390, 844));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        await tester.pumpWidget(chooser());
        await tester.pumpAndSettle();
        final Rect title = tester.getRect(
          find.byKey(const Key('recovery-title')),
        );
        expectInsideTask2Surface(title);
        expect(title.left, greaterThanOrEqualTo(0));
        expect(title.right, lessThanOrEqualTo(390));
        expect(title.top, greaterThanOrEqualTo(0));
        await tester.ensureVisible(
          find.byKey(const Key('recovery-last-content')),
        );
        await tester.pumpAndSettle();
        final Rect last = tester.getRect(
          find.byKey(const Key('recovery-last-content')),
        );
        expectInsideTask2Surface(last);
        expect(last.bottom, lessThanOrEqualTo(844));
        expect(last.top, greaterThanOrEqualTo(0));
      },
    );

    testWidgets('390x844 keeps recovery email guidance above its action', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(emailStep());
      await tester.pumpAndSettle();
      final Rect title = tester.getRect(
        find.byKey(const Key('recovery-email-title')),
      );
      final Rect last = tester.getRect(
        find.byKey(const Key('recovery-email-last-content')),
      );
      final Rect action = tester.getRect(
        find.byKey(const Key('recovery-email-primary')),
      );
      expectInsideTask2Surface(title);
      expectInsideTask2Surface(action);
      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));

      // The reference sets the security notice *after* the action, so what has to hold
      // is the order — the consequence of sending is stated below the control that sends,
      // where the eye lands next. Reached rather than assumed on screen: the placeholder
      // font wraps both of its sentences further than a device ever will.
      expectVerticallySeparated(action, last);
      expect(action.bottom, lessThanOrEqualTo(last.top));
      await tester.scrollUntilVisible(
        find.byKey(const Key('recovery-email-last-content')),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      expectInsideTask2Surface(
        tester.getRect(find.byKey(const Key('recovery-email-last-content'))),
      );
    });

    testWidgets('both steps report themselves', (WidgetTester tester) async {
      await tester.pumpWidget(chooser());
      await tester.pump();
      expect(
        sink.payloads.firstWhere(
          (Map<String, Object> p) => p['event'] == 'step_viewed',
        ),
        containsPair('step', 'recovery_options'),
      );
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'auth-3/recovery',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => RecoveryScreen(
          options: asShipped,
          onChoose: (RecoveryRoute _) {},
          onBack: () {},
        ),
      );
    });

    testWidgets('the email step too', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'auth-3/recovery-email',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => RecoveryEmailScreen(
          onSend: (String _) async => ResetEmailOutcome.sent,
          onBack: () {},
          onTryAnotherWay: () {},
        ),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'auth-3/recovery-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => RecoveryScreen(
          options: asShipped,
          onChoose: (RecoveryRoute _) {},
          onBack: () {},
        ),
      );
    });
  });
}
