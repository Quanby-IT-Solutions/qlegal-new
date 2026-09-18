import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/payment/domain/payment_outcome.dart';
import 'package:mobile/features/payment/presentation/screens/payment_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// QA-PAY-1 — the outcomes that had no picture.
///
/// The ticket's definition of done asks for **all five outcomes captured**, and the build's
/// own tests already assert the behaviour of every one of them thoroughly. What they do not
/// do is render them: the payment screen writes three evidence stems in total —
/// `req-2/handoff`, `req-2/succeeded`, and `req-2/timed-out-pseudo`.
///
/// So of the five outcomes, `succeeded` had a capture, `timedOut` had one **only in the
/// pseudo-locale** (accented and padded, which is not what a reviewer is checking copy
/// against), and `failed`, `cancelled` and `pending` had none at all. The two guard states
/// the criteria turn on — an unconfigured gateway and an unacknowledged policy — had none
/// either.
///
/// This file renders the gap. It asserts nothing the existing tests already assert; the
/// evidence is the point.
void main() {
  PaymentAttempt attemptOf(PaymentOutcome outcome, {String? reference}) =>
      PaymentAttempt(
        intentId: 'pi-1',
        outcome: outcome,
        amountPhp: 689,
        referenceNumber: reference,
      );

  Widget payment({
    PaymentOutcome? outcome,
    bool isAvailable = true,
    String? policy,
    bool hasAcknowledgedPolicy = false,
  }) => PaymentScreen(
    amountPhp: 689,
    attempt: outcome == null ? null : attemptOf(outcome, reference: 'QL-1'),
    isAvailable: isAvailable,
    policy: policy,
    hasAcknowledgedPolicy: hasAcknowledgedPolicy,
    onBack: () {},
    onHandOff: () {},
    onRetry: () {},
    onCheckAgain: () {},
    onViewReceipt: () {},
    onAcknowledgePolicy: (bool _) {},
    // **Wired because the route wires it.** `_unavailable` renders the help control as
    // `QButton.secondary(onPressed: onGetHelp)`, so leaving this null makes it a disabled
    // control with no reason and trips the SF-08 assertion in `q_button.dart` — a failure
    // of the fixture, not of the screen. `payment_route.dart` passes
    // `onGetHelp: () => context.go(AppRoutes.help)` unconditionally.
    onGetHelp: () {},
  );

  Future<void> capture(
    WidgetTester tester,
    String name,
    Widget Function() build,
  ) => SnapshotHarness.verify(
    tester,
    name: 'pay-1/$name',
    chrome: PumpChrome.page,
    builder: (BuildContext context) => build(),
  );

  group('QA-PAY-1 AC3, AC4 — the three outcomes with no capture', () {
    testWidgets('failed — recoverable, and says how', (
      WidgetTester tester,
    ) async {
      await capture(
        tester,
        'failed',
        () => payment(outcome: PaymentOutcome.failed),
      );
    });

    testWidgets('cancelled — the user changed their mind, not an error', (
      WidgetTester tester,
    ) async {
      // The domain is explicit that this is not a failure: "showing a red error to someone
      // who changed their mind is the app blaming them." That is a copy claim, and copy is
      // the one thing a passing assertion cannot check.
      await capture(
        tester,
        'cancelled',
        () => payment(outcome: PaymentOutcome.cancelled),
      );
    });

    testWidgets('pending — waiting, and offering no way to pay again', (
      WidgetTester tester,
    ) async {
      // `offersRetry` is false here, which is the double-charge guard. This renders what
      // that guard looks like to the person holding the phone.
      await capture(
        tester,
        'pending',
        () => payment(outcome: PaymentOutcome.pending),
      );
    });

    testWidgets('timed out — in the language it ships in', (
      WidgetTester tester,
    ) async {
      // The only existing capture of this outcome is pseudo-localised, so the English copy
      // a reviewer would actually read has never been in the evidence pack.
      await capture(
        tester,
        'timed-out',
        () => payment(outcome: PaymentOutcome.timedOut),
      );
    });
  });

  group('QA-PAY-1 AC1, AC5 — the two guards', () {
    testWidgets('the gateway is not configured, and the screen is honest', (
      WidgetTester tester,
    ) async {
      await capture(tester, 'unavailable', () => payment(isAvailable: false));
    });

    testWidgets('the policy is not acknowledged, so hand-off is blocked', (
      WidgetTester tester,
    ) async {
      await capture(
        tester,
        'policy-unacknowledged',
        () => payment(
          policy:
              'Cancel at least 24 hours before the appointment for a full '
              'refund. Inside 24 hours the notarial fee is retained.',
        ),
      );
    });
  });
}
