import 'package:flutter/widgets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/shared/widgets/q_status_badge.dart';

/// A document as Home shows it (NAV-1, FR-NAV-01).
///
/// **Deliberately not DOC-2's model.** DOC-2 owns the document list, its full status
/// vocabulary and its pagination; NAV-1 owns a *summary* of the most recent few, and the
/// ticket puts the list itself out of scope. A shared model would mean NAV-1 defining the
/// shape of DOC-2's data before DOC-2 exists — the module-ownership rule the tickets set
/// out. When DOC-2 lands it maps its own rows into this.
class HomeDocument {
  const HomeDocument({
    required this.id,
    required this.title,
    required this.status,
    this.completedOn,
    this.plainStatus,
    this.isConsultation = false,
    this.scheduledAt,
    this.isInPerson = false,
    this.proofAwaitingNotary = false,
  });

  /// See [DocumentSummary.proofAwaitingNotary] (MQA-13 AB).
  final bool proofAwaitingNotary;

  final String id;

  /// The document's name, as the user named it. Never truncated in the model — the row
  /// decides how much fits.
  final String title;

  final HomeDocumentStatus status;

  /// When it finished. Annex A-2 shows "Aug 20, 2026" beneath "Completed".
  final DateTime? completedOn;

  /// DOC-2's own status, carried through for the detail line alone.
  ///
  /// **This does not repeal the doctrine above.** [HomeDocumentStatus] still has two values
  /// and Home still draws two badges; what moved is the *sentence*, which was a constant.
  /// Null for a row built before DOC-2 had an opinion, which falls back to that constant.
  final PlainStatus? plainStatus;

  /// Words the shared states for a consultation, as the Documents list does (CON-15).
  final bool isConsultation;

  /// When the session is, for a row that has one booked (`WN-285`).
  ///
  /// **The one fact a booking has and a document does not.** Home ordered its three rows
  /// by what changed most recently, so a consultation booked for Thursday ranked below a
  /// document somebody touched this morning — and the row said "Consultation booked"
  /// without ever saying when.
  final DateTime? scheduledAt;

  /// An in-person appointment, booked or live (IEN-5, PAL-137). Said as "In person" with
  /// the time, never as "Join now": there is no room to join.
  final bool isInPerson;

  bool get _saysInPerson =>
      isInPerson &&
      (plainStatus == PlainStatus.waitingForNotary ||
          plainStatus == PlainStatus.sessionLive);

  /// The badge, in DOC-2's words whenever Home knows them.
  ///
  /// **Reported from a device: Home said "In Progress" while Documents said "Join now"**
  /// about the same document, in the same second. The two-value vocabulary below cannot
  /// say that a notary is sitting in a session waiting — it flattens every unfinished
  /// state into one word, and the one state that asks the user to move *right now* reads
  /// identically to the one that asks them to wait.
  ///
  /// This is the same correction [detailOf] already made to the sentence, applied to the
  /// label: two screens reading one document must not disagree, and the one with the full
  /// vocabulary is right. [HomeDocumentStatus] stays as the fallback for a row built
  /// before DOC-2 had an opinion, and as what the badge's two tones are drawn from when
  /// there is nothing better.
  ///
  /// **This does deviate from Annex A-2 screen 1**, which draws "In Progress" and
  /// "Completed". The annex draws a summary card; it does not have an opinion about a
  /// session that is live while the user is looking at the home screen. Where the two
  /// conflict, the user being told to join a session they are late for wins.
  ///
  /// The offer count is deliberately not passed: `labelOf` documents that a summary should
  /// show the plain label rather than "3 notaries have quoted", which is a sentence about
  /// one document's offers.
  String labelOf(AppL10n l10n) => _saysInPerson
      ? l10n.docStatusInPerson
      : plainStatus?.labelOf(l10n, isConsultation: isConsultation) ??
            status.labelOf(l10n);

  /// The badge's tone, from the same source as its words (SF-07).
  ///
  /// Taken together with [labelOf] rather than separately: a row that says "Join now" in
  /// the in-progress tone is a label and a colour disagreeing about urgency, which is the
  /// defect this fixes wearing different clothes.
  QStatusTone get tone => plainStatus?.tone ?? status.tone;

  /// The badge's icon, with the same in-person rule as [labelOf] (MQA-13).
  IconData? get badgeIcon =>
      _saysInPerson ? inPersonBadgeIcon : plainStatus?.badgeIcon;

