import 'package:flutter/material.dart';

import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/features/delivery/presentation/screens/completion_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_document_screen.dart';
import 'package:mobile/features/documents/domain/capture_session.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_screen.dart';
import 'package:mobile/features/documents/presentation/screens/capture_pages_screen.dart';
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
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/presentation/screens/review_and_sign_screen.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
import 'package:mobile/features/signing/presentation/screens/signing_holding_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import 'notario_screen_entry.dart';

const FeeBreakdown _fee = FeeBreakdown(
  notarialFeePhp: 500,
  convenienceFeePhp: 100,
  processingFeePhp: 15,
  vatPhp: 74,
  totalPhp: 689,
);
const RequestDraft _draft = RequestDraft(
  documentId: 'document-1',
  documentTitle: 'Deed of Sale.pdf',
  documentType: 'Deed of Sale',
  act: NotarialAct.acknowledgment,
  mode: SessionMode.remote,
);
final DateTime _now = DateTime.utc(2026, 9, 14, 10);
final SessionReadiness _readiness = SessionReadiness(
  results: const <CheckResult>[
    CheckResult.passed(ReadinessCheck.camera),
    CheckResult.passed(ReadinessCheck.microphone),
    CheckResult.passed(ReadinessCheck.connection),
    CheckResult.passed(ReadinessCheck.battery),
    CheckResult.passed(ReadinessCheck.liveness),
  ],
  hasConfirmedSelfView: true,
  hasConfirmedAudio: true,
);

final List<NotarioScreenEntry> notarioWorkflowScreens = <NotarioScreenEntry>[
  _entry(
    'request_wizard',
    '28-request-document-step-final.png',
    (_) => _wizard(RequestStep.document),
  ),
  _entry(
    'add_document',
    '29-request-add-document-final.png',
    (_) => AddDocumentScreen(onChoose: _ignoreSource, onBack: _noop),
  ),
  _entry(
    'add_document',
    '30-request-capture-pages-final.png',
    (_) => CapturePagesScreen(
      session: CaptureSession(<CapturedPage>[
        const CapturedPage(id: 'a', path: '/tmp/a.jpg'),
        const CapturedPage(id: 'b', path: '/tmp/b.jpg'),
      ]),
      onAddPage: _noop,
      onRetake: _ignoreString,
      onRemove: _ignoreString,
      onMoveUp: _ignoreString,
      onMoveDown: _ignoreString,
      onDone: _noop,
      onBack: _noop,
    ),
  ),
  _entry(
    'request_wizard',
    '31-request-notarial-act-step-final.png',
    (_) => _wizard(RequestStep.act),
  ),
  _entry(
    'request_wizard',
    '32-request-session-mode-step-final.png',
    (_) => _wizard(RequestStep.mode),
  ),
  _entry(
    'request_wizard',
    '33-request-review-step-final.png',
    (_) => _wizard(RequestStep.review),
  ),
  _entry(
    'request_wizard',
    '34-request-sent-final.png',
    (_) => RequestSentScreen(
      request: const SubmittedRequest(
        id: 'request-1',
        reference: 'NPH-2026-0914-001',
      ),
      onDone: _noop,
    ),
  ),
  _entry(
    'request_quote',
    '35-request-notary-quote-final.png',
    (_) => BookingQuoteScreen(
      quote: const BookingQuote(
        appointmentId: 'appointment-1',
        isPaymentRequired: true,
        totalFeePhp: 689,
        isPaid: false,
        breakdown: _fee,
      ),
      onAccept: _ignoreDate,
      onCancel: _noop,
      onBack: _noop,
    ),
  ),
  _entry(
    'request_payment',
    '36-payment-handoff-final.png',
    (_) => PaymentScreen(amountPhp: 689, onBack: _noop, onHandOff: _noop),
  ),
  _entry(
    'request_payment',
    '37-payment-success-final.png',
    (_) => PaymentScreen(
      amountPhp: 689,
      attempt: const PaymentAttempt(
        intentId: 'payment-1',
        outcome: PaymentOutcome.succeeded,
        amountPhp: 689,
        referenceNumber: 'PAY-2026-0914-001',
      ),
      onBack: _noop,
      onViewReceipt: _noop,
    ),
  ),
  _entry(
    'bookingInvite',
    '38-booking-link-ready-final.png',
    (_) => _booking(BookingInviteOutcome.ready),
  ),
  _entry(
    'bookingInvite',
    '39-booking-link-expired-final.png',
    (_) => _booking(BookingInviteOutcome.notFoundOrExpired),
  ),
  _entry(
    'bookingInvite',
    '40-booking-link-unavailable-final.png',
    (_) => _booking(BookingInviteOutcome.couldNotCheck),
  ),
  _entry(
    'invitation',
    '41-signing-invitation-ready-final.png',
    (_) => InvitationScreen(
      invitation: const ResolvedInvitation(
        outcome: InvitationOutcome.ready,
        senderName: 'Maria Santos',
        documentTitle: 'Deed of Sale',
      ),
      onOpen: _noop,
      onGetHelp: _noop,
      onBack: _noop,
    ),
  ),
  _entry(
    'invitation',
    '42-signing-invitation-mismatch-final.png',
    (_) => InvitationScreen(
      invitation: const ResolvedInvitation(
        outcome: InvitationOutcome.emailMismatch,
        invitedEmail: 'maria@example.ph',
      ),
      signedInEmail: 'juan@example.ph',
      onOpen: _noop,
      onGetHelp: _noop,
      onSwitchAccount: _noop,
      onBack: _noop,
    ),
  ),
  _entry(
    'invitation_entry',
    '43-signing-holding-final.png',
    (_) => SigningHoldingScreen(
      onNotarizeInstead: _noop,
      onGetHelp: _noop,
      onBack: _noop,
    ),
  ),
  _entry(
    'session_lobby',
    '44-session-lobby-final.png',
    (_) => SessionLobbyScreen(
      readiness: _readiness,
      scheduledAt: _now.add(const Duration(hours: 2)),
      onJoin: _noop,
      onReschedule: _noop,
      onRecheck: _noop,
      onConfirmSelfView: _noop,
      onConfirmAudio: _noop,
      onBack: _noop,
    ),
  ),
  _entry(
    'session_live',
    '45-session-live-final.png',
    (_) => _session(const NotarialSessionState()),
  ),
  _entry(
    'signing',
    '46-session-review-and-sign-final.png',
    (_) => const _ReviewAndSignFixture(),
  ),
  _entry(
    'session_live',
    '47-session-ended-final.png',
    (_) => _session(const NotarialSessionState().ended()),
  ),
  _entry(
    'deliveryCompleted',
    '48-delivery-completed-final.png',
    (_) => CompletionScreen(
      onViewDocument: _noop,
      onDownload: _noop,
      onShare: _noop,
      onBackToHome: _noop,
    ),
  ),
  _entry(
    'notarizedDocument',
    '49-delivery-notarized-document-final.png',
    (_) => NotarizedDocumentScreen(
      document: const NotarizedDocument(
        id: 'document-1',
        title: 'Deed of Sale.pdf',
        notaryName: 'Atty. Maria Reyes',
        verificationCode: 'NPH-4K8M-2Q7P',
        register: NotarialRegisterEntry(
          documentNumber: '42',
          pageNumber: '18',
          bookNumber: 'I',
          seriesOf: '2026',
        ),
      ),
      onCopyCode: _noop,
      onCheckNow: _noop,
      onDownload: _noop,
      onShare: _noop,
      onBack: _noop,
    ),
  ),
];

