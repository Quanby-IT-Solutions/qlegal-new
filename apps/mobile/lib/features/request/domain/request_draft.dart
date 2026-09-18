import 'dart:convert';
import 'dart:math' as math;

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';

/// The steps of the wizard (REQ-1, FR-REQ-01, SF-12).
///
/// **One task per screen, and the list is the definition.** SF-12 is not a layout
/// preference; it is why the progress indicator can say "Step 2 of 3" truthfully. A screen
/// that asked two questions would make the count a lie.
/// **Three steps, not seven** (`WN-174`, and the act step since).
///
/// `notary`, `signers` and `schedule` are gone because the flow they belonged to is not the
/// one the backend implements. A client does not choose a notary: documents go to the open
/// pool — `CreateDocumentReviewRequestSchema` says so in as many words, *"when omitted, the
/// upload is posted to the open pool for any certified ENP to claim"* — and an ENP claims
/// them and answers with a quote. The web client does exactly this: its principal upload
/// form draws no notary picker for a marketplace client and sends `proposedSlots: []`.
///
/// `signers` had nowhere to go: the create contract carries no signers field at all. Times
/// are the ENP's to propose at quote time, so `schedule` went with it.
/// **The notarial act is no longer asked here.** It is the ENP's to set when they send the
/// quote — `documents[].documentType` on the create contract says so outright ("set by the
/// ENP when sending a quote"), and `documentTypeIds` is marked legacy for the same reason.
/// The web client's upload form asks for no act either. A client picking one was choosing a
/// legal characterisation they are not the one qualified to make, and the answer was then
/// overwritten at quote time regardless.
///
/// `mode` stays: the web form still requires a session mode, because remote, in-person and
/// hybrid are the client's own circumstance rather than a legal judgement.
enum RequestStep {
  document,
  mode,
  review;

  int get position => index + 1;

  static int get total => values.length;

  String labelOf(AppL10n l10n) => switch (this) {
    RequestStep.document => l10n.reqStepDocument,
    RequestStep.mode => l10n.reqStepMode,
    RequestStep.review => l10n.reqStepReview,
  };

  RequestStep? get next => index + 1 < values.length ? values[index + 1] : null;

  RequestStep? get previous => index > 0 ? values[index - 1] : null;
}

/// Someone else who must sign (FR-REQ-03).
class AdditionalSigner {
  const AdditionalSigner({required this.name, required this.email});

  final String name;
  final String email;

  Map<String, String> toJson() => <String, String>{
    'name': name,
    'email': email,
  };

  static AdditionalSigner? fromJson(Map<String, Object?> json) {
    final Object? name = json['name'];
    final Object? email = json['email'];
    if (name is! String || name.trim().isEmpty) return null;
    if (email is! String || email.trim().isEmpty) return null;
    return AdditionalSigner(name: name, email: email);
  }

  @override
  bool operator ==(Object other) =>
      other is AdditionalSigner &&
      other.email.toLowerCase() == email.toLowerCase();

  /// Equality is **by email alone**, deliberately: two entries for one address are two
  /// invitations to the same person, and the name they were typed under does not change
  /// that.
  @override
  int get hashCode => email.toLowerCase().hashCode;
}

/// Everything the user has chosen so far (REQ-1, SF-25).
///
/// **A value, persisted at every change.** SF-25 requires in-progress input to survive
/// backgrounding and unexpected termination, and SF-21 requires back navigation to lose
/// nothing. Both are the same property here: the draft is written whenever it changes, so
/// there is no "unsaved" state to lose — the same rule FND-6's `DraftStore` was built for
/// and ONB-4 proved.
class RequestDraft {
  const RequestDraft({
    this.documentId,
    this.documentTitle,
    this.documentMimeType,
    this.mode,
    this.notaryId,
    this.notaryName,
    this.signers = const <AdditionalSigner>[],
    this.scheduledAt,
    this.isOnDemand = false,
    this.documentType,
    this.note,
    this.documentTypeIds = const <String>[],
    this.bookingDocumentIds = const <String>[],
    this.bookingInviteToken,
    this.idempotencyKey,
    this.wasSubmitted = false,
  });

  /// Recorded when the directory offers no choice — see REQ-1's notary step. Not an ENP id,
  /// and WIR-14 refuses to submit with it: there is no auto-assignment route.
  static const String autoAssignedNotary = 'auto';

  /// `CreateAppointmentSchema`'s own default, sent explicitly (`WN-077`).
  static const int defaultDurationMinutes = 60;

  final String? documentId;
  final String? documentTitle;

