import 'package:flutter/widgets.dart' show IconData;
import 'package:flutter/material.dart' show Icons;
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/q_status_badge.dart';

/// The server's virus-scan verdict — `file_objects.virus_scan_status`.
///
/// Five values, transcribed from `packages/db/src/schema.ts`. All five are mapped; the
/// ticket's technical note requires **every** backend state to be handled explicitly.
enum ScanStatus {
  pending('pending'),
  clean('clean'),
  infected('infected'),
  error('error'),
  skipped('skipped');

  const ScanStatus(this.wireName);

  final String wireName;

  static ScanStatus? fromWire(String? value) {
    for (final ScanStatus status in values) {
      if (status.wireName == value) return status;
    }
    return null;
  }

  /// Whether the file has cleared and may be acted on (FR-DOC-05).
  ///
  /// **`skipped` counts as cleared.** The server skips scanning where it has decided it
  /// need not run; treating that as "still being checked" would strand those documents in
  /// a state nothing ever moves them out of.
  bool get hasCleared => this == ScanStatus.clean || this == ScanStatus.skipped;
}

/// The document's own lifecycle — `QuicksignStatusEnum`.
enum DocumentLifecycle {
  draft('draft'),
  pendingSignatures('pending_signatures'),
  partiallySigned('partially_signed'),
  completed('completed'),
  expired('expired'),
  cancelled('cancelled');

  const DocumentLifecycle(this.wireName);

  final String wireName;

  static DocumentLifecycle? fromWire(String? value) {
    for (final DocumentLifecycle status in values) {
      if (status.wireName == value) return status;
    }
    return null;
  }
}

/// Where the notarisation has got to — `AppointmentStatusEnum`.
enum NotarisationStage {
  pending('pending'),
  quoteSent('quote_sent'),
  confirmed('confirmed'),
  inSession('in_session'),
  ended('ended'),
  declined('declined'),
  cancelled('cancelled');

  const NotarisationStage(this.wireName);

  final String wireName;

  static NotarisationStage? fromWire(String? value) {
    for (final NotarisationStage stage in values) {
      if (stage.wireName == value) return stage;
    }
    return null;
  }
}

/// Where a row stands when the viewer is its **notary**, not its client, in the words
/// web's ENP cards use (`reviewStatusLabel`).
///
/// [PlainStatus] is written from the client's side: "Quote ready" tells the reader to
/// accept a price. A notary who sent that quote is told "Quote sent" instead, and the row
/// opens the ENP screens rather than the client's.
enum NotaryRowStatus {
  awaitingNotary,
  pending,
  awaitingReview,
  quoteSent,
  approved,
  scheduled,
  inSession,
  completed,
  sessionEndedUnnotarized,
  declined,
  cancelled,

  /// A status this build does not know: the row keeps [PlainStatus]'s words.
  unknown;

  /// Null where [PlainStatus] already says it correctly.
  String? labelOf(AppL10n l10n, {bool isConsultation = false}) =>
      switch (this) {
        NotaryRowStatus.awaitingNotary =>
          isConsultation
              ? l10n.docStatusWaitingForLawyer
              : l10n.docStatusWaitingForNotary,
        NotaryRowStatus.pending => l10n.enpApptsPending,
        NotaryRowStatus.awaitingReview => l10n.enpDetailAwaitingReview,
        NotaryRowStatus.quoteSent => l10n.enpDetailQuoteSent,
        NotaryRowStatus.approved => l10n.enpDetailApproved,
        NotaryRowStatus.scheduled => l10n.enpDetailScheduled,
        NotaryRowStatus.completed => l10n.enpDetailCompleted,
        NotaryRowStatus.sessionEndedUnnotarized =>
          l10n.docStatusSessionEndedUnnotarized,
        NotaryRowStatus.declined => l10n.enpDashDeclined,
        NotaryRowStatus.cancelled => l10n.docStatusCancelled,
        NotaryRowStatus.inSession || NotaryRowStatus.unknown => null,
      };
}

