import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/marketplace_offer.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/signing_plan.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/services/api/provider_call_options.dart';

/// One thing this notary will notarise, and what they charge for it.
///
/// Transcribed from `EnpDocumentTypeSchema`. **Per-notary, and priced** — the same act
/// costs different amounts at different ENPs, which is why the list cannot be a constant
/// and cannot be fetched before the notary is chosen.
class RequestDocumentType {
  const RequestDocumentType({
    required this.id,
    required this.name,
    required this.pricePhp,
  });

  final String id;
  final String name;
  final int pricePhp;

  static RequestDocumentType? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? name = json['name'];
    if (id is! String || id.isEmpty) return null;
    // Inactive types are the notary's retired price list. Offering one produces a booking
    // at a price they no longer honour.
    if (json['isActive'] == false) return null;
    final Object? price = json['pricePhp'];
    return RequestDocumentType(
      id: id,
      name: name is String && name.trim().isNotEmpty ? name.trim() : id,
      pricePhp: price is int ? price : (price is num ? price.toInt() : 0),
    );
  }
}

/// The appointment that now exists, as the user needs to see it.
class SubmittedRequest {
  const SubmittedRequest({
    required this.id,
    this.reference,
    this.status,
    this.wasAlreadyCreated = false,
    this.purpose = AppointmentPurpose.notarization,
  });

  final String id;

  /// What was sent, as the server recorded it (`appointmentPurpose` on the review request),
  /// so the confirmation does not call a consultation a notarization request. The draft
  /// that knew it is cleared by the time this is shown.
  final AppointmentPurpose purpose;

  /// What the user quotes to support. Falls back to [id] — never blank, because a
  /// confirmation with nothing to write down is one the user cannot follow up.
  final String? reference;

  final String? status;

  /// True when this appointment was found rather than created — see
  /// [HttpRequestClient.submit].
  final bool wasAlreadyCreated;

  /// The number to quote: the server's [reference], else a short form of [id]. A uuid is
  /// never shown whole (it is 36 characters nobody can read out): the first eight
  /// characters, upper case, which is how support finds the request by prefix.
  String get displayReference {
    final String? ref = reference?.trim();
    if (ref != null && ref.isNotEmpty && !looksLikeRawId(ref)) return ref;
    final String raw = (ref != null && ref.isNotEmpty) ? ref : id;
    return looksLikeRawId(raw) ? raw.substring(0, 8).toUpperCase() : raw;
  }

  static SubmittedRequest? fromJson(
    Map<String, Object?> json, {
    bool wasAlreadyCreated = false,
  }) {
    final Object? id = json['id'];
    if (id is! String || id.isEmpty) return null;
    return SubmittedRequest(
      id: id,
      reference: json['referenceNumber'] as String?,
      status: json['status'] as String?,
      wasAlreadyCreated: wasAlreadyCreated,
      purpose: AppointmentPurpose.fromWire(
        json['appointmentPurpose'] as String?,
      ),
    );
  }
}

/// The notary's quote for a booking, itemised.
///
/// Transcribed from `MeetingPaymentStatusSchema`, of which this reads the part FR-REQ-06
/// needs. The rest of that schema is the payment mechanics WIR-15 owns.
/// Where a quote's payment has got to (`WN-186`).
/// How a payment was settled, as the server reports it (NPR-2).
///
/// `PaymentSettlementStatusEnum`. **`notApplicable` is a real answer**, not an absence:
/// a cash booking is never settled through a provider, and reading that as "still pending"
/// would leave a client waiting for a confirmation that will never arrive.
enum PaymentSettlement {
  pending('pending'),
  settled('settled'),
  cancelled('cancelled'),
  notApplicable('not_applicable');

  const PaymentSettlement(this.wireName);

  final String wireName;

  static PaymentSettlement? fromWire(Object? value) {
    for (final PaymentSettlement status in values) {
      if (status.wireName == value) return status;
    }
    return null;
  }
}

/// A way to pay that the client may pick when the notary sent a quote without locking
/// one (`ClientSelectableQuotePaymentChannelEnum`, #1186).
///
/// The server lists which apply (`availablePaymentChannels` on the payment status) and
/// refuses anything else, so the app only ever offers what it was told.
enum QuotePaymentChannel {
  paymongo('paymongo'),
  altpaynet('altpaynet'),
  external('external'),
  cash('cash');

  const QuotePaymentChannel(this.wire);

  final String wire;

  /// Null for a channel this build does not know: offering it would send a value the
  /// app cannot follow up on.
  static QuotePaymentChannel? fromWire(Object? value) {
    for (final QuotePaymentChannel channel in values) {
      if (channel.wire == value) return channel;
    }
    return null;
  }

  /// The listed channels this build knows, in the server's order, without repeats.
  static List<QuotePaymentChannel> listFrom(Object? value) {
    if (value is! List<Object?>) return const <QuotePaymentChannel>[];
    final List<QuotePaymentChannel> out = <QuotePaymentChannel>[];
    for (final Object? item in value) {
      final QuotePaymentChannel? channel = fromWire(item);
      if (channel != null && !out.contains(channel)) out.add(channel);
    }
    return List<QuotePaymentChannel>.unmodifiable(out);
  }
}

class QuotePayment {
  const QuotePayment({
    required this.appointmentId,
    required this.isPaid,
    required this.totalFeePhp,
    this.checkoutUrl,
    this.canSimulate = false,
    this.reference,
    this.provider,
    this.paymentMethod,
    this.settlement,
    this.settledAt,
    this.breakdown,
    this.refundRequestStatus,
    this.savedCreditPhp,
    this.einvoiceEnabled = false,
    this.einvoiceReferenceNo,
    this.einvoiceIssuing = false,
    this.paymentReference,
    this.externalPayment,
    this.amountDuePhp,
    this.availablePaymentChannels = const <QuotePaymentChannel>[],
  });

  /// The ways the client may choose to pay, when the notary left the method open
  /// (`availablePaymentChannels`, #1186). Empty once a method is set, and on a server
  /// that predates the choice.
  final List<QuotePaymentChannel> availablePaymentChannels;

  /// Whether the client has to pick how to pay before anything else can happen.
  bool get needsPaymentChannelChoice => availablePaymentChannels.isNotEmpty;

  /// `referenceNumber` — what the client quotes to support and sees on their receipt once
  /// paid: the e-invoice number, the gateway's transaction id, or `SIM-…` for a simulated
  /// payment. The server decides which; null until paid, or on a server that predates it.
  final String? paymentReference;

  /// The staging appointment the payment belongs to — created by `ensureQuoteAppointment`
  /// and the id every payment route is keyed on.
  final String appointmentId;
  final bool isPaid;
  final int totalFeePhp;

  /// The provider's hosted checkout. Null when there is nothing to open — already paid, or
  /// the provider has not issued one.
  final String? checkoutUrl;

  /// The server offers a development stand-in for the provider (`WN-187`).
  ///
  /// **Reported by the server, never decided here.** It is on only when the backend is in
  /// development with `MEETING_PAYMENT_DEV_SKIP` set, so a release build cannot show it by
  /// mistake — the app is repeating what it was told, not choosing.
  final bool canSimulate;

  /// The payment intent id — the reference a client quotes to support (NPR-2).
  final String? reference;

  /// `paymentProvider`, as the server names it. Never translated: a client chasing a
  /// charge on a statement needs the provider's own word for itself.
  final String? provider;

  /// `bookingPaymentMethod` — `cash` or `online`, set when the quote was accepted.
  final String? paymentMethod;

  /// `settlementStatus`. Null when the server did not say, which is not `pending`.
  final PaymentSettlement? settlement;

  final DateTime? settledAt;

  /// The platform's four-line itemisation, where the payment route reports one.
  final FeeBreakdown? breakdown;

  /// `refundRequestStatus` on the appointment, when a refund has been asked for.
  final String? refundRequestStatus;

  /// `releasedPaymentCredit` — what an ENP-cancelled booking's payment became.
  ///
  /// Wallet credit applicable to a future quote, **not** a refund to the card. Naming it
  /// a refund would be the wrong word and set the wrong expectation.
  final int? savedCreditPhp;

  /// Whether this quote is billed through an e-Snapped e-invoice instead of a checkout.
  ///
  /// **`einvoiceEnabled` on the payment status.** When the platform runs with
  /// `ESNAPPED_ENABLED=true`, reading the quote's payment status *issues* an invoice and
  /// emails it; there is no hosted checkout to open, so `checkoutUrl` is null by design
  /// rather than by failure. Without this the handoff read that null as "the provider did
  /// not issue one" and said it could not open the payment page — which is not what
  /// happened and leaves the client with no idea an invoice is on its way.
  final bool einvoiceEnabled;

  /// The e-Snapped invoice number, once issued. Null while it is still being created.
  final String? einvoiceReferenceNo;

  /// True while the invoice exists but has not been emailed yet.
  final bool einvoiceIssuing;

  /// `amountDuePhp`, what is still owed. Null on a server that does not send it, in which
  /// case [totalFeePhp] is the figure.
  final int? amountDuePhp;

  /// The notary's direct-payment details and the client's proof, when the quote was sent
  /// with `paymentChannel: "external"` (`externalPayment` on the status). Null on every
  /// quote that goes through the e-invoice.
  final ExternalQuotePayment? externalPayment;

  /// Whether the client pays the notary directly and uploads proof.
  ///
  /// Either signal is enough: the summary is the authority, and `paymentProvider` is the
  /// older hint on a server that has not filled it in yet.
  bool get isExternal => externalPayment != null || provider == 'external';

  /// A PayMongo charge, or any charge with a checkout to open. It wins over
  /// [einvoiceEnabled], which the server sets whatever the channel (web's `paymongoMode`,
  /// `booking-quote-payment-content.tsx`).
  bool get isHostedCheckout =>
      !isExternal && (provider == 'paymongo' || (checkoutUrl ?? '').isNotEmpty);

