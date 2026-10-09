import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/payment/domain/payment_outcome.dart';
import 'package:mobile/features/payment/presentation/screens/payment_screen.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/features/signing/presentation/screens/signing_holding_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

const Size _referenceViewport = Size(390, 844);

void _expectReferenceGutter(WidgetTester tester, Key key) {
  final Rect rect = tester.getRect(find.byKey(key));
  expect(rect.left, greaterThanOrEqualTo(AppLayout.pageGutter));
  expect(
    rect.right,
    lessThanOrEqualTo(_referenceViewport.width - AppLayout.pageGutter),
  );
}

Future<void> _expectContentClearsAction(
  WidgetTester tester, {
  required Key contentKey,
  required Key actionKey,
  String? reason,
}) async {
  final Finder content = find.byKey(contentKey);
  await tester.ensureVisible(content);
  await tester.pump();

  final Finder action = find.byKey(actionKey);
  Rect contentRect = tester.getRect(content);
  Rect actionRect = tester.getRect(action);
  final Finder contentScroll = find.byKey(const Key('q-form-content-scroll'));
  for (
    int attempt = 0;
    contentRect.bottom > actionRect.top &&
        attempt < 4 &&
        contentScroll.evaluate().isNotEmpty;
    attempt++
  ) {
    await tester.drag(contentScroll, const Offset(0, -400));
    await tester.pumpAndSettle();
    contentRect = tester.getRect(content);
    actionRect = tester.getRect(action);
  }
  expect(contentRect.bottom, lessThanOrEqualTo(actionRect.top), reason: reason);
  expect(
    actionRect.bottom,
    lessThanOrEqualTo(_referenceViewport.height),
    reason: reason,
  );
  expect(tester.takeException(), isNull);
}

Future<void> _pumpPage(
  WidgetTester tester,
  Widget screen, {
  double textScale = 1,
}) => pumpComponent(
  tester,
  screen,
  chrome: PumpChrome.page,
  surfaceSize: _referenceViewport,
  textScale: textScale,
);

void main() {
  const FeeBreakdown fee = FeeBreakdown(
    notarialFeePhp: 500,
    convenienceFeePhp: 100,
    processingFeePhp: 15,
    vatPhp: 74,
    totalPhp: 689,
  );
  final RequestDraft draft = RequestDraft(
    documents: <RequestDocument>[
      RequestDocument(
        fileObjectIds: <String>['doc-1'],
        title: 'Deed of Sale.pdf',
      ),
    ],
    documentType: 'Deed of Sale',
    mode: SessionMode.remote,
    // A remote session needs the recording preference answered before the review step
    // counts as ready — an unready draft draws an extra guidance block.
    clientRecordingRequested: false,
    signers: const <AdditionalSigner>[
      AdditionalSigner(name: 'Juan Cruz', email: 'juan@example.com'),
    ],
  );

  testWidgets('blocked quote action uses the shared secondary button contract', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await _pumpPage(
      tester,
      // **A price that cannot be paid from here**, which is a real blocked state
      // (`WN-185`). This used to pump `isAccepted: true`, where the control was a dead
      // "Pay" button explaining that the price had already been accepted; `WN-243`
      // replaced that state's action area with the two acts that are still possible, so
      // the blocked contract is measured where something is genuinely blocked.
      BookingQuoteScreen(
        quote: const BookingQuote(
          appointmentId: 'request-1',
          isPaymentRequired: true,
          totalFeePhp: 500,
          isPaid: false,
        ),
        onAccept: (_) {},
        onCancel: () {},
        onBack: () {},
      ),
    );

    final Finder actionFinder = find.byKey(const Key('booking-quote-action'));
    final QButton action = tester.widget<QButton>(actionFinder);
    expect(action.variant, QButtonVariant.secondary);
    expect(action.onPressed, isNull);
    expect(action.disabledReason, l10n.reqQuotePaymentNotInApp);
    final Finder explanation = find.descendant(
      of: actionFinder,
      matching: find.text(l10n.reqQuotePaymentNotInApp),
    );
    expect(explanation, findsOneWidget);
    expect(
      tester.getSemantics(explanation).label,
      l10n.reqQuotePaymentNotInApp,
    );
  });

  testWidgets('request review keeps its final fee summary above the action', (
    WidgetTester tester,
  ) async {
    await _pumpPage(
      tester,
      RequestWizardScreen(
        step: RequestStep.review,
        draft: draft,
        fee: fee,
        onBack: () {},
        onDraftChanged: (_) {},
        onAdvance: () {},
        onConfirm: () {},
      ),
    );

    _expectReferenceGutter(tester, const Key('request-review-summary'));
    await _expectContentClearsAction(
      tester,
      contentKey: const Key('request-review-fee'),
      actionKey: const Key('request-review-action'),
    );
  });

  testWidgets('quote keeps its compact total above the accept action', (
    WidgetTester tester,
  ) async {
    await _pumpPage(
      tester,
      BookingQuoteScreen(
        quote: const BookingQuote(
          appointmentId: 'appointment-1',
          isPaymentRequired: false,
          totalFeePhp: 689,
          isPaid: false,
          breakdown: fee,
        ),
        onAccept: (_) {},
        onCancel: () {},
        onBack: () {},
      ),
    );

    _expectReferenceGutter(tester, const Key('booking-quote-fee'));
    await _expectContentClearsAction(
      tester,
      contentKey: const Key('booking-quote-fee'),
      actionKey: const Key('booking-quote-action'),
    );
  });

  testWidgets('signing limitation remains compact and action-safe', (
    WidgetTester tester,
  ) async {
    await _pumpPage(
      tester,
      SigningHoldingScreen(
        onNotarizeInstead: () {},
        onGetHelp: () {},
        onBack: () {},
      ),
    );

    _expectReferenceGutter(tester, const Key('signing-holding-state'));
    await _expectContentClearsAction(
      tester,
      contentKey: const Key('signing-holding-state'),
      actionKey: const Key('signing-holding-action'),
    );
  });

  testWidgets('payment handoff keeps the amount and terms above its action', (
    WidgetTester tester,
  ) async {
    await _pumpPage(
      tester,
      PaymentScreen(amountPhp: 689, onBack: () {}, onHandOff: () {}),
    );

    _expectReferenceGutter(tester, const Key('payment-total'));
    await _expectContentClearsAction(
      tester,
      contentKey: const Key('payment-policy'),
      actionKey: const Key('payment-primary-action'),
    );
  });

  testWidgets('payment result keeps the outcome above its recovery action', (
    WidgetTester tester,
  ) async {
    await _pumpPage(
      tester,
      PaymentScreen(
        amountPhp: 689,
        attempt: const PaymentAttempt(
          intentId: 'payment-1',
          outcome: PaymentOutcome.timedOut,
          amountPhp: 689,
        ),
        onBack: () {},
        onCheckAgain: () {},
      ),
    );

    _expectReferenceGutter(tester, const Key('payment-outcome'));
    await _expectContentClearsAction(
      tester,
      contentKey: const Key('payment-outcome'),
      actionKey: const Key('payment-outcome-action'),
    );
  });
}
