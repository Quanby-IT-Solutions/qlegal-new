import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/invitation/domain/invitation_resolution.dart';
import 'package:mobile/features/invitation/presentation/screens/invitation_screen.dart';
import 'package:mobile/features/payment/domain/payment_outcome.dart';
import 'package:mobile/features/payment/presentation/screens/payment_screen.dart';
import 'package:mobile/features/request/data/booking_invite.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/booking_invite_screen.dart';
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
    documentId: 'doc-1',
    documentTitle: 'Deed of Sale.pdf',
    documentType: 'Deed of Sale',
    act: NotarialAct.acknowledgment,
    mode: SessionMode.remote,
    signers: const <AdditionalSigner>[
      AdditionalSigner(name: 'Juan Cruz', email: 'juan@example.com'),
    ],
  );

  testWidgets(
    'blocked quote action uses the shared secondary button contract',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await _pumpPage(
        tester,
        BookingQuoteScreen(
          quote: const BookingQuote(
            appointmentId: 'request-1',
            isPaymentRequired: false,
            totalFeePhp: 0,
            isPaid: false,
          ),
          isAccepted: true,
          onAccept: (_) {},
          onCancel: () {},
          onBack: () {},
        ),
      );

      final Finder actionFinder = find.byKey(const Key('booking-quote-action'));
      final QButton action = tester.widget<QButton>(actionFinder);
      expect(action.variant, QButtonVariant.secondary);
      expect(action.onPressed, isNull);
      expect(action.disabledReason, l10n.reqQuoteAcceptedAlready);
      final Finder explanation = find.descendant(
        of: actionFinder,
        matching: find.text(l10n.reqQuoteAcceptedAlready),
      );
      expect(explanation, findsOneWidget);
      expect(
        tester.getSemantics(explanation).label,
        l10n.reqQuoteAcceptedAlready,
      );
    },
  );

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

  testWidgets('booking invitation uses a compact top-anchored decision card', (
    WidgetTester tester,
  ) async {
    await _pumpPage(
      tester,
      BookingInviteScreen(
        invite: const ResolvedBookingInvite(
          outcome: BookingInviteOutcome.ready,
          enpId: 'notary-1',
          firstName: 'Maria',
          lastName: 'Reyes',
          city: 'Quezon City',
          province: 'Metro Manila',
        ),
        onContinue: (_) {},
        onFindNotary: () {},
        onRetry: () {},
      ),
    );

    _expectReferenceGutter(tester, const Key('booking-invite-state'));
    expect(
      tester.getRect(find.byKey(const Key('booking-invite-state'))).top,
      lessThanOrEqualTo(AppSpacing.xl),
    );
    await _expectContentClearsAction(
      tester,
      contentKey: const Key('booking-invite-state'),
      actionKey: const Key('booking-invite-action'),
    );
  });

  testWidgets('invitation mismatch keeps both emails clear of its action', (
    WidgetTester tester,
  ) async {
    await _pumpPage(
      tester,
      InvitationScreen(
        invitation: const ResolvedInvitation(
          outcome: InvitationOutcome.emailMismatch,
          invitedEmail: 'maria@example.com',
        ),
        signedInEmail: 'juan@example.com',
        onOpen: () {},
        onGetHelp: () {},
        onSwitchAccount: () {},
        onBack: () {},
      ),
    );

    _expectReferenceGutter(tester, const Key('invitation-state'));
    await _expectContentClearsAction(
      tester,
      contentKey: const Key('invitation-state'),
      actionKey: const Key('invitation-primary-action'),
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

  testWidgets('dense task surfaces remain reachable at 150 and 200 percent', (
    WidgetTester tester,
  ) async {
    for (final double scale in <double>[1.5, 2]) {
      final List<({String name, Widget screen, Key content, Key action})>
      cases = <({String name, Widget screen, Key content, Key action})>[
        (
          name: 'request review',
          screen: RequestWizardScreen(
            step: RequestStep.review,
            draft: draft,
            fee: fee,
            onBack: () {},
            onDraftChanged: (_) {},
            onAdvance: () {},
            onConfirm: () {},
          ),
          content: const Key('request-fee-final-content'),
          action: const Key('request-review-action'),
        ),
        (
          name: 'invitation mismatch',
          screen: InvitationScreen(
            invitation: const ResolvedInvitation(
              outcome: InvitationOutcome.emailMismatch,
              invitedEmail: 'maria@example.com',
            ),
            signedInEmail: 'juan@example.com',
            onOpen: () {},
            onGetHelp: () {},
            onSwitchAccount: () {},
            onBack: () {},
          ),
          content: const Key('invitation-final-content'),
          action: const Key('invitation-primary-action'),
        ),
        (
          name: 'signing holding',
          screen: SigningHoldingScreen(
            onNotarizeInstead: () {},
            onGetHelp: () {},
            onBack: () {},
          ),
          content: const Key('signing-holding-final-content'),
          action: const Key('signing-holding-action'),
        ),
        (
          name: 'payment handoff',
          screen: PaymentScreen(
            amountPhp: 689,
            policy:
                'You can cancel or move the appointment before the session begins.',
            hasAcknowledgedPolicy: true,
            onAcknowledgePolicy: (_) {},
            onBack: () {},
            onHandOff: () {},
          ),
          content: const Key('payment-policy-final-content'),
          action: const Key('payment-primary-action'),
        ),
      ];

      for (final ({String name, Widget screen, Key content, Key action})
          geometryCase
          in cases) {
        await _pumpPage(tester, geometryCase.screen, textScale: scale);
        await _expectContentClearsAction(
          tester,
          contentKey: geometryCase.content,
          actionKey: geometryCase.action,
          reason: '${geometryCase.name} at ${scale * 100}%',
        );
      }
    }
  });
}
