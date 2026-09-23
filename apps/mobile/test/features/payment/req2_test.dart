import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/payment/data/payment_client.dart';
import 'package:mobile/features/payment/domain/payment_outcome.dart';
import 'package:mobile/features/payment/presentation/screens/payment_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// REQ-2 — FR-REQ-06..09, NFR-OFF-07, INT-06.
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

  PaymentAttempt attemptOf(
    PaymentOutcome outcome, {
    String? reference,
    bool refunded = false,
  }) => PaymentAttempt(
    intentId: 'pi-1',
    outcome: outcome,
    amountPhp: 689,
    referenceNumber: reference,
    isRefunded: refunded,
  );

  Widget screen({
    PaymentAttempt? attempt,
    bool isAvailable = true,
    bool isSubmitting = false,
    bool canSubmit = true,
    String? policy,
    bool acknowledged = false,
    ValueChanged<bool>? onAcknowledge,
    VoidCallback? onHandOff,
    VoidCallback? onRetry,
    VoidCallback? onCheckAgain,
    VoidCallback? onViewReceipt,
    VoidCallback? onBack,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(
        key: ValueKey<String>('${attempt?.outcome.name}-$isAvailable'),
        body: PaymentScreen(
          amountPhp: 689,
          attempt: attempt,
          isAvailable: isAvailable,
          isSubmitting: isSubmitting,
          canSubmit: canSubmit,
          policy: policy,
          hasAcknowledgedPolicy: acknowledged,
          onAcknowledgePolicy: onAcknowledge,
          onBack: onBack ?? () {},
          onHandOff: onHandOff,
          onRetry: onRetry,
          onCheckAgain: onCheckAgain,
          onViewReceipt: onViewReceipt,
          onGetHelp: () {},
        ),
      ),
    ),
  );

  group('REQ2-T01 — the hand-off is signalled (AC 1, FR-REQ-06)', () {
    testWidgets('it says where the user is going, and how much', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(onHandOff: () {}));
      await tester.pump();

      expect(find.text("You're going to our payment page"), findsOneWidget);
      expect(find.textContaining('secure page'), findsOneWidget);
      expect(
        find.textContaining(
          "we'll tell you straight away whether it went through",
        ),
        findsOneWidget,
        reason:
            'the promise of a definite outcome is the user story in one sentence',
      );
      expect(
        find.textContaining('₱689'),
        findsOneWidget,
        reason:
            'the last thing read before leaving should be what will be charged',
      );
    });
  });

  group('REQ2-T02 — five distinct outcomes (AC 2, FR-REQ-07)', () {
    test('four map from a server status; the fifth is the client\'s', () {
      expect(PaymentOutcome.values, hasLength(5));
      expect(
        PaymentOutcome.fromStatus(PaymentStatus.succeeded),
        PaymentOutcome.succeeded,
      );
      expect(
        PaymentOutcome.fromStatus(PaymentStatus.failed),
        PaymentOutcome.failed,
      );
      expect(
        PaymentOutcome.fromStatus(PaymentStatus.cancelled),
        PaymentOutcome.cancelled,
      );
      for (final PaymentStatus waiting in <PaymentStatus>[
        PaymentStatus.pending,
        PaymentStatus.processing,
      ]) {
        expect(
          PaymentOutcome.fromStatus(waiting),
          PaymentOutcome.pending,
          reason: '${waiting.name}: the user needs one word for waiting',
        );
      }
      // There is no `timeout` on the server, and there could not be — a timeout is the
      // client deciding it has waited long enough (WN-046).
      expect(
        PaymentStatus.values.map((PaymentStatus s) => s.wireName),
        isNot(contains('timeout')),
      );
    });

    test('a refunded payment still counts as paid', () {
      expect(
        PaymentOutcome.fromStatus(PaymentStatus.refunded),
        PaymentOutcome.succeeded,
        reason:
            'a user whose money came back has certainly paid; telling them "not paid" is '
            'the ambiguity FR-REQ-07 exists to remove',
      );
    });

    testWidgets('each outcome has its own heading, icon and actions', (
      WidgetTester tester,
    ) async {
      const Map<PaymentOutcome, String> headings = <PaymentOutcome, String>{
        PaymentOutcome.succeeded: 'Paid — thank you',
        PaymentOutcome.failed: "That payment didn't go through",
        PaymentOutcome.cancelled: "You didn't complete the payment",
        PaymentOutcome.pending: "We're confirming your payment",
        PaymentOutcome.timedOut: "We don't have an answer yet",
      };

      final Set<IconData> icons = <IconData>{};
      for (final MapEntry<PaymentOutcome, String> entry in headings.entries) {
        await tester.pumpWidget(
          // Every handler supplied, as the route always does: an outcome screen whose
          // primary action is dead is the dead end SF-26 prohibits, and FND-1's button
          // refuses to render disabled without a reason (SF-08).
          screen(
            attempt: attemptOf(entry.key, reference: 'QL-1'),
            onRetry: () {},
            onCheckAgain: () {},
            onViewReceipt: () {},
          ),
        );
        await tester.pump();
        expect(find.text(entry.value), findsOneWidget, reason: entry.key.name);
        icons.add(
          tester
              .widget<Icon>(
                find.byWidgetPredicate((Widget w) => w is Icon && w.size == 32),
              )
              .icon!,
        );
      }
      expect(
        icons,
        hasLength(5),
        reason: 'an outcome distinguished only by colour fails SF-07',
      );
    });

    testWidgets('cancellation is not dressed as an error', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(attempt: attemptOf(PaymentOutcome.cancelled), onRetry: () {}),
      );
      await tester.pump();

      expect(find.textContaining('Nothing has been charged'), findsOneWidget);
      expect(
        find.textContaining('Your request is saved'),
        findsOneWidget,
        reason:
            'saying the work is not lost is what stops a cancelled payment becoming an '
            'abandoned request',
      );
      expect(
        find.byIcon(Icons.error_outline),
        findsNothing,
        reason:
            'a red screen for someone who changed their mind is the app blaming them',
      );
    });

    testWidgets('each outcome reports its own funnel step', (
      WidgetTester tester,
    ) async {
      for (final PaymentOutcome outcome in PaymentOutcome.values) {
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pump();
        sink.clear();
        await tester.pumpWidget(
          screen(
            attempt: attemptOf(outcome, reference: 'QL-1'),
            onRetry: () {},
            onCheckAgain: () {},
            onViewReceipt: () {},
          ),
        );
        await tester.pump();
        expect(
          sink.payloads.firstWhere(
            (Map<String, Object> p) => p['event'] == 'step_viewed',
          ),
          containsPair('step', 'payment_${outcome.name.toSnake()}'),
          reason:
              '${outcome.name}: OBJ-03 cannot report a payment funnel that collapses the '
              'outcomes into one step',
        );
      }
    });
  });

  group('REQ2-T03 — no duplicates, and no silent retry (AC 3, NFR-OFF-07)', () {
    test('a payment POST is never auto-retried by the transport', () {
      const NetworkPolicy policy = NetworkPolicy();
      expect(
        NetworkPolicy.idempotentMethods.contains('POST'),
        isFalse,
        reason:
            'FND-6 allow-lists the safe verbs, so this is a property of the transport '
            'rather than of anyone remembering — a retried payment POST is a second charge',
      );
      expect(
        policy.allowsAutomaticRetry(
          'POST',
          FailureMapper.of(FailureKind.timeout),
        ),
        isFalse,
      );
      expect(
        policy.allowsAutomaticRetry(
          'GET',
          FailureMapper.of(FailureKind.timeout),
        ),
        isTrue,
        reason: 'checking the status is safe and should recover on its own',
      );
    });

    test('the guard refuses a second submission while one is in flight', () {
      final PaymentSubmissionGuard guard = PaymentSubmissionGuard();
      expect(guard.begin('appt-1'), isTrue);
      expect(
        guard.begin('appt-1'),
        isFalse,
        reason:
            'the double tap the criterion names, on a screen where nothing has '
            'visibly happened yet',
      );

      guard.end('appt-1', succeeded: false);
      expect(
        guard.begin('appt-1'),
        isTrue,
        reason:
            'a failure the user chooses to retry is what FR-REQ-07 permits — the tap is '
            'the explicit confirmation',
      );
    });

    test('a succeeded payment latches, permanently', () {
      final PaymentSubmissionGuard guard = PaymentSubmissionGuard();
      guard.begin('appt-1');
      guard.end('appt-1', succeeded: true);

      expect(guard.hasPaid('appt-1'), isTrue);
      expect(
        guard.begin('appt-1'),
        isFalse,
        reason:
            'a payment that went through must not be submittable again, even after the '
            'user navigates back to the screen',
      );
      expect(guard.canSubmit('appt-2'), isTrue);
    });

    testWidgets('the control is dead while a submission is in flight', (
      WidgetTester tester,
    ) async {
      int handoffs = 0;
      await tester.pumpWidget(
        screen(isSubmitting: true, onHandOff: () => handoffs++),
      );
      await tester.pump();

      // While submitting, the control renders its **loading** label — the action's own
      // name is not on screen to be tapped, which is the strongest form of the guard.
      expect(find.text('Setting up your payment'), findsWidgets);
      expect(find.text('Go to the payment page'), findsNothing);
      expect(handoffs, 0);
    });

    testWidgets('a pending payment offers no way to pay again', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(attempt: attemptOf(PaymentOutcome.pending), onRetry: () {}),
      );
      await tester.pump();

      expect(
        find.text('Try paying again'),
        findsNothing,
        reason:
            'a second payment while the first is in flight is how someone is charged '
            'twice, and a retry button here is what invites it',
      );
      expect(PaymentOutcome.pending.offersRetry, isFalse);
      expect(PaymentOutcome.timedOut.offersRetry, isFalse);
      expect(PaymentOutcome.failed.offersRetry, isTrue);
    });

    testWidgets('the timeout screen says not to pay again', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(
          attempt: attemptOf(PaymentOutcome.timedOut),
          onCheckAgain: () {},
        ),
      );
      await tester.pump();

      expect(find.textContaining("Don't pay again"), findsOneWidget);
      expect(
        find.text('Check again'),
        findsOneWidget,
        reason: 'a GET, and the copy says it is not a second payment',
      );
      expect(find.text('Try paying again'), findsNothing);
    });
  });

  group('REQ2-T04 — a reference and a receipt (AC 4, FR-REQ-08)', () {
    testWidgets('success shows the reference and offers the receipt', (
      WidgetTester tester,
    ) async {
      int receipts = 0;
      await tester.pumpWidget(
        screen(
          attempt: attemptOf(
            PaymentOutcome.succeeded,
            reference: 'QL-PAY-2026-0901-0042',
          ),
          onViewReceipt: () => receipts++,
        ),
      );
      await tester.pump();

      expect(
        find.text('Reference number QL-PAY-2026-0901-0042'),
        findsOneWidget,
      );
      await tester.tap(find.text('View receipt'));
      await tester.pumpAndSettle();
      expect(receipts, 1);
    });

    testWidgets('with no receipt screen wired, no receipt button is drawn', (
      WidgetTester tester,
    ) async {
      // The route passed a null handler, which drew "View receipt" permanently disabled.
      await tester.pumpWidget(
        screen(
          attempt: attemptOf(
            PaymentOutcome.succeeded,
            reference: 'QL-PAY-2026-0901-0042',
          ),
        ),
      );
      await tester.pump();

      expect(find.text('View receipt'), findsNothing);
      expect(find.text('Back to my request'), findsOneWidget);
    });

    testWidgets('with no reference yet, it says so rather than inventing one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(attempt: attemptOf(PaymentOutcome.succeeded), onBack: () {}),
      );
      await tester.pump();

      expect(
        find.textContaining('reference number is on its way'),
        findsOneWidget,
        reason:
            'an invented reference is worse than none — the user writes it down and it '
            'matches nothing',
      );
      expect(
        find.text('View receipt'),
        findsNothing,
        reason: 'there is no receipt to retrieve without a reference',
      );
    });

    testWidgets('a refund is stated on the success screen', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(
          attempt: attemptOf(
            PaymentOutcome.succeeded,
            reference: 'QL-1',
            refunded: true,
          ),
          onViewReceipt: () {},
        ),
      );
      await tester.pump();
      expect(find.text('This payment was refunded.'), findsOneWidget);
      expect(find.text('Paid — thank you'), findsOneWidget);
    });

    test('a parsed attempt keeps the reference and the checkout URL', () {
      final PaymentAttempt? parsed = PaymentAttempt.fromJson(<String, Object?>{
        'paymentIntentId': 'pi-9',
        'status': 'succeeded',
        'totalFeePhp': 689,
        'referenceNumber': 'QL-9',
        'checkoutUrl': 'https://pay.example.com/x',
      });
      expect(parsed!.intentId, 'pi-9');
      expect(parsed.outcome, PaymentOutcome.succeeded);
      expect(parsed.amountPhp, 689);
      expect(parsed.hasReceipt, isTrue);
      expect(parsed.checkoutUrl, 'https://pay.example.com/x');

      expect(
        PaymentAttempt.fromJson(<String, Object?>{'status': 'succeeded'}),
        isNull,
        reason: 'an attempt with no id cannot be checked on later',
      );
      expect(
        PaymentAttempt.fromJson(<String, Object?>{
          'paymentIntentId': 'x',
          'status': 'something_new',
        }),
        isNull,
        reason:
            'an unrecognised status must not resolve to a known outcome — the one thing '
            'this screen may never guess at is whether the user paid',
      );
    });
  });

  group('REQ2-T05 — the cancellation policy, before confirmation (AC 5)', () {
    testWidgets('the terms are stated and acknowledged before paying', (
      WidgetTester tester,
    ) async {
      bool acknowledged = false;
      int handoffs = 0;
      await tester.pumpWidget(
        screen(
          policy: 'Cancel free up to 24 hours before.',
          acknowledged: acknowledged,
          onAcknowledge: (bool next) => acknowledged = next,
          onHandOff: () => handoffs++,
        ),
      );
      await tester.pump();

      expect(find.text('If you need to cancel or move this'), findsOneWidget);
      expect(find.text('Cancel free up to 24 hours before.'), findsOneWidget);

      await tester.tap(
        find.text('Go to the payment page'),
        warnIfMissed: false,
      );
      await tester.pumpAndSettle();
      expect(
        handoffs,
        0,
        reason:
            'stated plainly BEFORE confirmation, and acknowledged rather than assumed',
      );

      // The whole row is the target, not the box — a 20 dp checkbox is below the SF-10
      // floor and `CheckboxListTile` owns the gesture. `.first` because the label appears
      // twice: once on the row, once as the disabled action's reason, which is the button
      // telling the user exactly what is missing (SF-08).
      final Finder acknowledgement = find
          .text('I understand the cancellation terms')
          .first;
      await tester.ensureVisible(acknowledgement);
      await tester.pumpAndSettle();
      await tester.tap(acknowledgement);
      await tester.pumpAndSettle();
      expect(acknowledged, isTrue);
    });

    testWidgets('with no policy supplied, none is invented', (
      WidgetTester tester,
    ) async {
      int handoffs = 0;
      await tester.pumpWidget(screen(onHandOff: () => handoffs++));
      await tester.pump();

      expect(
        find.textContaining("We'll show the cancellation and reschedule terms"),
        findsOneWidget,
      );
      for (final String guess in <String>['24 hours', 'refund', 'free']) {
        expect(
          find.textContaining(guess),
          findsNothing,
          reason:
              '$guess: a refund policy the Developer wrote is one the user would '
              'hold them to (WN-046)',
        );
      }
      // Nothing to acknowledge, so nothing blocks the hand-off.
      await tester.tap(find.text('Go to the payment page'));
      await tester.pumpAndSettle();
      expect(handoffs, 1);
    });
  });

  group('REQ2-T06 — the gateway is not configured, and says so (INT-06)', () {
    testWidgets('no payment control, and a way to a human', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(isAvailable: false));
      await tester.pump();

      expect(
        find.text("We can't take payments in the app yet"),
        findsOneWidget,
      );
      expect(find.text('Go to the payment page'), findsNothing);
      expect(find.text('Get help with this'), findsOneWidget);
    });

    test('the shipped client refuses both calls', () {
      const PaymentClient client = UnavailablePaymentClient();
      expect(client.start('appt-1'), throwsA(anything));
      expect(client.status('appt-1'), throwsA(anything));
    });
  });

  group('REQ2-T07 — pending resolves rather than hanging (technical note)', () {
    test('the wait is bounded, at SF-23\'s floor', () {
      expect(
        PaymentPolling.limit,
        const Duration(minutes: 5),
        reason:
            'the same number the rest of the product uses, so waiting feels consistent',
      );
      final DateTime started = DateTime.utc(2026, 9, 1, 12);
      expect(
        PaymentPolling.hasTimedOut(
          started,
          started.add(const Duration(minutes: 4)),
        ),
        isFalse,
      );
      expect(
        PaymentPolling.hasTimedOut(started, started.add(PaymentPolling.limit)),
        isTrue,
      );
    });

    test('polling is not a tight loop', () {
      expect(
        PaymentPolling.interval,
        greaterThanOrEqualTo(const Duration(seconds: 1)),
        reason:
            'PERF-08 bounds battery, and a payment that settles in three seconds is not '
            'helped by being asked ten times a second',
      );
      expect(PaymentOutcome.pending.resolvesByPolling, isTrue);
      expect(PaymentOutcome.timedOut.resolvesByPolling, isFalse);
    });
  });

  group('REQ2-T08 — every scale, and the pseudo-locale', () {
    testWidgets('the hand-off at 100 / 150 / 200 %', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/handoff',
        chrome: PumpChrome.page,
        builder: (BuildContext context) =>
            PaymentScreen(amountPhp: 689, onBack: () {}, onHandOff: () {}),
      );
    });

    testWidgets('the success outcome too', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/succeeded',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => PaymentScreen(
          amountPhp: 689,
          attempt: attemptOf(PaymentOutcome.succeeded, reference: 'QL-1'),
          onBack: () {},
          onViewReceipt: () {},
        ),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'req-2/timed-out-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => PaymentScreen(
          amountPhp: 689,
          attempt: attemptOf(PaymentOutcome.timedOut),
          onBack: () {},
          onCheckAgain: () {},
        ),
      );
    });
  });
}

extension on String {
  /// `timedOut` → `timed_out`, matching the analytics step names.
  String toSnake() => replaceAllMapped(
    RegExp('[A-Z]'),
    (Match m) => '_${m.group(0)!.toLowerCase()}',
  );
}