  /// Whether the client settles this themselves at a checkout, or waits for the invoice.
  bool get isInvoiced => einvoiceEnabled && !isHostedCheckout && !isExternal;

  /// **Never ready to pay when the fee is invoiced.** There is no page to open, and
  /// offering one would start a second settlement path for money already on an invoice.
  bool get isReadyToPay => !isExternal && (checkoutUrl ?? '').isNotEmpty;

  /// Whether there is anything worth showing as a receipt (NPR-2).
  ///
  /// A reference is the minimum: a receipt with no reference is a number the client cannot
  /// quote to anybody.
  bool get hasReceipt => isPaid && (reference ?? '').isNotEmpty;
}

/// One document in an ENP's per-document quote (`WN-181`).
class QuotedDocument {
  const QuotedDocument({
    required this.label,
    required this.feePhp,
    this.name,
    this.plan = const SigningPlan.unstated(),
  });

  /// The instrument the fee is for — the `documentType` the **ENP** set at quote time.
  final String label;

  /// The document's own name, as the client gave it (MUL-7). Two documents of one
  /// instrument read the same by [label] alone, so the name is what tells them apart.
  final String? name;

  /// The notary's fee for it, or null while it has not been priced (MUL-7). **Null, never
  /// zero**: a document shown at ₱0 tells the client it is free.
  final int? feePhp;

  /// What the line is called on screen: the document's name, else its instrument.
  String get title {
    final String given = (name ?? '').trim();
    return given.isEmpty ? label : given;
  }

  /// The instrument, when it says something [title] does not.
  String? get subtitle {
    final String given = (name ?? '').trim();
    return given.isEmpty || given == label || label.isEmpty ? null : label;
  }

  /// Who signs this instrument and when (NPR-2).
  ///
  /// Per document, because the contract puts it there: `signingMode`,
  /// `expectedSessionSignerCount`, `sessionSignerRoles` and `sessionSignerSlots` all live on
  /// `DocumentReviewRequestFileSchema`, so two instruments in one request may genuinely have
  /// different signing arrangements.
  final SigningPlan plan;
}

/// One person a hybrid session seats besides the notary and the client (SHIP-17), from
/// the contracts' `HybridParticipantSchema`.
class HybridParticipant {
  const HybridParticipant({
    required this.role,
    required this.email,
    required this.appearsInPerson,
  });

  /// `principal` or `witness`.
  final String role;
  final String email;

  /// `appearanceMode` is `in_person`; otherwise they join `remote`.
  final bool appearsInPerson;
}

List<HybridParticipant> _hybridParticipantsFrom(Object? raw) =>
    <HybridParticipant>[
      if (raw is List)
        for (final Object? row in raw)
          if (row is Map<String, Object?> &&
              row['email'] is String &&
              row['role'] is String)
            HybridParticipant(
              role: row['role']! as String,
              email: row['email']! as String,
              appearsInPerson: row['appearanceMode'] == 'in_person',
            ),
    ];

/// The secretary contact web shows the client: "name / phone", or whichever is set, or
/// null (FLOW-6, `quote-client-notice.tsx`).
String? secretaryContactOf(Object? name, Object? phone) {
  final String n = name is String ? name.trim() : '';
  final String p = phone is String ? phone.trim() : '';
  if (n.isNotEmpty && p.isNotEmpty) return '$n / $p';
  if (p.isNotEmpty) return p;
  if (n.isNotEmpty) return n;
  return null;
}

/// How long a priced quote waits for payment on a server that does not send its own
/// `quoteExpiresAt` (FLOW-3).
///
/// `QUOTE_PAYMENT_WINDOW_MINUTES` in `packages/contracts` on `staging` and `docusign`
/// (`appointments.schema.ts`); `dev` sends the deadline instead.
const Duration quotePaymentWindow = Duration(minutes: 30);

class BookingQuote {
  const BookingQuote({
    required this.appointmentId,
    required bool isPaymentRequired,
    required this.totalFeePhp,
    required this.isPaid,
    this.notes,
    this.meetingAddress,
    this.hybridParticipants = const <HybridParticipant>[],
    this.hybridSetupNeedsConfirmation = false,
    this.offeredSlots = const <DateTime>[],
    this.sessionMode,
    this.documentLines = const <QuotedDocument>[],
    this.breakdown,
    this.status,
    this.quoteAppointmentId,
    this.purpose = AppointmentPurpose.notarization,
    this.durationMinutes,
    this.scheduledAt,
    this.paymentReference,
    this.paysDirectly = false,
    this.declineReturnsToPool = false,
    this.expiresAt,
    this.secretaryContact,
    this.paymentChannel,
    this.availablePaymentChannels = const <QuotePaymentChannel>[],
  }) : _feeDue = isPaymentRequired;

  final String appointmentId;

  /// `quotePaymentChannel` on the review request: how this quote is settled, once the
  /// notary or the client has set it. Null while the client still has to choose (#1186).
  final String? paymentChannel;

  /// The ways the client may choose to pay, from the charge ([withCharge]). Empty when
  /// a method is already set or the charge has not been read.
  final List<QuotePaymentChannel> availablePaymentChannels;

  /// Whether the client must pick how to pay before paying or accepting (#1186).
  bool get needsPaymentChannelChoice => availablePaymentChannels.isNotEmpty;

  /// Who to contact after paying, as web words it: "name / phone", or whichever is set
  /// (FLOW-6). Null when the notary gave neither.
  final String? secretaryContact;

  /// When an unpaid quote is cancelled by the server (FLOW-3).
  ///
  /// `expireUnpaidQuotes` cancels an appointment still in `quote_sent` [quotePaymentWindow]
  /// after `quoteSentAt`. A review quote has such an appointment only once it is priced
  /// (`quoteAppointmentId`); without one nothing expires, so this is null — which is also
  /// how web's countdown decides.
  final DateTime? expiresAt;

  /// Whether declining hands the request to other notaries rather than closing it (MQA-4).
  ///
  /// `declineQuote` releases a request the client started (`initiatedBy: "client"`) to the
  /// open pool and closes only one a notary started; web words its message the same way.
  /// False when the review request does not say, which keeps the closing sentence.
  final bool declineReturnsToPool;
  final bool _feeDue;

  /// Whether this quote is settled away from the platform: billed to a company retainer,
  /// or waived. The client accepts it without paying (`acceptQuote`), whatever its total.
  bool get isSettledOffPlatform =>
      paymentChannel == 'billing_arrangement' || paymentChannel == 'waived';

  bool get isPaymentRequired => _feeDue && !isSettledOffPlatform;

  /// The notary asked to be paid directly (GCash, Maya, bank transfer) rather than through
  /// the e-invoice. Known only once [withCharge] has read the payment status.
  final bool paysDirectly;

  /// The paid charge's reference ([QuotePayment.paymentReference]), shown on the
  /// accepted quote as the client's receipt. Null until paid.
  final String? paymentReference;

  /// What is being quoted (CON-6): the review request's `appointmentPurpose`.
  ///
  /// **Defaults to a notarisation**, as the contract does
  /// (`AppointmentPurposeEnum.default("notarization")`), so a payload from before the field
  /// existed reads the way the server would read it. A consultation quote has no document
  /// lines and prices the lawyer's time, so the screen words it differently.
  final AppointmentPurpose purpose;

  /// The consultation's length as quoted (`quoteDurationMinutes`), null for a notarisation.
  final int? durationMinutes;

  /// The time the quote fixes (`quoteScheduledAt`), when it fixes one.
  ///
  /// Null with no [offeredSlots] means an instant booking: `resolveAcceptedQuoteSlot`
  /// schedules the meeting at the moment of acceptance (`resolveInstantQuoteScheduledAt`).
  final DateTime? scheduledAt;

  bool get isConsultation => purpose == AppointmentPurpose.consultation;
  final int totalFeePhp;
  final bool isPaid;

  /// The staging appointment this quote's meeting charge lives on (PAL-16).
  ///
  /// **Only meaningful on a [reviewQuote] result.** `quoteTotalPhp` — what
  /// [isPaymentRequired]/[totalFeePhp] are built from on that path — is what the ENP
  /// typed for the document alone. The platform then adds the Qredits fee, processing and
  /// VAT on top, so the two figures are different numbers by design, not by bug (see
  /// `QA-PAY-1`'s "the screen states one price and the charge is another"). This id, when
  /// present, is where the real charge can be read: `GET
  /// /appointments/{quoteAppointmentId}/booking-quote/payment`, i.e. [RequestClient]'s own
  /// [HttpRequestClient.quotePaymentStatus]. Null when the ENP's fee is zero — the server
  /// creates no staging appointment for a free quote, so there is nothing further to read.
  final String? quoteAppointmentId;

  /// The server's `sessionMode` for this quote (NPR-2).
  ///
  /// **Carried rather than collapsed to a boolean.** This screen used to keep only
  /// "is it a video meeting", which answers what to tell the user next but not whether
  /// cash is allowed — `bookingQuoteCashAllowed` is `in_person` only, and the two
  /// questions stop agreeing the moment a third mode matters.
  final SessionMode? sessionMode;

  /// Null when the server sent no itemisation — the total is then shown alone rather than
  /// beside a breakdown that does not explain it (FR-REQ-05).
  /// What the notary said alongside the price (`quoteNotes`).
  final String? notes;

  /// Where an in-person session happens (`quoteMeetingAddress`, SHIP-15): the notary must
  /// give it to send an in-person quote, so the client needs it to know where to go. Null
  /// for a remote or consultation quote, and for one sent before the field existed.
  final String? meetingAddress;

  /// The other people a hybrid session seats and how each appears (`hybridParticipants`,
  /// SHIP-17). Set up by the notary; the client reads it here and confirms it.
  final List<HybridParticipant> hybridParticipants;