  /// The type the server **stored** the document as (`WN-222`).
  ///
  /// **Kept because [documentTitle] cannot carry it.** The title is the picked filename
  /// with its extension removed, deliberately: a `.docx` is converted to PDF on the server,
  /// so the extension the user picked is a claim about a format that may no longer exist
  /// (`WN-178`). The result was a step that showed "Deed of Sale" and nothing else. This is
  /// the format that does exist, reported by the server rather than inferred here.
  ///
  /// Null for a draft written before this field existed, and for a capture whose pages were
  /// stored as more than one type.
  final String? documentMimeType;
  final SessionMode? mode;
  final String? notaryId;

  /// Kept alongside the id so the review screen can name the notary without another fetch
  /// — and so a review shown offline still says who, rather than an identifier.
  final String? notaryName;

  final List<AdditionalSigner> signers;

  /// In UTC. Displayed in Asia/Manila by `PhFormats` (NFR-LOC-02).
  final DateTime? scheduledAt;

  final bool isOnDemand;

  /// The instrument this upload is — "Deed of Sale", "Special Power of Attorney".
  ///
  /// **Required by `CreateDocumentReviewRequestSchema`**, one per file, and the label that
  /// groups a request's documents into what the ENP quotes for. Chosen from
  /// `GET /legal-templates/forms`, which is the same list the web client builds its options
  /// from, with a free-text answer for anything not on it (`WN-174`).
  final String? documentType;

  /// Anything the reviewing notary should know. Optional, and the contract's `note`.
  final String? note;

  /// The notary's own priced document types the user picked (`documentTypeIds`, 1..10).
  final List<String> documentTypeIds;

  /// `fileObjectId`s from WIR-12's upload (`bookingDocuments`, 1..20).
  final List<String> bookingDocumentIds;

  /// Present when the wizard was entered from an ENP's share link (WIR-5).
  final String? bookingInviteToken;

  /// Generated once per draft, before the first submission, and persisted with it.
  ///
  /// Its purpose is to survive the app being killed mid-submission: a key regenerated on
  /// relaunch would identify the retry as a new request, which is the one case it exists
  /// to cover.
  final String? idempotencyKey;

  /// Whether a submission has already been attempted with [idempotencyKey].
  ///
  /// Set **before** the request is sent, not after: an attempt whose outcome is unknown is
  /// precisely the one that must not be repeated blindly.
  final bool wasSubmitted;

  /// Whether [step] has everything it needs.
  ///
  /// The document step needs a **type** as well as a file: `documents[].documentType` is
  /// required by the create contract, and it is what groups a request's files into the
  /// instrument the ENP quotes for.
  bool isComplete(RequestStep step) => switch (step) {
    RequestStep.document =>
      documentId != null && (documentType ?? '').isNotEmpty,
    RequestStep.mode => mode != null,
    RequestStep.review => false,
  };

  /// The first step still missing something — where a resumed wizard opens.
  RequestStep get firstIncomplete {
    for (final RequestStep step in RequestStep.values) {
      if (step == RequestStep.review) break;
      if (!isComplete(step)) return step;
    }
    return RequestStep.review;
  }

  bool get isReadyForReview => RequestStep.values
      .where((RequestStep step) => step != RequestStep.review)
      .every(isComplete);

  RequestDraft copyWith({
    String? documentId,
    String? documentTitle,
    String? documentMimeType,
    SessionMode? mode,
    String? notaryId,
    String? notaryName,
    List<AdditionalSigner>? signers,
    DateTime? scheduledAt,
    bool? isOnDemand,
    List<String>? documentTypeIds,
    List<String>? bookingDocumentIds,
    String? documentType,
    String? note,
    String? bookingInviteToken,
    String? idempotencyKey,
    bool? wasSubmitted,
  }) => RequestDraft(
    documentId: documentId ?? this.documentId,
    documentTitle: documentTitle ?? this.documentTitle,
    documentMimeType: documentMimeType ?? this.documentMimeType,
    mode: mode ?? this.mode,
    notaryId: notaryId ?? this.notaryId,
    notaryName: notaryName ?? this.notaryName,
    signers: signers ?? this.signers,
    scheduledAt: scheduledAt ?? this.scheduledAt,
    isOnDemand: isOnDemand ?? this.isOnDemand,
    documentTypeIds: documentTypeIds ?? this.documentTypeIds,
    bookingDocumentIds: bookingDocumentIds ?? this.bookingDocumentIds,
    documentType: documentType ?? this.documentType,
    note: note ?? this.note,
    bookingInviteToken: bookingInviteToken ?? this.bookingInviteToken,
    idempotencyKey: idempotencyKey ?? this.idempotencyKey,
    wasSubmitted: wasSubmitted ?? this.wasSubmitted,
  );

  /// Choosing a scheduled time clears on-demand, and vice versa.
  ///
  /// Its own method because `copyWith` cannot express "set this **and** unset that", and
  /// a draft that is both scheduled and on-demand would reach review with two answers to
  /// one question.
  RequestDraft scheduledFor(DateTime when) => RequestDraft(
    documentId: documentId,
    documentTitle: documentTitle,
    documentMimeType: documentMimeType,
    mode: mode,
    notaryId: notaryId,
    notaryName: notaryName,
    signers: signers,
    scheduledAt: when,
    isOnDemand: false,
    documentTypeIds: documentTypeIds,
    bookingDocumentIds: bookingDocumentIds,
    bookingInviteToken: bookingInviteToken,
    idempotencyKey: idempotencyKey,
    wasSubmitted: wasSubmitted,
  );