NotarioScreenEntry _entry(
  String routeName,
  String fileName,
  WidgetBuilder builder,
) => NotarioScreenEntry(
  routeName: routeName,
  fileName: fileName,
  builder: builder,
);

RequestWizardScreen _wizard(RequestStep step) => RequestWizardScreen(
  step: step,
  draft: step == RequestStep.document ? const RequestDraft() : _draft,
  fee: step == RequestStep.review ? _fee : null,
  onBack: _noop,
  onDraftChanged: _ignoreDraft,
  onAdvance: _noop,
  onConfirm: _noop,
  onAddDocument: _noop,
  instrumentTypes: const <String>['Deed of Sale', 'Affidavit'],
  onDocumentTypeChosen: _ignoreString,
);

Widget _booking(BookingInviteOutcome outcome) => BookingInviteScreen(
  invite: ResolvedBookingInvite(
    outcome: outcome,
    enpId: outcome == BookingInviteOutcome.ready ? 'notary-1' : null,
    firstName: outcome == BookingInviteOutcome.ready ? 'Maria' : null,
    lastName: outcome == BookingInviteOutcome.ready ? 'Reyes' : null,
    city: outcome == BookingInviteOutcome.ready ? 'Quezon City' : null,
    province: outcome == BookingInviteOutcome.ready ? 'Metro Manila' : null,
  ),
  onContinue: _ignoreBookingInvite,
  onFindNotary: _noop,
  onRetry: _noop,
);

Widget _session(NotarialSessionState state) => NotarialSessionScreen(
  state: state,
  notaryName: 'Atty. Maria Reyes',
  onToggle: _ignoreSessionControl,
  onHelp: _noop,
  onLeave: _noop,
  onRejoin: _noop,
  onDone: _noop,
);

class _ReviewAndSignFixture extends StatefulWidget {
  const _ReviewAndSignFixture();
  @override
  State<_ReviewAndSignFixture> createState() => _ReviewAndSignFixtureState();
}

class _ReviewAndSignFixtureState extends State<_ReviewAndSignFixture> {
  final QSignatureController controller = QSignatureController();
  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ReviewAndSignScreen(
    controller: controller,
    documentTitle: 'Affidavit of Loss',
    pageNumber: 1,
    pageCount: 4,
    tapAlternative: const QTapEquivalent(
      label: 'Ask the notary for help',
      onTap: _noop,
    ),
    onSigned: _ignoreSignature,
    onSignLater: _noop,
    onBack: _noop,
  );
}

void _noop() {}
void _ignoreString(String _) {}
void _ignoreDraft(RequestDraft _) {}
void _ignoreDate(DateTime? _) {}
void _ignoreSource(DocumentSource _) {}
void _ignoreBookingInvite(ResolvedBookingInvite _) {}
void _ignoreSessionControl(SessionControl _) {}
void _ignoreSignature(QSignature _) {}