  /// Whether the client still has to confirm that setup before accepting or paying.
  ///
  /// Mirrors `assertHybridSetupConfirmed` and `hybridSetupAwaitingConfirmation`: a hybrid
  /// request with saved participants, neither confirmed (`hybridSetupConfirmedAt`) nor
  /// locked by payment (`hybridSetupLockedAt`). Without participants there is nothing to
  /// confirm, which is every request the phone itself creates.
  final bool hybridSetupNeedsConfirmation;

  /// Times the notary offered (`quoteProposedSlots`).
  ///
  /// **When this is not empty the user must pick one.** `resolveAcceptedQuoteSlot` refuses
  /// an acceptance whose `selectedSlot` is not among them, so an accept sent without one is
  /// a `BAD_REQUEST` the user cannot act on (`WN-180`). The web client refuses it on the
  /// client for the same reason.
  final List<DateTime> offeredSlots;

  /// Whether the session happens over video, which decides what happens next.
  ///
  /// `sessionUsesVideoMeeting` — remote and hybrid do, in-person does not. Derived from
  /// [sessionMode] rather than stored, so it cannot disagree with it.
  bool get isVideoMeeting => sessionMode?.usesVideoMeeting ?? false;

  /// Whether the server permits accepting this quote as cash (NPR-2).
  ///
  /// `bookingQuoteCashAllowed(sessionMode)` — in-person only. A remote or hybrid quote is
  /// refused outright by `acceptQuote`, so offering the control would be offering an
  /// action that cannot finish. An unstated mode offers nothing: the safe direction is the
  /// path the server always accepts.
  ///
  /// **Never for a consultation** (CON-7, caught by `CON7-T02`). A consultation is
  /// remote-only, yet the server still guards against "unexpected in_person rows" on one
  /// (`estimateConsultationSessionTokenCharge`); such a row would otherwise be offered cash
  /// for a video session.
  ///
  /// **Remote notarisation too, once cash is the chosen channel** (#1186): the server's
  /// `bookingQuoteCashAllowed(sessionMode, quotePaymentChannel)` allows a remote session
  /// whose quote is set to `cash`.
  bool get allowsCashPayment =>
      !isConsultation &&
      !isSettledOffPlatform &&
      (sessionMode == SessionMode.inPerson ||
          (sessionMode == SessionMode.remote && paymentChannel == 'cash'));

  /// `bookingQuoteRequiresWalletPayment` — a video session must be paid before it confirms.
  bool get requiresOnlinePayment =>
      isPaymentRequired && (sessionMode?.usesVideoMeeting ?? false);

  /// Whether accepting needs a time chosen first.
  bool get requiresSlot => offeredSlots.isNotEmpty;

  /// The only time offered, which is therefore the booked time: there is nothing to
  /// choose (PAL-72 step 2, decided 2026-10-07: the lawyer quotes a consultation with one
  /// time). Null when none or several were offered.
  DateTime? get soleSlot =>
      offeredSlots.length == 1 ? offeredSlots.single : null;

  /// The signing arrangement, where the quote states one (NPR-2).
  ///
  /// **The first line's plan, not a merged one.** Every quoted document in a request shares
  /// one session, so the lines agree in practice; merging them would invent an arrangement
  /// no ENP set if they ever did not.
  SigningPlan get plan => documentLines.isEmpty
      ? const SigningPlan.unstated()
      : documentLines.first.plan;

  /// What the ENP priced, document by document (`WN-181`).
  ///
  /// **A per-document quote is its own itemisation.** [FeeBreakdown] is the platform's
  /// four-line shape — notarial, convenience, processing, VAT — and an ENP's quote states
  /// none of those: it sets a fee per instrument. Building a `FeeBreakdown` from it would
  /// mean writing "VAT ₱0" and "Processing ₱0" beside a price whose composition nobody
  /// declared, which is the invented itemisation `FeeBreakdown.isConsistent` exists to
  /// prevent.
  final List<QuotedDocument> documentLines;

  /// The sum of the per-document fees the server returned, leaving out any not yet priced
  /// (MUL-7).
  int get documentFeesPhp => documentLines.fold<int>(
    0,
    (int sum, QuotedDocument line) => sum + (line.feePhp ?? 0),
  );

  /// How many documents the notary has not priced yet (MUL-7).
  int get unpricedDocuments =>
      documentLines.where((QuotedDocument line) => line.feePhp == null).length;

  final FeeBreakdown? breakdown;

  /// The review request's `status` (`DocumentReviewRequestStatusEnum`).
  final String? status;

  /// Whether the quote has been answered and is no longer the client's to accept (PAL-81).
  ///
  /// **The server's record, not this visit's.** `approved` is what `acceptQuote` and the
  /// payment finaliser both write once the quote is taken; the other three close it
  /// without a booking. Reopening an answered quote must not offer Pay or Accept again.
  bool get isAnswered => switch (status) {
    'approved' || 'rejected' || 'declined' || 'cancelled' => true,
    _ => false,
  };

  /// Whether the fee may be shown broken down.
  ///
  /// An itemisation that does not sum to the total is worse than none: it invites the user
  /// to believe they have seen every charge. [FeeBreakdown.isConsistent] is the same rule
  /// REQ-1 already applies on review.
  bool get isItemisable {
    // **Nothing to pay is nothing to itemise** (`WN-185`). A quote can total zero — the
    // server returns `quoteTotalPhp: null` when the fees sum to nothing — and that is the
    // one case `acceptQuote` takes without payment. Requiring an itemisation of a price
    // that does not exist blocked the only quote this build can accept.
    if (totalFeePhp == 0) return true;
    // **The platform breakdown is checked first, when there is one** (PAL-16, reordered).
    // It used to be the other way round — `documentLines` first — on the assumption the
    // two never coexist: an ENP itemises per document, the platform breakdown is the
    // in-app payment flow's own shape, and `WN-181` documents them as alternatives. PAL-16
    // breaks that assumption on purpose: this quote can now carry both, the ENP's lines
    // *and* [withCharge]'s real breakdown, because the charge is read separately from a
    // different endpoint. When it is present it is the authoritative total — the ENP's
    // lines were never meant to sum to a platform-inclusive figure, and checking them
    // against one first would refuse a perfectly good quote as "these lines don't add up".
    final FeeBreakdown? parts = breakdown;
    if (parts != null) {
      // The itemisation must also agree with the amount actually being charged. A
      // breakdown that adds up to its own total while the quote asks for a different one
      // explains a price the user is not being asked to pay.
      return parts.isConsistent && parts.totalPhp == totalFeePhp;
    }
    // A per-document quote is itemised when its lines account for the whole price — the
    // ordinary ENP path, which carries no platform breakdown at all.
    // A line not yet priced (MUL-7) means the lines cannot account for the price.
    if (documentLines.isNotEmpty) {
      if (documentLines.any((QuotedDocument line) => line.feePhp == null)) {
        return false;
      }
      return documentFeesPhp == totalFeePhp;
    }
    return false;
  }

  /// Overlays the real charge (PAL-16) onto this quote.
  ///
  /// **[charge]'s numbers win.** `totalFeePhp` and [isPaymentRequired] were built from the
  /// ENP's own typed fee (`quoteTotalPhp`), which is only the notarial line; `charge` is
  /// read from the meeting payment status the platform will actually bill
  /// (`booking-quote/payment`), and it is always the larger and the correct one whenever
  /// the session carries a Qredits fee. Everything else — the document lines, the signing
  /// plan, the offered slots — is the ENP's and unaffected: the charge endpoint knows
  /// nothing about any of it.
  ///
  /// **The paid flag is the charge's too** (PAL-81). The review request cannot say it, so
  /// [reviewQuote] builds every quote unpaid; dropping [QuotePayment.isPaid] here is what
  /// put "Pay and accept" in front of a client who had already paid.
  ///
  /// **No processing fee where the server charges none** (VD-29). The payment status
  /// prices a quote with no payment intent yet with AltPayNet's card MDR
  /// (shouldIncludeMeetingProcessingFee, appointments.service.ts:7606), but a
  /// direct, PayMongo or cash quote is charged without it (appointmentPricing,
  /// quote-einvoice.service.ts:773-777; quote-paymongo.service.ts:265-269). For a
  /// locked channel of that kind the fee and its VAT are taken out here; while the
  /// client is still choosing, breakdownFor does it for the method picked.
  BookingQuote withCharge(QuotePayment charge) {
    final bool noFee =
        charge.availablePaymentChannels.isEmpty &&
        FeeBreakdown.channelHasNoProcessingFee(
          paymentChannel,
          paysDirectly: charge.isExternal,
        );
    final FeeBreakdown? raw = charge.breakdown;
    final FeeBreakdown? fee = noFee && raw != null && raw.isConsistent
        ? raw.withoutProcessingFee()
        : raw;
    final int total = fee == null || identical(fee, raw)
        ? charge.totalFeePhp
        : charge.totalFeePhp - (raw!.totalPhp - fee.totalPhp);
    return _withChargeParts(charge, fee, total);
  }

  /// What a direct payment asks for, from the charge's amountDuePhp: the same
  /// processing fee comes out when withCharge took it out.
  int? directAmountDueFor(QuotePayment charge) {
    final int? due = charge.amountDuePhp;
    if (due == null) return null;
    final BookingQuote merged = withCharge(charge);
    return due - (charge.totalFeePhp - merged.totalFeePhp);
  }

  /// The breakdown for [picked] while the client chooses how to pay: the processing
  /// fee only for AltPayNet online payment, as the server charges it.
  FeeBreakdown? breakdownFor(QuotePaymentChannel? picked) {
    final FeeBreakdown? raw = breakdown;
    if (raw == null || !raw.isConsistent) return raw;
    if (picked == QuotePaymentChannel.altpaynet) return raw;
    return raw.withoutProcessingFee();
  }