  RequestDraft asOnDemand() => RequestDraft(
    documentId: documentId,
    documentTitle: documentTitle,
    documentMimeType: documentMimeType,
    mode: mode,
    notaryId: notaryId,
    notaryName: notaryName,
    signers: signers,
    scheduledAt: null,
    isOnDemand: true,
    documentTypeIds: documentTypeIds,
    bookingDocumentIds: bookingDocumentIds,
    bookingInviteToken: bookingInviteToken,
    idempotencyKey: idempotencyKey,
    wasSubmitted: wasSubmitted,
  );

  /// Adds a signer, refusing a duplicate address.
  RequestDraft withSigner(AdditionalSigner signer) => signers.contains(signer)
      ? this
      : copyWith(signers: <AdditionalSigner>[...signers, signer]);

  RequestDraft withoutSigner(String email) => copyWith(
    signers: signers
        .where(
          (AdditionalSigner s) => s.email.toLowerCase() != email.toLowerCase(),
        )
        .toList(),
  );

  Map<String, String> toDraftValues() => <String, String>{
    'draft': jsonEncode(<String, Object?>{
      'documentId': documentId,
      'documentTitle': documentTitle,
      'documentMimeType': documentMimeType,
      'mode': mode?.wireName,
      'notaryId': notaryId,
      'notaryName': notaryName,
      'signers': signers.map((AdditionalSigner s) => s.toJson()).toList(),
      'scheduledAt': scheduledAt?.toUtc().toIso8601String(),
      'isOnDemand': isOnDemand,
      'documentTypeIds': documentTypeIds,
      'bookingDocumentIds': bookingDocumentIds,
      'documentType': documentType,
      'note': note,
      'bookingInviteToken': bookingInviteToken,
      'idempotencyKey': idempotencyKey,
      'wasSubmitted': wasSubmitted,
    }),
  };

  /// Rebuilds a persisted draft.
  ///
  /// **Every field is optional on the way back in.** A draft written by a build that knew
  /// a field this one does not must still restore the fields it *does* know — losing six
  /// answers because the seventh is unreadable is the outcome SF-25 exists to prevent.
  static RequestDraft fromDraftValues(Map<String, String> values) {
    final String? raw = values['draft'];
    if (raw == null || raw.isEmpty) return const RequestDraft();
    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! Map<String, Object?>) return const RequestDraft();
      return RequestDraft(
        documentId: decoded['documentId'] as String?,
        documentTitle: decoded['documentTitle'] as String?,
        documentMimeType: decoded['documentMimeType'] as String?,
            mode: SessionMode.fromWire(decoded['mode'] as String?),
        notaryId: decoded['notaryId'] as String?,
        notaryName: decoded['notaryName'] as String?,
        signers: <AdditionalSigner>[
          for (final Object? row
              in (decoded['signers'] as List<Object?>?) ?? const <Object?>[])
            if (row is Map<String, Object?>)
              if (AdditionalSigner.fromJson(row) case final AdditionalSigner s)
                s,
        ],
        scheduledAt: DateTime.tryParse(decoded['scheduledAt'] as String? ?? ''),
        isOnDemand: decoded['isOnDemand'] == true,
        documentTypeIds: _strings(decoded['documentTypeIds']),
        bookingDocumentIds: _strings(decoded['bookingDocumentIds']),
        documentType: decoded['documentType'] as String?,
        note: decoded['note'] as String?,
        bookingInviteToken: decoded['bookingInviteToken'] as String?,
        idempotencyKey: decoded['idempotencyKey'] as String?,
        wasSubmitted: decoded['wasSubmitted'] == true,
      );
    } on FormatException {
      return const RequestDraft();
    }
  }

  /// A persisted list of ids, ignoring anything that is not one.
  static List<String> _strings(Object? raw) => raw is List
      ? raw.whereType<String>().where((String v) => v.isNotEmpty).toList()
      : const <String>[];

  /// A fresh idempotency key.
  ///
  /// `Random.secure()`, not the default generator: the key is what distinguishes one user's
  /// resubmitted booking from another's, and a predictable sequence lets two devices that
  /// launched together generate the same one.
  static String newIdempotencyKey({math.Random? random}) {
    final math.Random rng = random ?? math.Random.secure();
    final StringBuffer out = StringBuffer();
    for (int i = 0; i < 16; i++) {
      out.write(rng.nextInt(256).toRadixString(16).padLeft(2, '0'));
    }
    return out.toString();
  }
}