  /// The plain-language line beneath the status.
  ///
  /// Says what is happening, not what state a machine is in: Annex A-2 shows "Waiting for
  /// notary", not "PENDING_NOTARY_ASSIGNMENT".
  ///
  /// **It used to say "Waiting for notary" for everything in progress**, which is how Home
  /// and Documents ended up describing one request two contradictory ways in the same
  /// second: the list said a quote was ready while Home said to wait for a notary. Two
  /// screens reading one document must not disagree, and the one with the full vocabulary
  /// is right.
  String? detailOf(AppL10n l10n) => switch (status) {
    HomeDocumentStatus.inProgress
        when _saysInPerson && plainStatus == PlainStatus.sessionLive =>
      l10n.docStatusInPersonLiveDetail,
    HomeDocumentStatus.inProgress when _saysInPerson && scheduledAt != null =>
      l10n.docStatusInPersonBookedDetail(PhFormats.dateTime(scheduledAt!)),
    HomeDocumentStatus.inProgress when _saysInPerson =>
      l10n.docStatusInPersonBookedDetailNoTime,
    // **When it is, where there is a when** (`WN-285`). The reassuring sentence —
    // "we'll notify you once a notary is ready" — is the right line for a document
    // waiting on somebody. For a session with a time on it the user needs the time, and
    // the badge above already carries the words.
    HomeDocumentStatus.inProgress when scheduledAt != null =>
      PhFormats.dateTime(scheduledAt!),
    HomeDocumentStatus.inProgress when proofAwaitingNotary =>
      l10n.docStatusProofSentDetail,
    HomeDocumentStatus.inProgress =>
      plainStatus?.detailOf(l10n, isConsultation: isConsultation) ??
          l10n.statusWaitingForNotary,
    HomeDocumentStatus.completed =>
      completedOn == null ? null : PhFormats.date(completedOn!),
  };
}

/// The two states Annex A-2 screen 1 draws.
///
/// **Two, not the whole vocabulary.** DOC-2 owns the complete set; adding states here that
/// no screen shows would be NAV-1 designing DOC-2's data model from a summary card.
enum HomeDocumentStatus {
  inProgress,
  completed;

  String labelOf(AppL10n l10n) => switch (this) {
    HomeDocumentStatus.inProgress => l10n.statusInProgress,
    HomeDocumentStatus.completed => l10n.statusCompleted,
  };

  QStatusTone get tone => switch (this) {
    HomeDocumentStatus.inProgress => QStatusTone.inProgress,
    HomeDocumentStatus.completed => QStatusTone.success,
  };
}

/// Everything Home needs to render (FR-NAV-01, FR-NAV-06).
class HomeSummary {
  const HomeSummary({
    this.firstName,
    this.documents = const <HomeDocument>[],
    this.documentsUnknown = false,
    this.documentsStale = false,
    this.documentsRetrievedAt,
    this.isVerified = false,
  });

  /// Empty for a browse-only user who never gave a name, and for a first render before
  /// the profile has loaded. The greeting handles both without inventing one.
  final String? firstName;

  /// The most recent few. Empty is a first-class state, not an error (FR-NAV-06).
  final List<HomeDocument> documents;

  /// True while the list has never been answered — no cache, no server reply yet.
  ///
  /// **Empty and unknown are not the same sentence, and the difference is the whole bug.**
  /// `DocumentListController` returns an empty-and-stale list on a cold start and says why:
  /// *"No documents yet" shown to someone who has simply never been online is a confident
  /// lie*. Home is where that lie would be told, so it carries the distinction rather than
  /// flattening it into `documents.isEmpty`.
  final bool documentsUnknown;

  /// Whether the rows on show came from the cache rather than a fresh answer.
  ///
  /// **Distinct from [documentsUnknown], which is the *empty* end of the same signal.**
  /// Unknown means the list has never been answered and Home must not claim emptiness;
  /// stale means Home has real rows to draw and must say how old they are. QA-HOME-1 found
  /// the second case silent: the same cached list rendered on Home with no timestamp while
  /// the Documents tab reported "last updated 2 minutes ago".
  final bool documentsStale;

  /// When the server last answered. Null when the cache carries no timestamp, which
  /// [QStaleNotice] renders as "may not be current" rather than inventing a time.
  final DateTime? documentsRetrievedAt;

  /// Whether identity verification is complete.
  ///
  /// Drives FR-NAV-05: a browse-only user who taps the primary action is *explained to and
  /// resumed*, never refused.
  final bool isVerified;
}