  /// The total for [picked]; see [breakdownFor].
  int totalFor(QuotePaymentChannel? picked) {
    final FeeBreakdown? raw = breakdown;
    final FeeBreakdown? fee = breakdownFor(picked);
    if (raw == null || fee == null) return totalFeePhp;
    return totalFeePhp - (raw.totalPhp - fee.totalPhp);
  }

  BookingQuote _withChargeParts(
    QuotePayment charge,
    FeeBreakdown? fee,
    int total,
  ) => BookingQuote(
    appointmentId: appointmentId,
    isPaymentRequired: total > 0,
    totalFeePhp: total,
    isPaid: charge.isPaid,
    notes: notes,
    meetingAddress: meetingAddress,
    hybridParticipants: hybridParticipants,
    hybridSetupNeedsConfirmation: hybridSetupNeedsConfirmation,
    offeredSlots: offeredSlots,
    sessionMode: sessionMode,
    documentLines: documentLines,
    breakdown: fee,
    status: status,
    quoteAppointmentId: quoteAppointmentId,
    purpose: purpose,
    durationMinutes: durationMinutes,
    scheduledAt: scheduledAt,
    paymentReference: charge.paymentReference,
    paysDirectly: charge.isExternal,
    declineReturnsToPool: declineReturnsToPool,
    expiresAt: expiresAt,
    secretaryContact: secretaryContact,
    paymentChannel: paymentChannel,
    availablePaymentChannels: charge.availablePaymentChannels,
  );

  /// This quote with another breakdown and total (the method picked).
  BookingQuote withBreakdown(FeeBreakdown? breakdown, int totalFeePhp) =>
      BookingQuote(
        appointmentId: appointmentId,
        isPaymentRequired: isPaymentRequired,
        totalFeePhp: totalFeePhp,
        isPaid: isPaid,
        notes: notes,
        meetingAddress: meetingAddress,
        hybridParticipants: hybridParticipants,
        hybridSetupNeedsConfirmation: hybridSetupNeedsConfirmation,
        offeredSlots: offeredSlots,
        sessionMode: sessionMode,
        documentLines: documentLines,
        breakdown: breakdown,
        status: status,
        quoteAppointmentId: quoteAppointmentId,
        purpose: purpose,
        durationMinutes: durationMinutes,
        scheduledAt: scheduledAt,
        paymentReference: paymentReference,
        paysDirectly: paysDirectly,
        declineReturnsToPool: declineReturnsToPool,
        expiresAt: expiresAt,
        secretaryContact: secretaryContact,
        paymentChannel: paymentChannel,
        availablePaymentChannels: availablePaymentChannels,
      );

  static BookingQuote? fromJson(Map<String, Object?> json) {
    final Object? id = json['appointmentId'];
    if (id is! String || id.isEmpty) return null;
    final Object? breakdown = json['breakdown'];
    final Object? total = json['totalFeePhp'];
    return BookingQuote(
      appointmentId: id,
      isPaymentRequired: json['required'] == true,
      totalFeePhp: total is int ? total : (total is num ? total.toInt() : 0),
      isPaid: json['paid'] == true,
      breakdown: breakdown is Map<String, Object?>
          ? FeeBreakdown.fromJson(breakdown)
          : null,
      status: json['status'] as String?,
      paymentReference: switch (json['referenceNumber']) {
        final String ref when ref.trim().isNotEmpty => ref.trim(),
        _ => null,
      },
    );
  }
}

/// Whether the client may cancel a booking in [status] (PAL-81).
///
/// **Transcribed from `canClientCancelAppointment`** (`apps/backend/src/modules/v1/
/// appointments/lib/can-client-cancel-appointment.ts`): `pending`, `quote_sent` and
/// `confirmed` only. Once the session has started or ended, or the booking is cancelled or
/// declined, the server refuses, so the control is not drawn.
bool clientCanCancelBooking(String status) =>
    status == 'pending' || status == 'quote_sent' || status == 'confirmed';

/// What cancelling would actually cost, before it is done.
///
/// Transcribed from `ClientCancelPreviewSchema`. SF-24's rule is that a consequence is
/// stated before the action, and a cancellation fee discovered afterwards is exactly the
/// outcome that rule exists to prevent.
class CancelPreview {
  const CancelPreview({
    required this.appointmentId,
    required this.isFirstFreeCancellation,
    required this.cancellationFeePhp,
    required this.deferFeeToNextQuotePhp,
    required this.creditToTokenPhp,
  });

  final String appointmentId;
  final bool isFirstFreeCancellation;
  final int cancellationFeePhp;

  /// The fee is **not** charged now — it is added to the next paid quote. Saying "you will
  /// be charged ₱75" would be wrong about when, which is the part the user plans around.
  final int deferFeeToNextQuotePhp;

  /// What an already-made payment becomes: wallet credit, not a refund to the card.
  final int creditToTokenPhp;

  bool get isFree => cancellationFeePhp == 0 && deferFeeToNextQuotePhp == 0;

  static CancelPreview? fromJson(Map<String, Object?> json) {
    final Object? id = json['appointmentId'];
    if (id is! String || id.isEmpty) return null;
    int amount(String key) {
      final Object? value = json[key];
      return value is int ? value : (value is num ? value.toInt() : 0);
    }

    return CancelPreview(
      appointmentId: id,
      isFirstFreeCancellation: json['isFirstFreeCancellation'] == true,
      cancellationFeePhp: amount('cancellationFeePhp'),
      deferFeeToNextQuotePhp: amount('deferFeeToNextQuotePhp'),
      creditToTokenPhp: amount('creditToTokenPhp'),
    );
  }
}

/// Asking for a notary, being quoted, and getting out again (WIR-14).
abstract interface class RequestClient {
  /// What [enpId] will notarise, and at what price.
  Future<List<RequestDocumentType>> documentTypes(String enpId);

  /// The instrument names a document may be labelled with (`WN-174`).
  ///
  /// `documents[].documentType` is required by the create contract, and this is the list
  /// the web client builds its options from — `GET /legal-templates/forms`, whose titles
  /// are the same values `DOCUMENT_INSTRUMENT_OPTIONS` uses. Fetched rather than hardcoded,
  /// so a template added on the server appears here without a store release.
  Future<List<String>> instrumentTypes();

  /// Creates the appointment. See [HttpRequestClient.submit] for the duplicate rule.
  Future<SubmittedRequest> submit(RequestDraft draft);

  /// The fee breakdown for an appointment's quote.
  Future<BookingQuote> quote(String appointmentId);

  /// The quote an ENP sent on a pooled request (`WN-179`).
  ///
  /// **Read from the request itself**, not from a quote endpoint: the quote's fields live
  /// on `DocumentReviewRequestSchema`, so `GET /document-review-requests/{id}` is the whole
  /// answer and a second round trip would only be a second thing to fail.
  Future<BookingQuote?> reviewQuote(String requestId);

  /// The standing offers on an open-pool request, newest server order.
  ///
  /// **The same GET as [reviewQuote], read for a different field.** Offers ride on
  /// `DocumentReviewRequestSchema` beside the quote, so there is no offers endpoint to call
  /// and no second round trip to make.
  Future<MarketplaceOfferBoard> reviewOffers(String requestId);

  /// Picks one offer, which assigns that ENP and materialises the quote.
  ///
  /// After this the request reads `quote_sent` and [reviewQuote] answers, so the caller's
  /// next screen is the ordinary quote — nothing about accepting, declining or paying
  /// changes for an offer that was chosen this way.
  Future<void> selectOffer(String requestId, String offerId);

  /// Accepts it. Payment is deliberately not part of this (`WN-179`).
  ///
  /// [selectedSlot] is required when the quote offered times — see
  /// [BookingQuote.requiresSlot].
  ///
  /// [confirmHybridSetup] is the client's own confirmation of a hybrid session's signing
  /// setup (SHIP-17): the server refuses to accept or take payment for one with saved
  /// participants until it is given. Pass it only after the client has ticked the box.
  Future<void> acceptReviewQuote(
    String requestId, {
    DateTime? selectedSlot,
    bool wasPaidOnline = false,
    bool payInCash = false,
    bool confirmHybridSetup = false,
  });

  /// Declines it, with the reason the contract requires (1–2000 characters).
  Future<void> declineReviewQuote(String requestId, {required String reason});

  /// Withdraws a request the user no longer wants (QA-DOC-2 F4).
  ///
  /// **The server has no delete, and that is the right shape.** A notarisation request an
  /// ENP may already have read is not something a client gets to erase; what they get to
  /// do is take it back. `cancel` is the endpoint built for exactly that — it refuses
  /// anyone but the request's own client, and refuses a request that has moved past
  /// `open`, `pending` or `quote_sent`.
  /// [poolAction] is 'return_to_pool' or 'cancel_completely' for an open-pool upload
  /// (sent as the body's poolAction). Null keeps the older behaviour: no body, and a
  /// second cancel when the server releases the request to the pool (MQA-4).
  Future<void> cancelReviewRequest(String requestId, {String? poolAction});

  /// Opens a checkout for a priced quote (`WN-186`).
  ///
  /// Two calls behind one method, because they are one step to the user and neither is
  /// useful alone: `quote-appointment` creates the staging appointment the payment routes
  /// are keyed on, and `booking-quote/payment` asks the provider for a checkout.
  /// [confirmHybridSetup] as on [acceptReviewQuote]: `quote-appointment` takes it too.
  Future<QuotePayment> startQuotePayment(
    String requestId, {
    DateTime? selectedSlot,
    bool confirmHybridSetup = false,
  });

  /// Stands in for the provider, where the server offers that (`WN-187`).
  ///
  /// Development only, and the server decides: it exists so the flow can be walked without
  /// a live card, and it is refused outright anywhere it should not be.
  Future<void> simulateQuotePayment(String appointmentId);