/// What the **user** is told (FR-DOC-05, FR-DOC-06).
///
/// A small, closed set of things a person can act on — deliberately far smaller than the
/// three server vocabularies it is derived from. The server distinguishes `pending` from
/// `quote_sent` because its own workflow needs to; a user waiting for a notary does not
/// need two words for waiting.
/// The chip icon for an in-person booking (MQA-13, iOS `1106-59`): an appointment. The
/// in-progress tone's rotating arrows read as loading, which MQA-7 moved away from.
const IconData inPersonBadgeIcon = Icons.event_outlined;

enum PlainStatus {
  /// The file has not cleared scanning yet (FR-DOC-05).
  ///
  /// **Never an error, and never actionable.** The criterion is explicit on both counts,
  /// and they are the same requirement seen from two sides: a row that offers a tap while
  /// the file might still be withdrawn is a row that will take something away.
  beingChecked,

  /// Scanning refused the file.
  ///
  /// Its own status rather than a failure state, because the copy has to be
  /// non-alarming — a user whose scanner produced a malformed PDF has not done anything
  /// wrong, and `infected` is a word that will frighten someone who has no idea what it
  /// means.
  needsAnotherCopy,

  /// Cleared, and waiting on us.
  waitingForNotary,

  /// Notaries have bid on an open-pool request and the user has to choose one.
  ///
  /// **Distinct from [quoteReady], because the user's next act is different.** A quote is
  /// accepted or declined; offers are *compared*, and the screen behind this row is a list
  /// rather than a price. The request itself stays `open` the whole time, which is why the
  /// count has to come from the offers and cannot be read off the status.
  offersReady,

  /// A notary has answered with a price, and the user has to decide (`WN-179`).
  ///
  /// **Its own status, because "waiting for a notary" is the opposite of true.** A quote
  /// puts the ball back in the user's court, and a row that says "waiting" about a document
  /// waiting for *them* is a row they will never tap.
  quoteReady,

  /// A consultation is booked: pending or confirmed, with a lawyer (CON-15).
  ///
  /// **Its own status rather than [waitingForNotary]**, because that says a notary is
  /// coming, and a consultation's counterparty is a lawyer who by the directory's own rule
  /// cannot notarise. A booked consultation is also not "waiting": it has a time.
  consultationBooked,

  /// The notarial session is running right now, and the user is not in it (`WN-190`).
  ///
  /// **Its own status, for the reason [quoteReady] is.** `in_session` used to render as
  /// "waiting for notary" — but the notary is in the room, waiting for the user, and this
  /// is the one status where being wrong costs a booked appointment rather than a tap.
  sessionLive,

  /// The server still says the session is running, but its booked time ended more than
  /// [DocumentSummary.joinGraceMinutes] ago (UI pass 2026-10-14).
  ///
  /// **Never sent by the server; derived on the phone from the clock.** Staging runs no
  /// cron to end abandoned sessions, so old rows stayed `in_session` and offered "Join now"
  /// into an empty room days later. Not finished: the request is still open on the server.
  sessionEnded,

  /// The session ended and the notarial book was not signed, so nothing was notarized
  /// (MQA-6).
  ///
  /// **Not [sessionEnded]**: that one is a session the server still calls live. This one
  /// the server has closed, by the time limit or with a signer gone before the book.
  /// Never [notarized], which asserts a notarial act happened.
  sessionEndedUnnotarized,

  /// Ready for the user to do something.
  readyToSign,

  /// Someone else asked them to sign (FR-DOC-06, INV-1).
  invitedToSign,

  /// Finished.
  notarized,

  /// An ended consultation (CON-15).
  ///
  /// **Never [notarized].** That word asserts a notarial act happened, which is exactly
  /// what a consultation is not, and a user could rely on it.
  consultationComplete,

  /// The document's window closed.
  expired,

  /// Withdrawn.
  cancelled,

  /// Nothing here recognises the state the server sent.
  ///
  /// **Falls back to "being checked" with support**, exactly as the technical note
  /// requires. A state this build has never seen is far likelier to be a new one the
  /// backend added than a problem the user caused, and "being checked" is the only answer
  /// that is true either way.
  unknown;

