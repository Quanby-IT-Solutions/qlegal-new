import 'dart:convert';
import 'dart:math' as math;

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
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
  /// What is being booked — notarisation or consultation (NPR-2).
  ///
  /// **First, and its own step.** It decides whether the next step may be skipped (a
  /// consultation needs no document) and which modes the one after that may offer, so it
  /// cannot be asked later. It is not folded into the document step either: the two
  /// purpose cards pushed that step's own action under the sticky footer at 390×844,
  /// which `task4_request_integration_geometry_test` exists to catch.
  purpose,
  document,
  mode,
  review;

  int get position => index + 1;

  static int get total => values.length;

  String labelOf(AppL10n l10n) => switch (this) {
    RequestStep.purpose => l10n.reqStepPurpose,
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
    this.purpose,
    this.consultationDurationMinutes,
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
    this.clientRecordingRequested,
    this.uploadLimitMb = uploadLimitBaseMb,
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

  /// Notarisation or consultation (NPR-2), or null until the client has been asked.
  ///
  /// **Nullable for the same reason [clientRecordingRequested] is**: a draft written
  /// before consultations existed has not answered this, and reading its silence as
  /// "notarisation" would skip the question on a resumed draft. [effectivePurpose] is what
  /// everything downstream reads, and it answers the contract's own default.
  final AppointmentPurpose? purpose;

  /// The purpose to act on — the contract's default until the client chooses.
  AppointmentPurpose get effectivePurpose =>
      purpose ?? AppointmentPurpose.notarization;

  /// Consultation only — the length the client bought, in 30-minute steps.
  ///
  /// Null for a notarisation, where the ENP sets the duration at quote time. The fee is
  /// derived from it rather than stored beside it: two numbers that must agree is how a
  /// client comes to accept a price the server never issued.
  final int? consultationDurationMinutes;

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

  /// The instrument the **ENP** decided this upload is (NPR-1).
  ///
  /// **Never asked of the client, and never sent on create.** `documents[].documentType` is
  /// optional on `CreateDocumentReviewRequestSchema` and its comment says who fills it:
  /// *"set by the ENP when sending a quote"*. Mobile used to require it before Continue
  /// would enable and sent it on every document, which asked a marketplace client for a
  /// legal characterisation they are not qualified to make — and which the ENP overwrote at
  /// quote time regardless. Web's principal upload form has never asked.
  ///
  /// Kept on the draft only so a request restored after the ENP has quoted can show the
  /// answer the ENP gave. Nothing in the wizard writes it.
  final String? documentType;

  /// Whether the client wants this REN meeting recorded (NPR-1).
  ///
  /// **Three states, not two.** Null means the client has not been asked yet, which is why
  /// the review step can insist on an answer; `false` is a declined recording and is sent
  /// explicitly. Collapsing the two would make "not asked" indistinguishable from "no",
  /// and `clientRecordingRequested` is the field that decides whether the room is recorded
  /// at all.
  ///
  /// Only meaningful for a video session — see [SessionMode.usesVideoMeeting]. An
  /// in-person request sends `false` whatever is stored here.
  final bool? clientRecordingRequested;

  /// The aggregate upload cap chosen for this request — the contract's `uploadLimitMb`.
  ///
  /// **A choice on the draft, not a payment read back from the server** (NPR-1). This was a
  /// succeeded `document_upload_limit` payment intent, because raising the cap used to be a
  /// wallet purchase. It is now [uploadLimitBaseMb] or [uploadLimitMaxMb], picked while the
  /// files are being attached, and the larger one adds [uploadLimitUpgradeQredits] to the
  /// ENP's quote instead of charging the client.
  ///
  /// Carried on the draft rather than in screen state for the same reason as every other
  /// answer: the add-document route enforces it, the submit sends it, and an app killed
  /// between the two must not silently drop back to the smaller cap after the client has
  /// already attached more than it allows.
  final int uploadLimitMb;

  /// The aggregate cap to enforce on this request's attachments, in bytes (CON-18).
  ///
  /// **Null for a consultation**, because that request has no aggregate cap at all:
  /// `assertClientUploadFiles` is called with `skipTotalSizeLimit` for a consultation, and
  /// web threads the same exemption as `skipTotalUploadLimit`. The one place this is decided,
  /// so the intake that enforces the cap and the screen that states it cannot disagree again
  /// (they did: the screen told a consultation about a 25 MB limit nothing enforced).
  int? get aggregateUploadMaxBytes =>
      effectivePurpose == AppointmentPurpose.consultation
      ? null
      : uploadLimitMaxBytes(uploadLimitMb);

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
  /// **The document step needs a file, and nothing else** (NPR-1). It used to also require
  /// an instrument, which is the ENP's to set at quote time — so Continue stayed disabled
  /// until the client answered a legal question that was not theirs to answer.
  ///
  /// **The mode step needs a mode the client is allowed to pick.** A draft written by a
  /// build that offered Hybrid restores with it, and letting that through would submit a
  /// mode neither surface offers today.
  ///
  /// **A video request needs a recording answer.** `clientRecordingRequested` decides
  /// whether the room is recorded; sending an unasked null as "no" would make a silent
  /// default out of a decision the client is entitled to make.
  /// Whether the consultation carries a time the server will accept (`WN-288`).
  ///
  /// **The create contract stopped accepting a consultation without one.**
  /// `CreateDocumentReviewRequestSchema` now refuses anything but exactly one future
  /// `proposedSlots` entry — *"Choose a date and time for your consultation."* — and this
  /// wizard sent `proposedSlots: []` for every request, so every consultation booked from
  /// the phone came back a 400. The client picks the time; the lawyer may move it at quote
  /// time, which is what `ConsultationScheduleSummary` tells them on the web.
  bool get hasConsultationTime {
    final DateTime? at = scheduledAt;
    return at != null && at.isAfter(DateTime.now());
  }

  bool isComplete(RequestStep step) => switch (step) {
    RequestStep.purpose => purpose != null,
    // **A consultation may have nothing to read yet** (NPR-2). The create contract refuses
    // a notarisation with no documents and allows a consultation with none, so the step
    // that collects one is satisfied either by a document or by the purpose not needing it.
    RequestStep.document =>
      documentId != null || !effectivePurpose.requiresDocument,
    RequestStep.mode =>
      mode != null &&
          effectivePurpose.selectableModes.contains(mode) &&
          (!effectivePurpose.asksRecordingFor(mode) ||
              clientRecordingRequested != null) &&
          (effectivePurpose != AppointmentPurpose.consultation ||
              (ConsultationDuration.isAllowed(
                    consultationDurationMinutes ?? 0,
                  ) &&
                  hasConsultationTime)),
    RequestStep.review => false,
  };

  /// The preference to send, given the chosen mode.
  ///
  /// `resolveClientRecordingRequested` on the shared contract: an in-person session cannot
  /// be recorded, so it sends `false` rather than whatever the client answered before
  /// changing their mind about the mode. A consultation sends `false` for the same kind of
  /// reason (CON-3): it is never recorded, so a `true` restored from an older draft must not
  /// reach the server, which bills the opt-in.
  bool get recordingPreferenceToSend =>
      effectivePurpose.asksRecordingFor(mode) &&
      clientRecordingRequested == true;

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
    AppointmentPurpose? purpose,
    int? consultationDurationMinutes,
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
    bool? clientRecordingRequested,
    int? uploadLimitMb,
    String? note,
    String? bookingInviteToken,
    String? idempotencyKey,
    bool? wasSubmitted,
  }) => RequestDraft(
    purpose: purpose ?? this.purpose,
    consultationDurationMinutes:
        consultationDurationMinutes ?? this.consultationDurationMinutes,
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
    clientRecordingRequested:
        clientRecordingRequested ?? this.clientRecordingRequested,
    uploadLimitMb: uploadLimitMb ?? this.uploadLimitMb,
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
  /// Records what is being booked, and clears what that answer invalidates (NPR-2).
  ///
  /// **Its own method for the same reason [scheduledFor] is one**: `copyWith` reads null
  /// as "unchanged", so it cannot clear a field. Two fields need clearing here —
  /// a consultation is remote-only, so an In person mode chosen under the other purpose
  /// must go, and a notarisation has no client-chosen length, so the duration must. Left
  /// in place, each would be a value the review step refuses for a reason nothing on
  /// screen explains.
  ///
  /// **A consultation also drops a recording opt-in** (CON-3). It is never asked there,
  /// and the server charges a Qredit for it while refusing to record a consultation.
  /// **And a raised upload cap** (CON-4): a consultation has no aggregate cap
  /// (`skipTotalSizeLimit`), yet a carried-over 50 MB adds a Qredit to its quote.
  RequestDraft withPurpose(AppointmentPurpose next) => RequestDraft(
    purpose: next,
    consultationDurationMinutes: next == AppointmentPurpose.consultation
        ? (consultationDurationMinutes ?? ConsultationDuration.defaultMinutes)
        : null,
    documentId: documentId,
    documentTitle: documentTitle,
    documentMimeType: documentMimeType,
    mode: next.selectableModes.contains(mode) ? mode : null,
    notaryId: notaryId,
    notaryName: notaryName,
    signers: signers,
    scheduledAt: scheduledAt,
    isOnDemand: isOnDemand,
    documentType: documentType,
    clientRecordingRequested: next == AppointmentPurpose.consultation
        ? null
        : clientRecordingRequested,
    uploadLimitMb: next == AppointmentPurpose.consultation
        ? uploadLimitBaseMb
        : uploadLimitMb,
    note: note,
    documentTypeIds: documentTypeIds,
    bookingDocumentIds: bookingDocumentIds,
    bookingInviteToken: bookingInviteToken,
    idempotencyKey: idempotencyKey,
    wasSubmitted: wasSubmitted,
  );

  RequestDraft scheduledFor(DateTime when) => RequestDraft(
    purpose: purpose,
    consultationDurationMinutes: consultationDurationMinutes,
    documentId: documentId,
    documentTitle: documentTitle,
    documentMimeType: documentMimeType,
    mode: mode,
    notaryId: notaryId,
    notaryName: notaryName,
    signers: signers,
    scheduledAt: when,
    isOnDemand: false,
    documentType: documentType,
    clientRecordingRequested: clientRecordingRequested,
    uploadLimitMb: uploadLimitMb,
    documentTypeIds: documentTypeIds,
    bookingDocumentIds: bookingDocumentIds,
    bookingInviteToken: bookingInviteToken,
    idempotencyKey: idempotencyKey,
    wasSubmitted: wasSubmitted,
  );

  RequestDraft asOnDemand() => RequestDraft(
    purpose: purpose,
    consultationDurationMinutes: consultationDurationMinutes,
    documentId: documentId,
    documentTitle: documentTitle,
    documentMimeType: documentMimeType,
    mode: mode,
    notaryId: notaryId,
    notaryName: notaryName,
    signers: signers,
    scheduledAt: null,
    isOnDemand: true,
    documentType: documentType,
    clientRecordingRequested: clientRecordingRequested,
    uploadLimitMb: uploadLimitMb,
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
      'purpose': purpose?.wireName,
      'consultationDurationMinutes': consultationDurationMinutes,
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
      'clientRecordingRequested': clientRecordingRequested,
      'uploadLimitMb': uploadLimitMb,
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
        // Null stays null: a draft from before this question existed has not answered
        // it, and the wizard asks rather than assuming.
        purpose: decoded['purpose'] is String
            ? AppointmentPurpose.fromWire(decoded['purpose'] as String)
            : null,
        consultationDurationMinutes:
            decoded['consultationDurationMinutes'] as int?,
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
        // **`as bool?`, never `== true`.** The two differ exactly where it matters: a
        // draft written before this field existed decodes to null, which means "not yet
        // asked", and coercing that to false would silently answer the recording question
        // on the client's behalf.
        clientRecordingRequested: decoded['clientRecordingRequested'] as bool?,
        // Normalised, not trusted: a draft written before the choice existed (or under
        // the old 15 MB free tier) decodes to today's included cap rather than to null.
        uploadLimitMb: normalizeUploadLimitMb(decoded['uploadLimitMb'] as int?),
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