  /// Whether that payment has landed yet.
  ///
  /// **Asked, never assumed.** The user pays on the provider's own page, so nothing tells
  /// the app when they are done — returning from the browser is not evidence of payment,
  /// only of leaving it.
  Future<QuotePayment> quotePaymentStatus(String appointmentId);

  /// Records how the client will pay a quote the notary left open (#1186).
  ///
  /// `POST /appointments/{id}/booking-quote/payment-channel`, on the quote's staging
  /// appointment. The server checks the channel is still offered and refuses anything
  /// else; the caller re-reads the quote and its charge afterwards rather than assuming.
  Future<void> selectQuotePaymentChannel(
    String appointmentId,
    QuotePaymentChannel channel,
  );

  /// Accepts the quote. Explicit and separate — never folded into submission.
  Future<void> acceptQuote(String appointmentId);

  /// What cancelling would cost. Always called before [cancel].
  Future<CancelPreview> cancelPreview(String appointmentId);

  /// The booked appointment's `status` (`GET /appointments/{id}`), null when absent.
  ///
  /// Read so a reopened quote offers "Cancel this booking" only while the server would
  /// take it (PAL-81): see [clientCanCancelBooking].
  Future<String?> bookingStatus(String appointmentId);

  /// VD-29: the booked appointment's `status` and how its quote is collected
  /// (`quotePaymentChannel`), from the same `GET /appointments/{id}`. The payment
  /// status endpoint stops answering once the appointment is `in_session`, so this is
  /// what still says a confirmed quote was paid directly to the notary.
  Future<({String? status, String? quotePaymentChannel})> bookingState(
    String appointmentId,
  ) async =>
      (status: await bookingStatus(appointmentId), quotePaymentChannel: null);

  /// Cancels a booked appointment.
  ///
  /// [reasonCode] is the contract's preset (`CLIENT_CANCEL_REASON_OPTIONS`); the server
  /// defaults it to `other` when omitted, so an unrecognised preset is never invented here.
  Future<void> cancel(
    String appointmentId, {
    required String reason,
    String? reasonCode,
  });
}

/// The shipped implementation, reachable because of BEN-1.
class HttpRequestClient implements RequestClient {
  const HttpRequestClient(this._dio);

  final Dio _dio;

  static String get appointmentsEndpoint =>
      '${ApiConstants.versionedUrl}/appointments';

  /// The open pool (`WN-174`). Not `/appointments`, which books a named notary.
  static String get profileEndpoint =>
      '${ApiConstants.versionedUrl}/profile/me';

  static String get reviewRequestsEndpoint =>
      '${ApiConstants.versionedUrl}/document-review-requests';

  static String reviewRequestEndpoint(String id) =>
      '$reviewRequestsEndpoint/$id';
  static String acceptReviewQuoteEndpoint(String id) =>
      '${reviewRequestEndpoint(id)}/accept-quote';
  static String declineReviewQuoteEndpoint(String id) =>
      '${reviewRequestEndpoint(id)}/decline-quote';

  /// `POST /document-review-requests/{id}/select-offer` — the contract's own path.
  ///
  /// Its summary is the whole feature in one line: *"Client selects one open-pool
  /// marketplace offer; assigns the ENP and materializes the quote for pay/accept"*.
  static String selectOfferEndpoint(String id) =>
      '${reviewRequestEndpoint(id)}/select-offer';

  /// `POST /document-review-requests/{id}/cancel` — the contract's own path.
  static String cancelReviewRequestEndpoint(String id) =>
      '${reviewRequestEndpoint(id)}/cancel';

  static String quoteAppointmentEndpoint(String id) =>
      '${reviewRequestEndpoint(id)}/quote-appointment';
  static String quotePaymentEndpoint(String appointmentId) =>
      '$appointmentsEndpoint/$appointmentId/booking-quote/payment';

  static String get legalTemplateFormsEndpoint =>
      '${ApiConstants.versionedUrl}/legal-templates/forms';

  static String get documentTypesEndpoint =>
      '${ApiConstants.versionedUrl}/enp-document-types';

  static String quoteEndpoint(String id) =>
      '$appointmentsEndpoint/$id/booking-quote/payment';
  static String acceptEndpoint(String id) =>
      '$appointmentsEndpoint/$id/booking-quote/accept';
  static String cancelPreviewEndpoint(String id) =>
      '$appointmentsEndpoint/$id/cancel-preview';
  static String cancelEndpoint(String id) => '$appointmentsEndpoint/$id/cancel';

  /// The header the key travels in.
  ///
  /// **The server does not read it yet** (`WN-075`). It is sent anyway so the day it does,
  /// no client release is needed; meanwhile [submit] enforces the same property from this
  /// side by looking before it creates.
  static const String idempotencyHeader = 'Idempotency-Key';

