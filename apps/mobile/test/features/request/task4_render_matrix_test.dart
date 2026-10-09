import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/invitation/domain/invitation_resolution.dart';
import 'package:mobile/features/invitation/presentation/screens/invitation_screen.dart';
import 'package:mobile/features/payment/domain/payment_outcome.dart';
import 'package:mobile/features/payment/presentation/screens/payment_screen.dart';
import 'package:mobile/features/request/data/booking_invite.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/booking_invite_screen.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/features/signing/presentation/screens/signing_holding_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

const Size _viewport = Size(390, 844);
const List<double> _oneScale = <double>[1];
const FeeBreakdown _fee = FeeBreakdown(
  notarialFeePhp: 500,
  convenienceFeePhp: 100,
  processingFeePhp: 15,
  vatPhp: 74,
  totalPhp: 689,
);

final RequestDraft _draft = RequestDraft(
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

Future<void> _capture(
  WidgetTester tester, {
  required String name,
  required WidgetBuilder builder,
}) => SnapshotHarness.verify(
  tester,
  name: 'task-4/$name',
  builder: builder,
  scales: _oneScale,
  surfaceSize: _viewport,
  chrome: PumpChrome.page,
  checkGuardRail: false,
);

Future<void> _verifyAccessible(
  WidgetTester tester, {
  required String name,
  required WidgetBuilder builder,
}) => SnapshotHarness.verify(
  tester,
  name: 'task-4/accessibility-$name',
  builder: builder,
  scales: const <double>[1.5, 2],
  surfaceSize: _viewport,
  chrome: PumpChrome.page,
  capture: false,
);

void main() {
  testWidgets('request surfaces render at the reference viewport', (
    WidgetTester tester,
  ) async {
    for (final RequestStep step in RequestStep.values) {
      await _capture(
        tester,
        name: 'request-${step.name}',
        builder: (_) => RequestWizardScreen(
          step: step,
          // The lawyer and time steps belong to a consultation (CON-22).
          draft: switch (step) {
            RequestStep.document => const RequestDraft(),
            RequestStep.lawyer || RequestStep.time => _draft.withPurpose(
              AppointmentPurpose.consultation,
            ),
            _ => _draft,
          },
          fee: step == RequestStep.review ? _fee : null,
          onBack: () {},
          onDraftChanged: (_) {},
          onAdvance: () {},
          onConfirm: () {},
          onAddDocument: () {},
          instrumentTypes: const <String>['Deed of Sale', 'Affidavit'],
          onDocumentTypeChosen: (_) {},
        ),
      );
    }
    await _capture(
      tester,
      name: 'request-sent',
      builder: (_) => RequestSentScreen(
        request: const SubmittedRequest(
          id: 'request-1',
          reference: 'NPH-2026-0914-001',
          wasAlreadyCreated: true,
        ),
        onDone: () {},
      ),
    );
  });

  testWidgets('quote surfaces render at the reference viewport', (
    WidgetTester tester,
  ) async {
    const BookingQuote quote = BookingQuote(
      appointmentId: 'appointment-1',
      isPaymentRequired: false,
      totalFeePhp: 689,
      isPaid: false,
      breakdown: _fee,
      offeredSlots: <DateTime>[],
    );
    await _capture(
      tester,
      name: 'quote-waiting',
      builder: (_) => BookingQuoteScreen(
        quote: null,
        onAccept: (_) {},
        onCancel: () {},
        onBack: () {},
      ),
    );
    await _capture(
      tester,
      name: 'quote-ready',
      builder: (_) => BookingQuoteScreen(
        quote: quote,
        onAccept: (_) {},
        onCancel: () {},
        onBack: () {},
      ),
    );
    await _capture(
      tester,
      name: 'quote-accepted',
      builder: (_) => BookingQuoteScreen(
        quote: quote,
        isAccepted: true,
        onAccept: (_) {},
        onCancel: () {},
        onBack: () {},
      ),
    );
  });

  testWidgets('booking invite surfaces render at the reference viewport', (
    WidgetTester tester,
  ) async {
    const List<ResolvedBookingInvite> invites = <ResolvedBookingInvite>[
      ResolvedBookingInvite(
        outcome: BookingInviteOutcome.ready,
        enpId: 'notary-1',
        firstName: 'Maria',
        lastName: 'Reyes',
        city: 'Quezon City',
        province: 'Metro Manila',
      ),
      ResolvedBookingInvite(outcome: BookingInviteOutcome.notFoundOrExpired),
      ResolvedBookingInvite(outcome: BookingInviteOutcome.couldNotCheck),
    ];
    for (final ResolvedBookingInvite invite in invites) {
      await _capture(
        tester,
        name: 'booking-invite-${invite.outcome.name}',
        builder: (_) => BookingInviteScreen(
          invite: invite,
          onContinue: (_) {},
          onFindNotary: () {},
          onRetry: () {},
        ),
      );
    }
    await _capture(
      tester,
      name: 'booking-invite-loading',
      builder: (_) => BookingInviteScreen(
        invite: invites.first,
        isResolving: true,
        onContinue: (_) {},
        onFindNotary: () {},
        onRetry: () {},
      ),
    );
  });

  testWidgets('invitation surfaces render at the reference viewport', (
    WidgetTester tester,
  ) async {
    final Map<String, InvitationScreen> states = <String, InvitationScreen>{
      'loading': InvitationScreen(
        invitation: null,
        isResolving: true,
        onOpen: () {},
        onGetHelp: () {},
        onBack: () {},
      ),
      'unavailable': InvitationScreen(
        invitation: null,
        isAvailable: false,
        onOpen: () {},
        onGetHelp: () {},
        onBack: () {},
      ),
      'ready': InvitationScreen(
        invitation: const ResolvedInvitation(
          outcome: InvitationOutcome.ready,
          senderName: 'Maria Santos',
          documentTitle: 'Deed of Sale',
        ),
        onOpen: () {},
        onGetHelp: () {},
        onBack: () {},
      ),
      'mismatch': InvitationScreen(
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
      'invalid': InvitationScreen(
        invitation: const ResolvedInvitation.failed(InvitationOutcome.invalid),
        onOpen: () {},
        onGetHelp: () {},
        onBack: () {},
      ),
      'expired': InvitationScreen(
        invitation: const ResolvedInvitation.failed(InvitationOutcome.expired),
        onOpen: () {},
        onGetHelp: () {},
        onBack: () {},
      ),
      'completed': InvitationScreen(
        invitation: const ResolvedInvitation.failed(
          InvitationOutcome.completed,
        ),
        onOpen: () {},
        onGetHelp: () {},
        onBack: () {},
      ),
      'revoked': InvitationScreen(
        invitation: const ResolvedInvitation.failed(InvitationOutcome.revoked),
        onOpen: () {},
        onGetHelp: () {},
        onBack: () {},
      ),
    };
    for (final MapEntry<String, InvitationScreen> state in states.entries) {
      await _capture(
        tester,
        name: 'invitation-${state.key}',
        builder: (_) => state.value,
      );
    }
  });

  testWidgets(
    'signing limitation renders at the reference viewport',
    (WidgetTester tester) => _capture(
      tester,
      name: 'signing-holding',
      builder: (_) => SigningHoldingScreen(
        onNotarizeInstead: () {},
        onGetHelp: () {},
        onBack: () {},
      ),
    ),
  );

  testWidgets('payment surfaces render at the reference viewport', (
    WidgetTester tester,
  ) async {
    await _capture(
      tester,
      name: 'payment-timeout',
      builder: (_) => PaymentScreen(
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
    await _capture(
      tester,
      name: 'payment-unavailable',
      builder: (_) => PaymentScreen(
        amountPhp: 689,
        isAvailable: false,
        onBack: () {},
        onGetHelp: () {},
      ),
    );
    for (final PaymentOutcome outcome in PaymentOutcome.values) {
      await _capture(
        tester,
        name: 'payment-${outcome.name}',
        builder: (_) => PaymentScreen(
          amountPhp: 689,
          attempt: PaymentAttempt(
            intentId: 'payment-1',
            outcome: outcome,
            amountPhp: 689,
            referenceNumber: outcome == PaymentOutcome.succeeded
                ? 'PAY-2026-0914-001'
                : null,
          ),
          onBack: () {},
          onRetry: () {},
          onCheckAgain: () {},
          onViewReceipt: () {},
        ),
      );
    }
  });

  testWidgets('representative dense states survive accessibility scales', (
    WidgetTester tester,
  ) async {
    await _verifyAccessible(
      tester,
      name: 'request-review',
      builder: (_) => RequestWizardScreen(
        step: RequestStep.review,
        draft: _draft,
        fee: _fee,
        onBack: () {},
        onDraftChanged: (_) {},
        onAdvance: () {},
        onConfirm: () {},
      ),
    );
    await _verifyAccessible(
      tester,
      name: 'invitation-mismatch',
      builder: (_) => InvitationScreen(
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
    await _verifyAccessible(
      tester,
      name: 'signing-holding',
      builder: (_) => SigningHoldingScreen(
        onNotarizeInstead: () {},
        onGetHelp: () {},
        onBack: () {},
      ),
    );
    await _verifyAccessible(
      tester,
      name: 'payment-timeout',
      builder: (_) => PaymentScreen(
        amountPhp: 689,
        attempt: const PaymentAttempt(
          intentId: 'payment-accessibility',
          outcome: PaymentOutcome.timedOut,
          amountPhp: 689,
        ),
        onBack: () {},
        onCheckAgain: () {},
      ),
    );
  });
}
