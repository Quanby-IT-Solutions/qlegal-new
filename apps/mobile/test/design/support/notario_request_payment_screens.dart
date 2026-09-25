import 'package:flutter/material.dart';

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
import 'package:mobile/features/request/domain/marketplace_offer.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/booking_invite_screen.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/features/request/presentation/screens/offers_screen.dart';
import 'package:mobile/features/signing/presentation/screens/signing_holding_screen.dart';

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
  mode: SessionMode.remote,
);
final List<NotarioScreenEntry> notarioRequestPaymentScreens =
    <NotarioScreenEntry>[
      _entry(
        'request_wizard',
        '29-request-document-step-final.png',
        (_) => _wizard(RequestStep.document),
      ),
      _entry(
        'add_document',
        '30-request-add-document-final.png',
        (_) => AddDocumentScreen(onChoose: _ignoreSource, onBack: _noop),
      ),
      _entry(
        'add_document',
        '31-request-capture-pages-final.png',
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
        '32-request-session-mode-step-final.png',
        (_) => _wizard(RequestStep.mode),
      ),
      // The marketplace pool (`WN-255`): several prices to compare, before the quote.
      _entry(
        'request_offers',
        '33-request-offers-final.png',
        (_) => OffersScreen(
          board: MarketplaceOfferBoard(
            offers: <MarketplaceOffer>[
              MarketplaceOffer(
                id: 'offer-1',
                requestId: 'request-1',
                enpId: 'enp-1',
                enpName: 'Atty. Maria Santos',
                status: MarketplaceOfferStatus.active,
                totalPhp: 689,
                durationMinutes: 30,
                proposedSlots: <DateTime>[DateTime.utc(2026, 9, 1, 6)],
              ),
              MarketplaceOffer(
                id: 'offer-2',
                requestId: 'request-1',
                enpId: 'enp-2',
                enpName: 'Atty. Jose Rizal',
                status: MarketplaceOfferStatus.active,
                totalPhp: 750,
                durationMinutes: 45,
                proposedSlots: <DateTime>[DateTime.utc(2026, 9, 1, 8)],
              ),
            ],
            closesAt: DateTime.utc(2026, 9, 1, 4),
          ),
          onChoose: _ignoreOffer,
          onBack: _noop,
        ),
      ),
      _entry(
        'request_wizard',
        '34-request-review-step-final.png',
        (_) => _wizard(RequestStep.review),
      ),
      _entry(
        'request_wizard',
        '35-request-sent-final.png',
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
        '36-request-notary-quote-final.png',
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
        '37-payment-handoff-final.png',
        (_) => PaymentScreen(amountPhp: 689, onBack: _noop, onHandOff: _noop),
      ),
      _entry(
        'request_payment',
        '38-payment-success-final.png',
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
        '39-booking-link-ready-final.png',
        (_) => _booking(BookingInviteOutcome.ready),
      ),
      _entry(
        'bookingInvite',
        '40-booking-link-expired-final.png',
        (_) => _booking(BookingInviteOutcome.notFoundOrExpired),
      ),
      _entry(
        'bookingInvite',
        '41-booking-link-unavailable-final.png',
        (_) => _booking(BookingInviteOutcome.couldNotCheck),
      ),
      _entry(
        'invitation',
        '42-signing-invitation-ready-final.png',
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
        '43-signing-invitation-mismatch-final.png',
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
        '44-signing-holding-final.png',
        (_) => SigningHoldingScreen(
          onNotarizeInstead: _noop,
          onGetHelp: _noop,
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
  // The review summary's Edit links are drawn only where there is somewhere to jump.
  onEditStep: _ignoreStep,
  instrumentTypes: const <String>['Deed of Sale', 'Affidavit'],
  onDocumentTypeChosen: _ignoreString,
);

void _ignoreStep(RequestStep _) {}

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

void _noop() {}
void _ignoreString(String _) {}
void _ignoreOffer(MarketplaceOffer _) {}
void _ignoreDraft(RequestDraft _) {}
void _ignoreDate(DateTime? _) {}
void _ignoreSource(DocumentSource _) {}
void _ignoreBookingInvite(ResolvedBookingInvite _) {}