  @override
  Future<BookingQuote?> reviewQuote(String requestId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      reviewRequestEndpoint(requestId),
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) return null;
    // Null while the ENP has not answered — not an error. The screen already draws that
    // state, and calling it a failure would put an error in front of someone whose notary
    // is simply still reading.
    if (body['quoteSentAt'] is! String) return null;
    final Object? total = body['quoteTotalPhp'];
    final Object? slots = body['quoteProposedSlots'];
    final Object? mode = body['sessionMode'];
    final Object? duration = body['quoteDurationMinutes'];
    final Object? scheduled = body['quoteScheduledAt'];
    return BookingQuote(
      appointmentId: requestId,
      // CON-6 — what was bought, read from the review request, which is the only payload
      // that states it (`booking-quote/payment` carries the charge and nothing else).
      purpose: AppointmentPurpose.fromWire(
        body['appointmentPurpose'] as String?,
      ),
      durationMinutes: duration is num ? duration.toInt() : null,
      scheduledAt: scheduled is String ? DateTime.tryParse(scheduled) : null,
      // **True, not convenient** (`WN-185`). This was hardcoded false because payment was
      // out of scope, which is a statement about our build rather than about the quote —
      // and the server does not care what we scoped: `acceptQuote` refuses any priced quote
      // that has not been paid, and refuses cash outright on a remote session
      // (`bookingQuoteCashAllowed` allows it only `in_person`). A quote with a fee needs
      // paying before it can be accepted, and saying otherwise offered a control that could
      // not finish.
      isPaymentRequired: (total is num ? total.toInt() : 0) > 0,
      totalFeePhp: total is num ? total.toInt() : 0,
      isPaid: false,
      status: body['status'] as String?,
      secretaryContact: secretaryContactOf(
        body['quoteSecretaryName'],
        body['quoteSecretaryPhone'],
      ),
      // `quoteExpiresAt` where the server sends it: `dev` allows 24 hours and lets the ENP
      // change the deadline. Null there means no deadline. The deployed staging read has no
      // such key, so the same sum it makes: `quoteSentAt` plus the window.
      expiresAt: switch ((
        body.containsKey('quoteExpiresAt'),
        body['quoteExpiresAt'],
        body['quoteAppointmentId'],
        body['quoteSentAt'],
      )) {
        (true, final String at, _, _) => DateTime.tryParse(at),
        (true, _, _, _) => null,
        (false, _, final String _, final String sent) => DateTime.tryParse(
          sent,
        )?.add(quotePaymentWindow),
        _ => null,
      },
      declineReturnsToPool: switch (body['initiatedBy']) {
        final String by => by != 'enp',
        _ => false,
      },
      notes: body['quoteNotes'] as String?,
      paymentChannel: switch (body['quotePaymentChannel']) {
        final String channel when channel.isNotEmpty => channel,
        _ => null,
      },
      meetingAddress: switch (body['quoteMeetingAddress']) {
        final String address when address.trim().isNotEmpty => address.trim(),
        _ => null,
      },
      hybridParticipants: _hybridParticipantsFrom(body['hybridParticipants']),
      hybridSetupNeedsConfirmation:
          mode == 'hybrid' &&
          _hybridParticipantsFrom(body['hybridParticipants']).isNotEmpty &&
          body['hybridSetupConfirmedAt'] == null &&
          body['hybridSetupLockedAt'] == null,
      offeredSlots: <DateTime>[
        if (slots is List)
          for (final Object? slot in slots)
            if (slot is String)
              if (DateTime.tryParse(slot) case final DateTime at) at,
      ],
      // `remote` and `hybrid` both meet over video; `in_person` does not. The distinction
      // decides what the user is told to do next, which is the one thing they need from
      // this screen after they have agreed to the price.
      sessionMode: SessionMode.fromWire(mode is String ? mode : null),
      documentLines: <QuotedDocument>[
        if (body['files'] case final List<Object?> files)
          for (final Object? file in files)
            // **Every document, priced or not** (MUL-7). A file without a fee used to be
            // dropped, so a two-document request quoted on one showed a single line and
            // the client could not tell the other was still to come.
            if (file is Map<String, Object?>)
              QuotedDocument(
                // The instrument, falling back to the file's own name: a line with no
                // words is a number the user cannot check.
                label:
                    (file['documentType'] as String?)?.trim().isNotEmpty ??
                        false
                    ? (file['documentType']! as String).trim()
                    : ((file['displayName'] as String?) ?? '').trim(),
                feePhp: (file['feePhp'] as num?)?.toInt(),
                name: file['displayName'] as String?,
                // NPR-2 — who signs, in what order, and when. The ENP sets all of it on
                // the file when it sends the quote, and a quote that hides it leaves a
                // principal unaware that two other people are expected, or that their own
                // slot is an hour after everyone else's.
                plan: SigningPlan.fromJson(file),
              ),
      ],
      // PAL-16 — where the real charge lives, when there is one. Null on a free quote:
      // `ensureQuoteAppointmentForRow` only runs (server-side) when the ENP's own fee
      // total is above zero, so a free quote has no staging appointment to read.
      quoteAppointmentId: body['quoteAppointmentId'] as String?,
    );
  }

  @override
  Future<MarketplaceOfferBoard> reviewOffers(String requestId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      reviewRequestEndpoint(requestId),
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      return const MarketplaceOfferBoard.empty();
    }
    return MarketplaceOfferBoard.fromRequestJson(body);
  }

  @override
  Future<void> selectOffer(String requestId, String offerId) async {
    await _dio.post<Object?>(
      selectOfferEndpoint(requestId),
      data: <String, Object?>{'offerId': offerId},
    );
  }

  @override
  Future<void> acceptReviewQuote(
    String requestId, {
    DateTime? selectedSlot,
    bool wasPaidOnline = false,
    bool payInCash = false,
    bool confirmHybridSetup = false,
  }) async {
    if (payInCash && wasPaidOnline) {
      // One quote is settled one way. Sending both would leave the server to pick, and a
      // client that cannot say how it paid has no business accepting.
      throw FailureMapper.of(FailureKind.validation);
    }
    await _dio.post<Object?>(
      acceptReviewQuoteEndpoint(requestId),
      // **Provider-bound for an in-person request** (walk 2026-10-15): accepting starts the
      // DocOnChain signing project, and the round trip took 18 s from a desktop. On the
      // shared 10 s the accept landed while the phone reported an error and put "Accept
      // quote" back on screen.
      options: providerCallOptions(),
      data: <String, Object?>{
        // The server checks the payment itself; this states which route was taken.
        //
        // **`cash` is now one of them** (NPR-2). It was omitted because this client could
        // not offer it, which the comment recorded as though it were the contract's rule —
        // but `bookingQuoteCashAllowed` permits it for an in-person session, and web has
        // always allowed an eligible in-person quote to be accepted that way. The eligible
        // check lives on `BookingQuote.allowsCashPayment`, reading the same `sessionMode`
        // the server reads; the server refuses anything else regardless.
        if (payInCash) 'paymentMethod': 'cash',
        if (wasPaidOnline) 'paymentMethod': 'online',
        // Sent only when there is one to send: the server resolves the time itself when no
        // slots were offered, and an unexpected key is a validation error rather than a
        // helpful hint.
        if (selectedSlot != null)
          'selectedSlot': selectedSlot.toUtc().toIso8601String(),
        // The client's tick on a hybrid session's signing setup (SHIP-17). Sent only when
        // given: the server ignores it for any other session, but "only when there is one"
        // is this body's rule.
        if (confirmHybridSetup) 'confirmHybridSetup': true,
      },
    );
  }

  @override
  Future<void> declineReviewQuote(
    String requestId, {
    required String reason,
  }) async {
    await _dio.post<Object?>(
      declineReviewQuoteEndpoint(requestId),
      data: <String, Object?>{'declineReason': reason},
    );
  }

  @override
  Future<void> cancelReviewRequest(
    String requestId, {
    String? poolAction,
  }) async {
    if (poolAction != null) {
      // The server acts on the chosen pool action, so there is no second cancel.
      await _dio.post<Object?>(
        cancelReviewRequestEndpoint(requestId),
        data: <String, Object?>{'poolAction': poolAction},
      );
      return;
    }
    // The id travels in the path, and the contract's input is the id alone — so there is
    // no body to send.
    final Response<Object?> first = await _dio.post<Object?>(
      cancelReviewRequestEndpoint(requestId),
    );
    // **A withdrawal, not a hand-off** (MQA-4, 2026-10-27, Miguel's call). `cancel` on a
    // request sent to one notary releases it to the open pool (`open`), and only cancels
    // an unassigned open one; the user had pressed "Delete ... cannot be undone" and found
    // the request still waiting for a notary. Once released it is unassigned, so the
    // second call is the one that withdraws it. Never more than two.
    final Object? body = first.data;
    if (body is Map && body['status'] == 'open') {
      await _dio.post<Object?>(cancelReviewRequestEndpoint(requestId));
    }
  }

  @override
  Future<QuotePayment> startQuotePayment(
    String requestId, {
    DateTime? selectedSlot,
    bool confirmHybridSetup = false,
  }) async {
    final Response<Object?> staged = await _dio.post<Object?>(
      quoteAppointmentEndpoint(requestId),
      data: <String, Object?>{
        if (selectedSlot != null)
          'selectedSlot': selectedSlot.toUtc().toIso8601String(),
        if (confirmHybridSetup) 'confirmHybridSetup': true,
      },
    );
    final Object? stagedBody = staged.data;
    final Object? appointmentId = stagedBody is Map<String, Object?>
        ? stagedBody['appointmentId']
        : null;
    if (appointmentId is! String || appointmentId.isEmpty) {
      // Without it there is nothing to pay against, and a checkout opened on a guess would
      // take money for an appointment nobody can find.
      throw FailureMapper.of(FailureKind.server);
    }

    // **The status is read before a checkout is asked for** (`WN-187`). When the server is
    // standing in for the provider it expects no checkout at all — the web client skips
    // creating one for exactly this case — and asking anyway calls TLPE, which answers with
    // no payment options and fails the whole attempt.
    final QuotePayment current = await quotePaymentStatus(appointmentId);
    if (current.isPaid || current.canSimulate) return current;

    final Response<Object?> created = await _dio.post<Object?>(
      quotePaymentEndpoint(appointmentId),
    );
    return _paymentFrom(created.data, fallbackId: appointmentId);
  }

  @override
  Future<void> simulateQuotePayment(String appointmentId) async {
    await _dio.post<Object?>(
      '$appointmentsEndpoint/$appointmentId/meeting-payment/simulate',
    );
  }

  @override
  Future<QuotePayment> quotePaymentStatus(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      quotePaymentEndpoint(appointmentId),
    );
    return _paymentFrom(response.data, fallbackId: appointmentId);
  }

  /// `POST /appointments/{id}/booking-quote/payment-channel`.
  static String paymentChannelEndpoint(String appointmentId) =>
      '$appointmentsEndpoint/$appointmentId/booking-quote/payment-channel';

  @override
  Future<void> selectQuotePaymentChannel(
    String appointmentId,
    QuotePaymentChannel channel,
  ) async {
    await _dio.post<Object?>(
      paymentChannelEndpoint(appointmentId),
      data: <String, Object?>{'paymentChannel': channel.wire},
    );
  }

  /// The receipt parser, reachable from tests (NPR-2).
  ///
  /// **Exposed rather than duplicated.** A test that rebuilt this mapping would assert
  /// its own copy of the field names, which is exactly how a client starts reading a field
  /// the server stopped sending.
  @visibleForTesting
  static QuotePayment paymentForTest(
    Map<String, Object?> body, {
    required String fallbackId,
  }) => _paymentFrom(body, fallbackId: fallbackId);

  /// Reads a payment status body. Public because the direct-payment proof route returns the
  /// same shape and reads it through here rather than through a second copy.
  static QuotePayment parsePayment(
    Object? body, {
    required String fallbackId,
  }) => _paymentFrom(body, fallbackId: fallbackId);

  static QuotePayment _paymentFrom(Object? body, {required String fallbackId}) {
    final Map<String, Object?> json = body is Map<String, Object?>
        ? body
        : const <String, Object?>{};
    final Object? total = json['totalFeePhp'];
    final Object? url = json['checkoutUrl'];
    final Object? credit = json['releasedPaymentCreditPhp'];
    final Object? settledAt = json['settledAt'];
    final Object? breakdown = json['breakdown'];
    final Object? invoice = json['einvoice'];
    return QuotePayment(
      appointmentId: (json['appointmentId'] as String?) ?? fallbackId,
      // Absent reads as unpaid: treating an unreadable answer as settled would let the app
      // accept a quote nobody has paid for.
      isPaid: json['paid'] == true,
      totalFeePhp: total is num ? total.toInt() : 0,
      checkoutUrl: url is String && url.trim().isNotEmpty ? url.trim() : null,
      canSimulate: json['devSimulateEnabled'] == true,
      // NPR-2 — the receipt. Every field is the server's; none is derived here.
      reference: json['paymentIntentId'] as String?,
      provider: json['paymentProvider'] as String?,
      paymentMethod: json['bookingPaymentMethod'] as String?,
      settlement: PaymentSettlement.fromWire(json['settlementStatus']),
      settledAt: settledAt is String ? DateTime.tryParse(settledAt) : null,
      breakdown: breakdown is Map<String, Object?>
          ? FeeBreakdown.fromJson(breakdown)
          : null,
      refundRequestStatus: json['refundRequestStatus'] as String?,
      savedCreditPhp: credit is num ? credit.toInt() : null,
      // **`== true`, so an absent flag is "not invoiced".** The field is `undefined` unless
      // the platform has e-invoicing on, and reading that as invoiced would hide the
      // checkout from every client who is meant to use one.
      einvoiceEnabled: json['einvoiceEnabled'] == true,
      einvoiceReferenceNo: invoice is Map<String, Object?>
          ? invoice['referenceNo'] as String?
          : null,
      einvoiceIssuing:
          invoice is Map<String, Object?> && invoice['issuing'] == true,
      paymentReference: switch (json['referenceNumber']) {
        final String ref when ref.trim().isNotEmpty => ref.trim(),
        _ => null,
      },
      externalPayment: ExternalQuotePayment.fromJson(json['externalPayment']),
      amountDuePhp: json['amountDuePhp'] is num
          ? (json['amountDuePhp'] as num).toInt()
          : null,
      availablePaymentChannels: QuotePaymentChannel.listFrom(
        json['availablePaymentChannels'],
      ),
    );
  }

  @override
  Future<List<String>> instrumentTypes() async {
    final Response<Object?> response = await _dio.get<Object?>(
      legalTemplateFormsEndpoint,
    );
    final Object? body = response.data;
    final Object? rows = body is Map<String, Object?>
        ? (body['items'] ?? body['data'])
        : body;
    if (rows is! List) return const <String>[];
    return <String>[
      for (final Map<String, Object?> row
          in rows.whereType<Map<String, Object?>>())
        if (row['title'] case final String title)
          if (title.trim().isNotEmpty) title.trim(),
    ];
  }

  @override
  Future<List<RequestDocumentType>> documentTypes(String enpId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      documentTypesEndpoint,
      queryParameters: <String, Object?>{'enpId': enpId},
    );
    final Object? body = response.data;
    final Object? rows = body is Map<String, Object?> ? body['data'] : body;
    if (rows is! List) return const <RequestDocumentType>[];
    return rows
        .whereType<Map<String, Object?>>()
        .map(RequestDocumentType.fromJson)
        .nonNulls
        .toList();
  }

  /// Creates the appointment, **looking before it creates**.
  ///
  /// NFR-OFF-07 forbids retrying a non-idempotent request without confirmation, and the
  /// shell honours that: `POST` is not in the auto-retry allow-list. What it cannot prevent
  /// is the user pressing Submit again after a request that timed out — at which point
  /// nobody, client or user, knows whether the first one landed.
  ///
  /// The server has no idempotency support of any kind (`WN-075`), so this reconciles
  /// instead: a draft that has already been submitted once carries its key, and a second
  /// call lists the user's appointments and returns the matching one rather than creating a
  /// second booking for the same document, notary and time. Matching on those three is
  /// what the user would call "the same appointment" — an id cannot be used because the
  /// failed attempt never learned one.
  @override
  Future<SubmittedRequest> submit(RequestDraft draft) async {
    // **A client does not choose a notary, and this used to make them** (`WN-174`).
    //
    // The wizard posted to `POST /appointments` with a required `enpId` and `scheduledAt`,
    // which is the "book a named notary at a stated time" flow. The product is the other
    // one: documents go to an open pool, an ENP claims them and answers with a quote.
    // `CreateDocumentReviewRequestSchema` says so where the field is declared — *"when
    // omitted, the upload is posted to the open pool for any certified ENP to claim"* — and
    // the web client's principal upload form draws no notary picker for a marketplace
    // client, sending `documentTypeIds: []` and `proposedSlots: []` with it.
    // **A consultation may carry no files at all** (NPR-2). `CreateDocumentReviewRequestSchema`
    // refuses a notarisation with an empty `documents` array and allows a consultation with
    // one — the client is buying the lawyer's time, and there may be nothing to read yet.
    final bool isConsultation =
        draft.effectivePurpose == AppointmentPurpose.consultation;
    if (draft.bookingDocumentIds.isEmpty && !isConsultation) {
      throw FailureMapper.of(FailureKind.validation);
    }
    // The length is the price (NPR-2): the server stores it as `quoteDurationMinutes` and
    // prices `quoteFeePhp` from it, and the contract refuses a value off the 30-minute
    // ladder. Refused here rather than sent, so the user is not told a request left the
    // phone that the server will reject.
    final int? durationMinutes = isConsultation
        ? (draft.consultationDurationMinutes ??
              ConsultationDuration.defaultMinutes)
        : null;
    if (durationMinutes != null &&
        !ConsultationDuration.isAllowed(durationMinutes)) {
      throw FailureMapper.of(FailureKind.validation);
    }
    // **No client-supplied `documentType` guard any more** (NPR-1). It used to refuse a
    // draft without one, which made a marketplace client classify their own instrument
    // before the request could leave the phone. The create contract marks the field
    // optional and says the ENP sets it at quote time, so there is nothing to refuse.
    // A consultation is remote, whatever an older draft held (CON-22).
    final SessionMode? mode = draft.sessionModeToSend;
    if (mode != null && !mode.isPrincipalSelectable) {
      // A restored draft from a build that offered Hybrid. Refused here rather than sent:
      // neither surface offers it as a booking choice today, and silently submitting one
      // would put a request into a mode the client was never shown.
      throw FailureMapper.of(FailureKind.validation);
    }

    if (draft.wasSubmitted) {
      final SubmittedRequest? existing = await _findExisting(draft);
      if (existing != null) return existing;
    }

    // VD-29 step 4: the Document details step sets signers per document.
    final bool perDocumentSigners =
        !isConsultation &&
        draft.documents.any(
          (RequestDocument d) =>
              d.effectiveSignerCount > 1 || d.requesterNotSigner,
        );
    final Map<String, Object?>? signingDetails =
        !isConsultation && draft.needsSigningDetails && !perDocumentSigners
        ? await _signingDetails(draft)
        : null;
    final String? signerProfileName = perDocumentSigners
        ? await _signerProfileName()
        : null;
    Map<String, Object?>? detailsFor(RequestDocument document) {
      if (signerProfileName == null) return signingDetails;
      final bool notSigner = document.requesterNotSigner;
      final int count = document.effectiveSignerCount;
      if (count <= 1 && !notSigner) return null;
      return _signingDetailsFor(signerProfileName, count, notSigner);
    }

    // **"Consultation" when there is nothing to name it after**, which is exactly what
    // `resolveUploadRequestTitle` sends for a documentless consultation on web. Not a
    // catalogue string: the title travels to the server and is what the lawyer reads in
    // their queue, so it must be the same words on both clients regardless of the phone's
    // language (NFR-LOC-01 governs what the *user* reads, not what the wire carries).
    final String resolved = requestTitleFor(draft.documents);
    final String title = resolved.isEmpty && isConsultation
        ? consultationRequestTitle
        : resolved;
    final Response<Object?> response = await _dio.post<Object?>(
      reviewRequestsEndpoint,
      data: <String, Object?>{
        // `title` is required and bounded 1..255. It is never an id (CON-DEV-20): a
        // file id sent here became the request's name in the lawyer's queue and the
        // client's Requests list.
        'title': title.isEmpty ? unnamedDocumentRequestTitle : title,
        if ((draft.note ?? '').trim().isNotEmpty) 'note': draft.note!.trim(),
        if (mode != null) 'sessionMode': mode.wireName,
        'appointmentPurpose': draft.effectivePurpose.wireName,
        // Consultation only, and refused by the contract on anything else — which is why
        // the key is absent rather than null for a notarisation.
        'durationMinutes': ?durationMinutes,
        // A notarisation over video carries the session length the client asked for; the
        // notary may change it on the quote.
        if (!isConsultation && (mode?.usesVideoMeeting ?? true))
          'durationMinutes':
              draft.sessionMinutes ?? RequestDraft.defaultSessionMinutes,
        // **Required for a consultation** since Sean's 10/13 change: the server refuses
        // one without it ("Accept the Online Consultation Disclaimer…") and records when it
        // was given. Absent for a notarisation, which the contract does not ask about.
        if (isConsultation)
          'disclaimerAccepted': draft.consultationDisclaimerAccepted,
        // Consultation only, like web: the fields of law the concern falls under, then the
        // two free-text entries. Optional on the server; an empty list is a valid answer.
        if (isConsultation)
          'legalSpecializations': draft.legalSpecializationsToSend,
        // **Always sent, never omitted** (NPR-1). `clientRecordingRequested` decides
        // whether the REN room is recorded; leaving it out would let the server default
        // stand in for an answer the client gave. An in-person request sends `false`,
        // which is the same rule web applies inline on its principal upload form.
        'clientRecordingRequested': draft.recordingPreferenceToSend,
        // Empty deliberately: the comment on the field calls it legacy and says the ENP
        // sets services at quote time. The web client sends it empty for the same reason.
        'documentTypeIds': const <String>[],
        // **One row per stored file, named after its own document** (MUL-3). A request
        // used to carry one document, so every row took the request's title; with several,
        // each keeps the name the client gave it, which is what the notary reads.
        'documents': <Map<String, Object?>>[
          for (final RequestDocument document in draft.documents)
            for (final String id in document.fileObjectIds)
              <String, Object?>{
                'fileObjectId': id,
                if (document.title.trim() case final String name
                    when name.isNotEmpty)
                  'displayName': name,
                // FLOW-5: the register's purpose, per document as web sends it.
                if (document.purpose.trim() case final String purpose
                    when purpose.isNotEmpty)
                  'purposeOfNotarization': purpose,
                'signingDetails': ?detailsFor(document),
                // **`documentType` is absent, not empty** (NPR-1). The ENP sets it when they
                // send the quote. Sending a client-chosen value here is what made mobile ask
                // the question at all, and the answer was overwritten at quote time anyway.
              },
        ],
        // **Sent on every notarisation create, not only when it was raised** (NPR-1). This used to be a
        // succeeded `uploadLimitPaymentIntentId`, back when the cap was bought from the
        // wallet. The contract now defaults the field to 25 MB, and the 50 MB choice is
        // what adds a Qredit to the ENP's quote — so the chosen cap is stated explicitly
        // rather than left to a default that would quote the cheaper session for the
        // larger upload.
        //
        // **Normalised on the way out, where the contract's constraint is.**
        // `DocumentUploadLimitMbSchema` is a union of the two literals, so any other
        // integer is a 400 on create — and the draft's field is a plain `int` that a future
        // caller could set to anything. Normalising here makes the wire value correct by
        // construction rather than by every writer remembering to be.
        //
        // **Absent, not null, for a consultation** (CON-4), matching web. A consultation is
        // created with `skipTotalSizeLimit`, so a cap on it limits nothing, while
        // `estimateConsultationSessionTokenCharge` still adds a Qredit for 50 MB.
        if (!isConsultation)
          'uploadLimitMb': normalizeUploadLimitMb(draft.uploadLimitMb),
        // **A consultation carries the client's requested time; a notarisation does not**
        // (`WN-288`). `CreateDocumentReviewRequestSchema` refuses a consultation with
        // anything but exactly one future slot — "Choose a date and time for your
        // consultation." — while a notarisation's scheduling is still the ENP's, at quote
        // time, which is what the empty list says.
        'proposedSlots': isConsultation && draft.scheduledAt != null
            ? <String>[draft.scheduledAt!.toUtc().toIso8601String()]
            : const <String>[],
        // VD-29: the preferred notarization appointment, as web sends it
        // (`scheduledNotarizationAt`, a UTC ISO instant). The backend stores it as the
        // proposed slot when no slots were sent.
        if (!isConsultation && draft.preferredNotarizationAt != null)
          'scheduledNotarizationAt': draft.preferredNotarizationAt!
              .toUtc()
              .toIso8601String(),
        // **Sent only when an invitation named one.** A booking invite carries an ENP, and
        // the contract's `enpId` is optional precisely for that case — so the one route
        // that legitimately knows a notary keeps working, while the wizard never asks.
        if (draft.notaryId != null &&
            draft.notaryId != RequestDraft.autoAssignedNotary)
          'enpId': draft.notaryId,
      },
      options: Options(
        headers: <String, Object?>{idempotencyHeader: draft.idempotencyKey},
      ),
    );

    final Object? body = response.data;
    final SubmittedRequest? created = body is Map<String, Object?>
        ? SubmittedRequest.fromJson(body)
        : null;
    if (created == null) {
      // A 2xx with no id means a request the user can never open again. Reporting success
      // would leave them believing a notary has it.
      throw FailureMapper.of(FailureKind.server);
    }
    return created;
  }

  /// The signer count the notary completes on the quote: only the client is stored, with
  /// how many people sign (web's `clientCountOnlySigningDetails`). The name is the
  /// profile's, so a profile that cannot be read stops the send rather than dropping
  /// what the client said.
  Future<Map<String, Object?>> _signingDetails(RequestDraft draft) async {
    final Object? profile = (await _dio.get<Object?>(profileEndpoint)).data;
    final String name = _profileName(profile);
    if (name.isEmpty) throw FailureMapper.of(FailureKind.server);
    return _signingDetailsFor(
      name,
      draft.signerCount,
      draft.requesterNotSigner,
    );
  }

  Future<String> _signerProfileName() async {
    final Object? profile = (await _dio.get<Object?>(profileEndpoint)).data;
    final String name = _profileName(profile);
    if (name.isEmpty) throw FailureMapper.of(FailureKind.server);
    return name;
  }

  Map<String, Object?> _signingDetailsFor(
    String name,
    int count,
    bool notSigner,
  ) {
    return <String, Object?>{
      'mode': 'live',
      'partyStructure': count + (notSigner ? 1 : 0) > 1
          ? 'multiple'
          : 'individual',
      'principalCapacity': 'individual',
      'parties': <Map<String, Object?>>[
        <String, Object?>{
          'partyIndex': 0,
          'name': name,
          if (notSigner) 'requesterOnly': true,
          'email': null,
          'signingStatus': notSigner ? null : 'to_sign',
          'appearanceMode': null,
          'principalCapacity': notSigner ? null : 'individual',
          'signedAt': null,
          'signedLocation': null,
        },
      ],
      'clientPartyCount': count,
      if (notSigner || count > 1) 'signersPendingNotary': true,
    };
  }

  static String _profileName(Object? profile) {
    if (profile is! Map) return '';
    // Web's `sanitizeSigningNamePart`: identity checks can leave junk at either end of a
    // name (".Santos"), which would then be refused as a legal name.
    String? part(Object? v) => v is String
        ? v.replaceAll(RegExp(r'^[^A-Za-zÑñ]+|[^A-Za-zÑñ]+$'), '')
        : null;
    final String composed =
        <Object?>[
              part(profile['firstName']),
              part(profile['middleName']),
              part(profile['lastName']),
              profile['suffix'],
            ]
            .whereType<String>()
            .map((String s) => s.trim())
            .where((String s) {
              return s.isNotEmpty;
            })
            .join(' ');
    if (composed.isNotEmpty) return composed;
    final Object? name = profile['name'];
    return name is String ? name.trim() : '';
  }

  /// The appointment this draft already created, if it did.
  ///
  /// Failing to *look* is not failing to submit: if the list cannot be read, this returns
  /// null and the caller creates. A duplicate booking the user can cancel is a better
  /// outcome than a booking that never happened because a reconciliation read timed out.
  Future<SubmittedRequest?> _findExisting(RequestDraft draft) async {
    try {
      final Response<Object?> response = await _dio.get<Object?>(
        reviewRequestsEndpoint,
      );
      final Object? body = response.data;
      final Object? rows = body is Map<String, Object?>
          ? (body['items'] ?? body['data'])
          : body;
      if (rows is! List) return null;
      for (final Map<String, Object?> row
          in rows.whereType<Map<String, Object?>>()) {
        if (!_isSameRequest(row, draft)) {
          continue;
        }
        return SubmittedRequest.fromJson(row, wasAlreadyCreated: true);
      }
      return null;
    } on Object {
      return null;
    }
  }

  /// Whether this row is the request this draft already created (`WN-174`).
  ///
  /// **Matched on the uploaded file, not on a notary and a time.** The old comparison used
  /// `enpId` and `scheduledAt`, and in the open pool a fresh request has neither: no ENP
  /// has claimed it and no time has been agreed. A `fileObjectId` is issued once by the
  /// server for one upload, so it identifies the request exactly — where a title would
  /// match two documents a user happened to name the same.
  static bool _isSameRequest(Map<String, Object?> row, RequestDraft draft) {
    final Object? files = row['files'];
    if (files is! List) return false;
    final Set<String> ids = <String>{
      for (final Map<String, Object?> file
          in files.whereType<Map<String, Object?>>())
        if (file['fileObjectId'] case final String id) id,
    };
    return draft.bookingDocumentIds.any(ids.contains);
  }

  @override
  Future<BookingQuote> quote(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      quoteEndpoint(appointmentId),
    );
    final Object? body = response.data;
    final BookingQuote? quote = body is Map<String, Object?>
        ? BookingQuote.fromJson(body)
        : null;
    // A price the app cannot read is not a price it may guess at.
    if (quote == null) throw FailureMapper.of(FailureKind.server);
    return quote;
  }

  @override
  Future<void> acceptQuote(String appointmentId) async {
    await _dio.post<Object?>(acceptEndpoint(appointmentId));
  }

  @override
  Future<String?> bookingStatus(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      '$appointmentsEndpoint/${Uri.encodeComponent(appointmentId)}',
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }
    return switch (body['status']) {
      final String status when status.isNotEmpty => status,
      _ => null,
    };
  }

  @override
  Future<({String? status, String? quotePaymentChannel})> bookingState(
    String appointmentId,
  ) async {
    final Response<Object?> response = await _dio.get<Object?>(
      '$appointmentsEndpoint/${Uri.encodeComponent(appointmentId)}',
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }
    return (
      status: switch (body['status']) {
        final String status when status.isNotEmpty => status,
        _ => null,
      },
      quotePaymentChannel: switch (body['quotePaymentChannel']) {
        final String channel when channel.isNotEmpty => channel,
        _ => null,
      },
    );
  }

  @override
  Future<CancelPreview> cancelPreview(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      cancelPreviewEndpoint(appointmentId),
    );
    final Object? body = response.data;
    final CancelPreview? preview = body is Map<String, Object?>
        ? CancelPreview.fromJson(body)
        : null;
    // Refuses rather than defaulting to "free". A cancellation whose cost is discovered
    // afterwards is the failure SF-24 exists to prevent, and an unreadable preview is not
    // evidence that there is nothing to disclose.
    if (preview == null) throw FailureMapper.of(FailureKind.server);
    return preview;
  }

  @override
  Future<void> cancel(
    String appointmentId, {
    required String reason,
    String? reasonCode,
  }) async {
    await _dio.post<Object?>(
      cancelEndpoint(appointmentId),
      data: <String, Object?>{
        'reason': reason,
        // NPR-2 — the preset the client chose, kept for analytics alongside the free text.
        // Omitted rather than sent empty: the server defaults an absent code to `other`,
        // and an empty string would fail its `min(1)`.
        if ((reasonCode ?? '').isNotEmpty) 'reasonCode': reasonCode,
      },
    );
  }
}