  /// The badge's words.
  ///
  /// **[offerCount] is the one status-dependent number on a row**, and it is passed rather
  /// than stored because the filter chips render the same statuses without one: a chip that
  /// read "3 notaries have quoted" would be naming one document's offers over a pile of
  /// them. Defaulting to zero gives every existing call site the plain label, which is what
  /// they all want. The same shape as `SessionCheck.labelOf(l10n, isActive:)`.
  ///
  /// **[isConsultation] changes the words, never the state** (CON-15): a consultation in
  /// the pool, with offers, or quoted is in the same state as a notarisation there, but
  /// its counterparty is a lawyer, so no label names a notary.
  String labelOf(
    AppL10n l10n, {
    int offerCount = 0,
    bool isConsultation = false,
  }) => switch (this) {
    PlainStatus.beingChecked ||
    PlainStatus.unknown => l10n.docStatusBeingChecked,
    PlainStatus.needsAnotherCopy => l10n.docStatusNeedsAnotherCopy,
    PlainStatus.waitingForNotary =>
      isConsultation
          ? l10n.docStatusWaitingForLawyer
          : l10n.docStatusWaitingForNotary,
    PlainStatus.offersReady => switch ((offerCount > 0, isConsultation)) {
      (true, true) => l10n.docStatusOffersReadyCountConsultation(offerCount),
      (true, false) => l10n.docStatusOffersReadyCount(offerCount),
      (false, true) => l10n.docStatusOffersReadyConsultation,
      (false, false) => l10n.docStatusOffersReady,
    },
    PlainStatus.consultationBooked => l10n.docStatusConsultationBooked,
    PlainStatus.consultationComplete => l10n.docStatusConsultationComplete,
    PlainStatus.quoteReady => l10n.docStatusQuoteReady,
    PlainStatus.sessionLive => l10n.docStatusSessionLive,
    PlainStatus.sessionEnded => l10n.docStatusSessionEnded,
    PlainStatus.sessionEndedUnnotarized =>
      l10n.docStatusSessionEndedUnnotarized,
    PlainStatus.readyToSign => l10n.docStatusReadyToSign,
    PlainStatus.invitedToSign => l10n.docStatusInvitedToSign,
    PlainStatus.notarized => l10n.docStatusNotarized,
    PlainStatus.expired => l10n.docStatusExpired,
    PlainStatus.cancelled => l10n.docStatusCancelled,
  };

  /// The same pile, in the two or three words a filter chip has room for (`WN-284`).
  ///
  /// **The chips carry a different load from the badges.** On a row, the status is the
  /// thing being said and it gets a sentence — "Your quote is ready", "No longer
  /// available". In the filter row it is a label on a pile beside twelve others, and with
  /// every chip carrying its full sentence the row wrapped to four lines on a 390pt
  /// phone: a third of the screen spent naming piles before a single document.
  ///
  /// Short on the eye, full in the ear — the chip's semantics keep [labelOf], so a
  /// listener still hears the whole status.
  String chipLabelOf(AppL10n l10n) => switch (this) {
    PlainStatus.beingChecked || PlainStatus.unknown => l10n.docChipChecking,
    PlainStatus.needsAnotherCopy => l10n.docChipNeedsCopy,
    // One pile for a notarisation and a consultation alike, so the chip names neither.
    PlainStatus.waitingForNotary => l10n.docChipWaiting,
    PlainStatus.offersReady => l10n.docChipOffers,
    PlainStatus.quoteReady => l10n.docChipQuote,
    PlainStatus.consultationBooked => l10n.docChipBooked,
    PlainStatus.sessionLive => l10n.docChipJoinNow,
    PlainStatus.sessionEnded => l10n.docChipSessionEnded,
    PlainStatus.sessionEndedUnnotarized => l10n.docChipSessionEndedUnnotarized,
    PlainStatus.readyToSign => l10n.docChipToSign,
    PlainStatus.invitedToSign => l10n.docChipInvited,
    PlainStatus.notarized => l10n.docChipNotarized,
    PlainStatus.consultationComplete => l10n.docChipCompleted,
    PlainStatus.expired => l10n.docChipExpired,
    PlainStatus.cancelled => l10n.docChipCancelled,
  };

