import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/payment/presentation/screens/payment_screen.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/features/signing/presentation/screens/signing_holding_screen.dart';

import '../../support/harness.dart';

const Size _referenceViewport = Size(390, 844);

Future<void> _expectContentClearsAction(
  WidgetTester tester, {
  required Key contentKey,
  required Key actionKey,
  required String reason,
}) async {
  final Finder content = find.byKey(contentKey);
  await tester.ensureVisible(content);
  await tester.pumpAndSettle();
  final Finder action = find.byKey(actionKey);
  Rect contentRect = tester.getRect(content);
  Rect actionRect = tester.getRect(action);
  final Finder contentScroll = find.byKey(const Key('q-form-content-scroll'));
  for (
    int attempt = 0;
    contentRect.bottom > actionRect.top && attempt < 4;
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
  required double textScale,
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
    // Answered: an unanswered purpose makes the review unready, which draws the extra
    // guidance block this geometry case is not about (NPR-2).
    purpose: AppointmentPurpose.notarization,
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

  testWidgets('dense pinned-action surfaces remain safe at 150 and 200 percent', (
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