/// Used where a request must not be sent. Refuses, in every direction.
class UnavailableRequestClient implements RequestClient {
  const UnavailableRequestClient();

  @override
  Future<List<RequestDocumentType>> documentTypes(String enpId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> cancelReviewRequest(
    String requestId, {
    String? poolAction,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<List<String>> instrumentTypes() async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<BookingQuote?> reviewQuote(String requestId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<MarketplaceOfferBoard> reviewOffers(String requestId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> selectOffer(String requestId, String offerId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> acceptReviewQuote(
    String requestId, {
    DateTime? selectedSlot,
    bool wasPaidOnline = false,
    bool payInCash = false,
    bool confirmHybridSetup = false,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> declineReviewQuote(
    String requestId, {
    required String reason,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<QuotePayment> startQuotePayment(
    String requestId, {
    DateTime? selectedSlot,
    bool confirmHybridSetup = false,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<QuotePayment> quotePaymentStatus(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> selectQuotePaymentChannel(
    String appointmentId,
    QuotePaymentChannel channel,
  ) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> simulateQuotePayment(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<SubmittedRequest> submit(RequestDraft draft) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<BookingQuote> quote(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> acceptQuote(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<CancelPreview> cancelPreview(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<String?> bookingStatus(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<({String? status, String? quotePaymentChannel})> bookingState(
    String appointmentId,
  ) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> cancel(
    String appointmentId, {
    required String reason,
    String? reasonCode,
  }) async => throw FailureMapper.of(FailureKind.unknown);
}