  /// The reassuring second line, where one helps.
  String? detailOf(AppL10n l10n, {bool isConsultation = false}) =>
      switch (this) {
        PlainStatus.beingChecked ||
        PlainStatus.unknown => l10n.docStatusBeingCheckedDetail,
        PlainStatus.needsAnotherCopy => l10n.docStatusNeedsAnotherCopyDetail,
        PlainStatus.waitingForNotary =>
          isConsultation
              ? l10n.docStatusWaitingForLawyerDetail
              : l10n.docStatusWaitingForNotaryDetail,
        PlainStatus.offersReady => l10n.docStatusOffersReadyDetail,
        PlainStatus.quoteReady =>
          isConsultation
              ? l10n.docStatusQuoteReadyDetailConsultation
              : l10n.docStatusQuoteReadyDetail,
        PlainStatus.sessionLive =>
          isConsultation
              ? l10n.docStatusSessionLiveDetailConsultation
              : l10n.docStatusSessionLiveDetail,
        _ => null,
      };

  /// The tone of the badge — paired with words and an icon, never carrying meaning alone
  /// (SF-07).
  QStatusTone get tone => switch (this) {
    PlainStatus.beingChecked || PlainStatus.unknown => QStatusTone.inProgress,
    PlainStatus.needsAnotherCopy => QStatusTone.warning,
    PlainStatus.waitingForNotary ||
    PlainStatus.consultationBooked ||
    PlainStatus.readyToSign ||
    PlainStatus.invitedToSign => QStatusTone.inProgress,
    PlainStatus.notarized ||
    PlainStatus.consultationComplete => QStatusTone.success,
    // `warning` rather than `inProgress`: the badge's job here is to say the document is
    // stopped and needs the user, which is the same job it does for a refused file. Nothing
    // has gone wrong — the words and the icon carry that, never the colour alone (SF-07).
    PlainStatus.quoteReady => QStatusTone.warning,
    // Same job, same tone: offers are in and nothing moves until the user picks one.
    PlainStatus.offersReady => QStatusTone.warning,
    // Also `warning`, and for the same reason: the document is stopped and needs the user.
    // The words carry the urgency, never the colour alone (SF-07).
    PlainStatus.sessionLive => QStatusTone.warning,
    PlainStatus.expired ||
    PlainStatus.cancelled ||
    PlainStatus.sessionEnded ||
    PlainStatus.sessionEndedUnnotarized => QStatusTone.neutral,
  };

  /// An icon that overrides the tone's where the tone's would misread (PAL-132).
  ///
  /// `cancelled` and `expired` share the neutral tone, whose icon is a clock: on
  /// "Cancelled" that reads as still pending. Null keeps the tone's own icon.
  IconData? get badgeIcon => switch (this) {
    PlainStatus.cancelled => Icons.cancel_outlined,
    _ => null,
  };

  /// Whether the request is closed for good: nothing further can be done with it
  /// (PAL-132). Panel copy that reassures the user they can proceed must not show here.
  bool get isClosed =>
      this == PlainStatus.cancelled || this == PlainStatus.expired;

  /// Whether the row can be opened (FR-DOC-05).
  bool get isActionable => switch (this) {
    PlainStatus.beingChecked || PlainStatus.unknown => false,
    _ => true,
  };

  /// Whether the row offers one-tap support.
  ///
  /// Offered for a refused file — the criterion says so — and for an unrecognised state,
  /// because a user looking at a status the app itself does not understand is exactly the
  /// person who needs a human.
  bool get offersSupport =>
      this == PlainStatus.needsAnotherCopy || this == PlainStatus.unknown;

  /// The status a filter stands for, with [unknown] folded into [beingChecked].
  ///
  /// **Because they already share one label.** `labelOf` renders both as "Being checked",
  /// so a filter row built straight off the enum would draw two chips with identical
  /// words and split one pile of documents between them — a bug the user can see and
  /// cannot explain.
  PlainStatus get filterGroup =>
      this == PlainStatus.unknown ? PlainStatus.beingChecked : this;

  /// Whether this counts as finished, for the list's two sections.
  bool get isFinished =>
      this == PlainStatus.notarized ||
      this == PlainStatus.consultationComplete ||
      this == PlainStatus.sessionEndedUnnotarized ||
      this == PlainStatus.expired ||
      this == PlainStatus.cancelled;
}

/// Maps the server's three vocabularies onto one the user can read (FR-DOC-05, FR-DOC-06).
///
/// **Scanning wins over everything.** A document can be `pending_signatures` while its file
/// is still `pending` scan, and showing "Ready to sign" for a file that might yet be
/// withdrawn would invite a tap that leads nowhere. The order below is the rule.
class DocumentStatusMapper {
  const DocumentStatusMapper._();

  static PlainStatus map({
    required String? scanStatus,
    required String? lifecycle,
    String? notarisationStage,
    bool isInvitation = false,
    bool isConsultation = false,
  }) {
    final ScanStatus? scan = ScanStatus.fromWire(scanStatus);

    // An unrecognised scan value is not "cleared". Assuming the best about a value we do
    // not understand is how an unscanned file reaches a notary.
    if (scan == null) return PlainStatus.unknown;
    if (scan == ScanStatus.pending) return PlainStatus.beingChecked;
    if (scan == ScanStatus.infected) return PlainStatus.needsAnotherCopy;
    if (scan == ScanStatus.error) {
      // A scanner that failed has told us nothing about the file, so the honest status is
      // the same as not having scanned it yet — with support attached, because unlike
      // `pending` this one will not clear on its own.
      return PlainStatus.unknown;
    }

    // Cleared. Now the document's own state.
    if (isInvitation) return PlainStatus.invitedToSign;

    final DocumentLifecycle? state = DocumentLifecycle.fromWire(lifecycle);
    return switch (state) {
      DocumentLifecycle.completed => PlainStatus.notarized,
      DocumentLifecycle.expired => PlainStatus.expired,
      DocumentLifecycle.cancelled => PlainStatus.cancelled,
      DocumentLifecycle.pendingSignatures ||
      DocumentLifecycle.partiallySigned => PlainStatus.readyToSign,
      DocumentLifecycle.draft => _fromStage(
        notarisationStage,
        isConsultation: isConsultation,
      ),
      null => PlainStatus.unknown,
    };
  }

  /// A draft document's status comes from where its notarisation has got to.
  ///
  /// **A consultation books and completes in its own words** (CON-15): pending and
  /// confirmed are [PlainStatus.consultationBooked], ended is
  /// [PlainStatus.consultationComplete]. The other stages mean the same for both purposes.
  static PlainStatus _fromStage(String? stage, {bool isConsultation = false}) {
    final NotarisationStage? parsed = NotarisationStage.fromWire(stage);
    if (isConsultation) {
      switch (parsed) {
        case NotarisationStage.pending || NotarisationStage.confirmed:
          return PlainStatus.consultationBooked;
        case NotarisationStage.ended:
          return PlainStatus.consultationComplete;
        default:
          break;
      }
    }
    return switch (parsed) {
      // The server needs three words for "we are working on it"; the user needs one.
      NotarisationStage.pending ||
      NotarisationStage.confirmed => PlainStatus.waitingForNotary,
      // **Not "waiting"** (`WN-190`). `/document-review-requests` already maps this state
      // to `quoteReady`; an appointment in the identical state said the opposite, so the
      // same document read differently depending on which list it came from.
      NotarisationStage.quoteSent => PlainStatus.quoteReady,
      // The notary is in the room now. This is the only status whose whole point is that
      // it expires.
      NotarisationStage.inSession => PlainStatus.sessionLive,
      NotarisationStage.ended => PlainStatus.notarized,
      NotarisationStage.declined ||
      NotarisationStage.cancelled => PlainStatus.cancelled,
      // A cleared draft with no notarisation yet is simply waiting — the user uploaded it
      // and has not asked for anything, which is not an error and not unknown.
      null =>
        stage == null ? PlainStatus.waitingForNotary : PlainStatus.unknown,
    };
  }
}
