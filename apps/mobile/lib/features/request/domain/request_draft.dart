import 'dart:convert';
import 'dart:math' as math;

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/legal_field.dart';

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
///
/// **Each purpose has its own list** (CON-22). A consultation asks who and when, which a
/// notarisation does not: Purpose, Lawyer, Time, Documents, Review. It has no mode step,
/// because a consultation is remote only and that step was one forced tap. A notarisation
/// keeps Purpose, Document, Mode, Review. [sequenceFor] is the definition, and the step
/// counter, Back and Continue all read it.
enum RequestStep {
  /// What is being booked — notarisation or consultation (NPR-2).
  ///
  /// **First, and its own step.** It decides whether the next step may be skipped (a
  /// consultation needs no document) and which modes the one after that may offer, so it
  /// cannot be asked later. It is not folded into the document step either: the two
  /// purpose cards pushed that step's own action under the sticky footer at 390×844,
  /// which `task4_request_integration_geometry_test` exists to catch.
  purpose,

  /// Consultation only (CON-22): any available lawyer, or one the client chooses.
  lawyer,

  /// Consultation only (CON-22): how long, and when. For a chosen lawyer, only the starts
  /// where the whole length is free.
  time,
  document,
  mode,
  review;

  static const List<RequestStep> _notarization = <RequestStep>[
    purpose,
    document,
    mode,
    review,
  ];

  static const List<RequestStep> _consultation = <RequestStep>[
    purpose,
    lawyer,
    time,
    document,
    review,
  ];

  /// The steps [purpose] walks through, in order.
  static List<RequestStep> sequenceFor(AppointmentPurpose purpose) =>
      purpose == AppointmentPurpose.consultation
      ? _consultation
      : _notarization;

  /// Where this step sits for [purpose], counting from 1; 0 when [purpose] skips it.
  int positionIn(AppointmentPurpose purpose) =>
      sequenceFor(purpose).indexOf(this) + 1;

  static int totalFor(AppointmentPurpose purpose) =>
      sequenceFor(purpose).length;

  /// A consultation's document step also asks for the fields of law, so it is named for
  /// both: "Details" rather than "Document".
  String labelOf(AppL10n l10n, {AppointmentPurpose? purpose}) => switch (this) {
    RequestStep.purpose => l10n.reqStepPurpose,
    RequestStep.lawyer => l10n.reqStepLawyer,
    RequestStep.time => l10n.reqStepTime,
    RequestStep.document =>
      purpose == AppointmentPurpose.consultation
          ? l10n.reqStepDetails
          : l10n.reqStepDocument,
    RequestStep.mode => l10n.reqStepMode,
    RequestStep.review => l10n.reqStepReview,
  };

  RequestStep? nextIn(AppointmentPurpose purpose) {
    final List<RequestStep> steps = sequenceFor(purpose);
    final int at = steps.indexOf(this);
    return at < 0 || at + 1 >= steps.length ? null : steps[at + 1];
  }

  RequestStep? previousIn(AppointmentPurpose purpose) {
    final List<RequestStep> steps = sequenceFor(purpose);
    final int at = steps.indexOf(this);
    return at <= 0 ? null : steps[at - 1];
  }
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
/// The title a request is filed under, from its documents (MUL-3).
///
/// **Web's `resolveUploadRequestTitle`, word for word**: one document is its own name, and
/// several are the first one's name and how many more ("Deed of Sale + 1 more"). English
/// by design, like [consultationRequestTitle]: the title is what the notary reads in their
/// queue on either client, so it is wire data rather than display copy. One document
/// without a name is [unnamedDocumentRequestTitle], as on web (CON-DEV-20). Empty with no
/// documents, which the caller resolves.
String requestTitleFor(List<RequestDocument> documents) {
  if (documents.isEmpty) return '';
  final String first = documents.first.title.trim();
  if (documents.length == 1) {
    return first.isEmpty ? unnamedDocumentRequestTitle : first;
  }
  return '${first.isEmpty ? 'Document' : first} + ${documents.length - 1} more';
}

/// One document the client attached to a request (MUL-3).
///
/// **A document, not a file.** A photographed document is sent page by page, so one
/// document can be several stored files until the server combines a capture (MUL-2); the
/// client named it once and sees it once, so it is held and shown as one.
class RequestDocument {
  const RequestDocument({
    required this.fileObjectIds,
    required this.title,
    this.mimeType,
    this.sizeBytes = 0,
    this.purpose = '',
    this.signerCount,
    this.requesterNotSigner = false,
    this.detailsSet = false,
  });

  /// VD-29 step 4: how many people sign this document, counting the client unless
  /// [requesterNotSigner]. Null until the Document details step sets it.
  final int? signerCount;

  /// VD-29 step 4: "I am not a signer" for this document. Only meaningful with 2+ signers.
  final bool requesterNotSigner;

  /// VD-29 step 4: true once "Next document" (or "Send request") saved this document.
  final bool detailsSet;

  /// The signer count shown on the Document details step.
  int get effectiveSignerCount => signerCount ?? 1;

  /// Why the client needs it notarized (FLOW-5), sent as `purposeOfNotarization` and
  /// written to the notarial register. Required on a notarization, as on web.
  final String purpose;

  /// The stored files, in page order.
  final List<String> fileObjectIds;

  /// The name the client gave it, or the picked file's own name.
  final String title;

  /// The type the server **stored** it as (`WN-222`), or null when its pages disagree.
  final String? mimeType;

  /// What it counts against the request's aggregate cap. Zero for a draft written before
  /// sizes were kept, which leaves that check to the server.
  final int sizeBytes;

  RequestDocument renamed(String next) => RequestDocument(
    fileObjectIds: fileObjectIds,
    title: next,
    mimeType: mimeType,
    sizeBytes: sizeBytes,
    purpose: purpose,
    signerCount: signerCount,
    requesterNotSigner: requesterNotSigner,
    detailsSet: detailsSet,
  );

  RequestDocument withPurpose(String next) => RequestDocument(
    fileObjectIds: fileObjectIds,
    title: title,
    mimeType: mimeType,
    sizeBytes: sizeBytes,
    purpose: next,
    signerCount: signerCount,
    requesterNotSigner: requesterNotSigner,
    detailsSet: detailsSet,
  );

  /// VD-29 step 4: this document with its signer details. Dropping below 2 signers
  /// clears "I am not a signer".
  RequestDocument withSigners({
    int? signerCount,
    bool? requesterNotSigner,
    bool? detailsSet,
  }) {
    final int count = (signerCount ?? effectiveSignerCount).clamp(
      1,
      RequestDraft.maxSigners,
    );
    return RequestDocument(
      fileObjectIds: fileObjectIds,
      title: title,
      mimeType: mimeType,
      sizeBytes: sizeBytes,
      purpose: purpose,
      signerCount: count,
      requesterNotSigner:
          count >= 2 && (requesterNotSigner ?? this.requesterNotSigner),
      detailsSet: detailsSet ?? this.detailsSet,
    );
  }

  bool get hasPurpose => purpose.trim().isNotEmpty;

  Map<String, Object?> toJson() => <String, Object?>{
    'fileObjectIds': fileObjectIds,
    'title': title,
    'mimeType': mimeType,
    'sizeBytes': sizeBytes,
    'purpose': purpose,
    if (signerCount != null) 'signerCount': signerCount,
    if (requesterNotSigner) 'requesterNotSigner': true,
    if (detailsSet) 'detailsSet': true,
  };

  static RequestDocument? fromJson(Object? raw) {
    if (raw is! Map<String, Object?>) return null;
    final List<String> ids = RequestDraft._strings(raw['fileObjectIds']);
    if (ids.isEmpty) return null;
    return RequestDocument(
      fileObjectIds: ids,
      title: raw['title'] as String? ?? '',
      mimeType: raw['mimeType'] as String?,
      sizeBytes: (raw['sizeBytes'] as num?)?.toInt() ?? 0,
      purpose: raw['purpose'] as String? ?? '',
      signerCount: (raw['signerCount'] as num?)?.toInt(),
      requesterNotSigner: raw['requesterNotSigner'] == true,
      detailsSet: raw['detailsSet'] == true,
    );
  }

  @override
  bool operator ==(Object other) =>
      other is RequestDocument &&
      other.title == title &&
      other.mimeType == mimeType &&
      other.sizeBytes == sizeBytes &&
      other.purpose == purpose &&
      other.signerCount == signerCount &&
      other.requesterNotSigner == requesterNotSigner &&
      other.detailsSet == detailsSet &&
      _sameIds(other.fileObjectIds, fileObjectIds);

  @override
  int get hashCode => Object.hash(
    title,
    mimeType,
    sizeBytes,
    purpose,
    Object.hashAll(fileObjectIds),
  );

  static bool _sameIds(List<String> a, List<String> b) {
    if (a.length != b.length) return false;
    for (int i = 0; i < a.length; i++) {
      if (a[i] != b[i]) return false;
    }
    return true;
  }
}

class RequestDraft {
  const RequestDraft({
    this.purpose,
    this.consultationDurationMinutes,
    this.documents = const <RequestDocument>[],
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
    this.bookingInviteToken,
    this.idempotencyKey,
    this.wasSubmitted = false,
    this.consultationDisclaimerAccepted = false,
    this.legalFields = const <LegalField>[],
    this.legalOtherPractice,
    this.legalOtherExpertise,
    this.signerCount = 1,
    this.requesterNotSigner = false,
    this.sessionMinutes,
    this.preferredNotarizationAt,
  });

  /// `REN_SESSION_DURATION_OPTIONS_MINUTES` and its default.
  static const List<int> sessionMinuteOptions = <int>[30, 60, 120];
  static const int defaultSessionMinutes = 30;

  /// `QUOTE_SIGNING_PARTIES_MAX`.
  static const int maxSigners = 20;

  /// How many people sign the documents, counting the client unless
  /// [requesterNotSigner]. The notary names the others on the quote (`clientPartyCount`).
  final int signerCount;

  /// "I am not a signer": the client only asks for the notarisation (`requesterOnly`).
  final bool requesterNotSigner;

  /// The notarisation session length the client asked for, or null for the default.
  final int? sessionMinutes;

  /// VD-29: the client's preferred notarization appointment, as the instant picked
  /// (stored in UTC). Sent as `scheduledNotarizationAt`, like web.
  final DateTime? preferredNotarizationAt;

  /// Whether the create call must carry `signingDetails`; one signer who is the client is
  /// the server's own default.
  bool get needsSigningDetails => signerCount > 1 || requesterNotSigner;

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

  /// Every document the client attached, in the order they chose (MUL-3).
  ///
  /// **A list, where it used to be one.** Adding a second document replaced the first, so a
  /// client with a deed and an affidavit for one appointment had to book twice: two fees,
  /// two sessions, two register entries. The server has always taken `documents[]` of any
  /// length, and holds a fee per document.
  final List<RequestDocument> documents;

  /// How many documents this request books: one per stored file, because the server
  /// makes an `appointmentDocuments` row, with its own fee, for each `documents[]` entry
  /// the submit sends (MUL-2). A photographed capture is one file once the server joins
  /// its pages; on a server without that route each page is still its own document, and
  /// the review step says so before Send rather than the quote saying it after.
  int get bookedDocumentCount => documents.fold<int>(
    0,
    (int count, RequestDocument document) =>
        count + document.fileObjectIds.length,
  );

  /// The first document's first file, or null with none attached.
  String? get documentId =>
      documents.isEmpty ? null : documents.first.fileObjectIds.first;

  /// The first document's name. Kept for the readers that name a request by one document.
  String? get documentTitle => documents.isEmpty ? null : documents.first.title;

  /// The type the server **stored** the first document as (`WN-222`).
  String? get documentMimeType =>
      documents.isEmpty ? null : documents.first.mimeType;

  /// Every stored file across every document, in order (`bookingDocuments`, 1..20).
  List<String> get bookingDocumentIds => <String>[
    for (final RequestDocument document in documents) ...document.fileObjectIds,
  ];

  /// What the attached documents already count against the aggregate cap.
  int get attachedBytes => documents.fold<int>(
    0,
    (int sum, RequestDocument document) => sum + document.sizeBytes,
  );

  /// Stored files the contract allows on one request (`bookingDocuments`, 1..20).
  static const int maxFiles = 20;

  /// Whether another document may still be attached.
  bool get canAttachMore => bookingDocumentIds.length < maxFiles;

  RequestDocument? _at(int index) =>
      index < 0 || index >= documents.length ? null : documents[index];

  /// Appends [document] (MUL-3). Adding no longer replaces.
  RequestDraft withDocument(RequestDocument document) =>
      copyWith(documents: <RequestDocument>[...documents, document]);

  RequestDraft withoutDocumentAt(int index) => _at(index) == null
      ? this
      : copyWith(documents: <RequestDocument>[...documents]..removeAt(index));

  RequestDraft withDocumentRenamed(int index, String title) {
    final RequestDocument? document = _at(index);
    final String next = title.trim();
    if (document == null || next.isEmpty) return this;
    return copyWith(
      documents: <RequestDocument>[...documents]
        ..[index] = document.renamed(next),
    );
  }

  /// Moves the document at [index] by [offset] places, staying inside the list.
  RequestDraft withDocumentMoved(int index, int offset) {
    final RequestDocument? document = _at(index);
    final int target = index + offset;
    if (document == null || _at(target) == null) return this;
    final List<RequestDocument> next = <RequestDocument>[...documents]
      ..removeAt(index)
      ..insert(target, document);
    return copyWith(documents: next);
  }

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

  /// Whether the client ticked the Online Consultation Disclaimer on the review step.
  ///
  /// The server refuses a consultation without it (`disclaimerAccepted`, Sean 10/13) and
  /// stamps the time it was given. **Deliberately not kept**: it is not written by
  /// [toJson], so a restored draft asks again, and [withPurpose], [scheduledFor] and the
  /// lawyer methods build a fresh draft without it, so changing what, who or when means
  /// agreeing again to the booking actually being sent.
  final bool consultationDisclaimerAccepted;

  /// The fields of law a consultation concern falls under (Sean `1d7d150fb`). Optional, and
  /// kept across a change of lawyer or time: it describes the client's problem, not the
  /// booking around it.
  final List<LegalField> legalFields;

  /// The two optional free-text boxes beside [legalFields] ("Other Practice Areas",
  /// "Other Legal Expertise"), sent as plain entries in the same list.
  final String? legalOtherPractice;
  final String? legalOtherExpertise;

  /// What `legalSpecializations` carries, in the web's order: the picked fields in list
  /// order, then each non-blank free-text entry. Blank entries are a 400 on the server
  /// (`min(1)` after trim), and duplicates are dropped ignoring case, as
  /// `normalizeLegalSpecializations` does.
  List<String> get legalSpecializationsToSend {
    final List<String> out = <String>[];
    final Set<String> seen = <String>{};
    void add(String? raw) {
      final String value = (raw ?? '').trim().replaceAll(RegExp(r'\s+'), ' ');
      if (value.isEmpty) return;
      final String clipped = value.length > LegalField.maxLength
          ? value.substring(0, LegalField.maxLength).trimRight()
          : value;
      if (seen.add(clipped.toLowerCase())) out.add(clipped);
    }

    for (final LegalField field in LegalField.values) {
      if (legalFields.contains(field)) add(field.wireName);
    }
    add(legalOtherPractice);
    add(legalOtherExpertise);
    return out;
  }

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
    // Any available lawyer is an answer as much as a named one (CON-22).
    RequestStep.lawyer =>
      effectivePurpose != AppointmentPurpose.consultation || notaryId != null,
    RequestStep.time =>
      effectivePurpose != AppointmentPurpose.consultation ||
          (ConsultationDuration.isAllowed(consultationDurationMinutes ?? 0) &&
              hasConsultationTime),
    // **A consultation may have nothing to read yet** (NPR-2). The create contract refuses
    // a notarisation with no documents and allows a consultation with none, so the step
    // that collects one is satisfied either by a document or by the purpose not needing it.
    // VD-29 v6: the purpose of notarization is optional, so documents alone complete it.
    RequestStep.document =>
      !effectivePurpose.requiresDocument || documents.isNotEmpty,
    RequestStep.mode =>
      mode != null &&
          effectivePurpose.selectableModes.contains(mode) &&
          (!effectivePurpose.asksRecordingFor(mode) ||
              clientRecordingRequested != null),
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
    for (final RequestStep step in RequestStep.sequenceFor(effectivePurpose)) {
      if (step == RequestStep.review) break;
      if (!isComplete(step)) return step;
    }
    return RequestStep.review;
  }

  bool get isReadyForReview => RequestStep.sequenceFor(
    effectivePurpose,
  ).where((RequestStep step) => step != RequestStep.review).every(isComplete);

  /// The mode the server is sent. A consultation is remote, whatever an older draft held:
  /// it no longer has a mode step to answer (CON-22).
  SessionMode? get sessionModeToSend =>
      effectivePurpose == AppointmentPurpose.consultation
      ? SessionMode.remote
      : mode;

  /// Whether the client chose a lawyer by name, rather than any available one (CON-22).
  bool get hasChosenLawyer =>
      notaryId != null && notaryId != autoAssignedNotary;

  RequestDraft copyWith({
    AppointmentPurpose? purpose,
    int? consultationDurationMinutes,
    List<RequestDocument>? documents,
    SessionMode? mode,
    String? notaryId,
    String? notaryName,
    List<AdditionalSigner>? signers,
    DateTime? scheduledAt,
    bool? isOnDemand,
    List<String>? documentTypeIds,
    String? documentType,
    bool? clientRecordingRequested,
    int? uploadLimitMb,
    int? signerCount,
    bool? requesterNotSigner,
    int? sessionMinutes,
    DateTime? preferredNotarizationAt,
    String? note,
    String? bookingInviteToken,
    String? idempotencyKey,
    bool? wasSubmitted,
    bool? consultationDisclaimerAccepted,
    List<LegalField>? legalFields,
    String? legalOtherPractice,
    String? legalOtherExpertise,
  }) => RequestDraft(
    purpose: purpose ?? this.purpose,
    consultationDurationMinutes:
        consultationDurationMinutes ?? this.consultationDurationMinutes,
    documents: documents ?? this.documents,
    mode: mode ?? this.mode,
    notaryId: notaryId ?? this.notaryId,
    notaryName: notaryName ?? this.notaryName,
    signers: signers ?? this.signers,
    scheduledAt: scheduledAt ?? this.scheduledAt,
    isOnDemand: isOnDemand ?? this.isOnDemand,
    documentTypeIds: documentTypeIds ?? this.documentTypeIds,
    documentType: documentType ?? this.documentType,
    clientRecordingRequested:
        clientRecordingRequested ?? this.clientRecordingRequested,
    uploadLimitMb: uploadLimitMb ?? this.uploadLimitMb,
    note: note ?? this.note,
    bookingInviteToken: bookingInviteToken ?? this.bookingInviteToken,
    signerCount: signerCount ?? this.signerCount,
    requesterNotSigner: requesterNotSigner ?? this.requesterNotSigner,
    sessionMinutes: sessionMinutes ?? this.sessionMinutes,
    preferredNotarizationAt:
        preferredNotarizationAt ?? this.preferredNotarizationAt,
    idempotencyKey: idempotencyKey ?? this.idempotencyKey,
    wasSubmitted: wasSubmitted ?? this.wasSubmitted,
    consultationDisclaimerAccepted:
        consultationDisclaimerAccepted ?? this.consultationDisclaimerAccepted,
    legalFields: legalFields ?? this.legalFields,
    legalOtherPractice: legalOtherPractice ?? this.legalOtherPractice,
    legalOtherExpertise: legalOtherExpertise ?? this.legalOtherExpertise,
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
    documents: documents,
    // A consultation is remote only and is no longer asked (CON-22).
    mode: next == AppointmentPurpose.consultation
        ? SessionMode.remote
        : (next.selectableModes.contains(mode) ? mode : null),
    // A lawyer chosen for a consultation is not who a notarisation goes to: that flow
    // never asks, and would quietly send the request to them. An invitation's notary
    // stays, because the invitation named them.
    notaryId: next == purpose || bookingInviteToken != null ? notaryId : null,
    notaryName: next == purpose || bookingInviteToken != null
        ? notaryName
        : null,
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
    bookingInviteToken: bookingInviteToken,
    signerCount: signerCount,
    requesterNotSigner: requesterNotSigner,
    sessionMinutes: sessionMinutes,
    preferredNotarizationAt:
        preferredNotarizationAt ?? this.preferredNotarizationAt,
    idempotencyKey: idempotencyKey,
    wasSubmitted: wasSubmitted,
    // A notarisation is not asked, and the contract stores none for it.
    legalFields: next == AppointmentPurpose.consultation
        ? legalFields
        : const <LegalField>[],
    legalOtherPractice: next == AppointmentPurpose.consultation
        ? legalOtherPractice
        : null,
    legalOtherExpertise: next == AppointmentPurpose.consultation
        ? legalOtherExpertise
        : null,
  );

  /// Sends the consultation to [id] (CON-22). A time picked for anyone else is cleared:
  /// it was chosen from someone else's calendar, or from none.
  RequestDraft withLawyer(String id, String name) => _withWho(
    notaryId: id,
    notaryName: name,
    scheduledAt: id == notaryId ? scheduledAt : null,
  );

  /// Sends the consultation to any available lawyer (CON-22). A time picked from one
  /// lawyer's calendar is still a time the client asked for, so it stays.
  RequestDraft withAnyLawyer() => _withWho(
    notaryId: autoAssignedNotary,
    notaryName: null,
    scheduledAt: scheduledAt,
  );

  /// Takes the chosen notary off the draft, as when an ENP invite's upload is cancelled.
  RequestDraft withoutNotary() =>
      _withWho(notaryId: null, notaryName: null, scheduledAt: scheduledAt);

  /// Clears the time, as when a new length no longer fits after the chosen start.
  RequestDraft withoutTime() =>
      _withWho(notaryId: notaryId, notaryName: notaryName, scheduledAt: null);

  /// `copyWith` reads null as "unchanged", so the three fields a lawyer choice may clear
  /// are set here explicitly.
  RequestDraft _withWho({
    required String? notaryId,
    required String? notaryName,
    required DateTime? scheduledAt,
  }) => RequestDraft(
    purpose: purpose,
    consultationDurationMinutes: consultationDurationMinutes,
    documents: documents,
    mode: mode,
    notaryId: notaryId,
    notaryName: notaryName,
    signers: signers,
    scheduledAt: scheduledAt,
    isOnDemand: isOnDemand,
    documentType: documentType,
    clientRecordingRequested: clientRecordingRequested,
    uploadLimitMb: uploadLimitMb,
    note: note,
    documentTypeIds: documentTypeIds,
    bookingInviteToken: bookingInviteToken,
    signerCount: signerCount,
    requesterNotSigner: requesterNotSigner,
    sessionMinutes: sessionMinutes,
    preferredNotarizationAt:
        preferredNotarizationAt ?? this.preferredNotarizationAt,
    idempotencyKey: idempotencyKey,
    wasSubmitted: wasSubmitted,
    legalFields: legalFields,
    legalOtherPractice: legalOtherPractice,
    legalOtherExpertise: legalOtherExpertise,
  );

  RequestDraft scheduledFor(DateTime when) => RequestDraft(
    purpose: purpose,
    consultationDurationMinutes: consultationDurationMinutes,
    documents: documents,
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
    bookingInviteToken: bookingInviteToken,
    signerCount: signerCount,
    requesterNotSigner: requesterNotSigner,
    sessionMinutes: sessionMinutes,
    preferredNotarizationAt:
        preferredNotarizationAt ?? this.preferredNotarizationAt,
    idempotencyKey: idempotencyKey,
    wasSubmitted: wasSubmitted,
    legalFields: legalFields,
    legalOtherPractice: legalOtherPractice,
    legalOtherExpertise: legalOtherExpertise,
  );

  RequestDraft asOnDemand() => RequestDraft(
    purpose: purpose,
    consultationDurationMinutes: consultationDurationMinutes,
    documents: documents,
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
    bookingInviteToken: bookingInviteToken,
    signerCount: signerCount,
    requesterNotSigner: requesterNotSigner,
    sessionMinutes: sessionMinutes,
    preferredNotarizationAt:
        preferredNotarizationAt ?? this.preferredNotarizationAt,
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
      'documents': documents.map((RequestDocument d) => d.toJson()).toList(),
      'mode': mode?.wireName,
      'notaryId': notaryId,
      'notaryName': notaryName,
      'signers': signers.map((AdditionalSigner s) => s.toJson()).toList(),
      'scheduledAt': scheduledAt?.toUtc().toIso8601String(),
      'isOnDemand': isOnDemand,
      'documentTypeIds': documentTypeIds,
      'documentType': documentType,
      'clientRecordingRequested': clientRecordingRequested,
      'uploadLimitMb': uploadLimitMb,
      'signerCount': signerCount,
      'requesterNotSigner': requesterNotSigner,
      'sessionMinutes': sessionMinutes,
      'preferredNotarizationAt': preferredNotarizationAt
          ?.toUtc()
          .toIso8601String(),
      'note': note,
      'bookingInviteToken': bookingInviteToken,
      'idempotencyKey': idempotencyKey,
      'wasSubmitted': wasSubmitted,
      'legalFields': <String>[
        for (final LegalField f in legalFields) f.wireName,
      ],
      'legalOtherPractice': legalOtherPractice,
      'legalOtherExpertise': legalOtherExpertise,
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
        documents: _documents(decoded),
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
        documentType: decoded['documentType'] as String?,
        // **`as bool?`, never `== true`.** The two differ exactly where it matters: a
        // draft written before this field existed decodes to null, which means "not yet
        // asked", and coercing that to false would silently answer the recording question
        // on the client's behalf.
        clientRecordingRequested: decoded['clientRecordingRequested'] as bool?,
        // Normalised, not trusted: a draft written before the choice existed (or under
        // the old 15 MB free tier) decodes to today's included cap rather than to null.
        uploadLimitMb: normalizeUploadLimitMb(decoded['uploadLimitMb'] as int?),
        signerCount: (decoded['signerCount'] as int?) ?? 1,
        requesterNotSigner: decoded['requesterNotSigner'] == true,
        sessionMinutes: decoded['sessionMinutes'] as int?,
        preferredNotarizationAt: DateTime.tryParse(
          decoded['preferredNotarizationAt'] as String? ?? '',
        ),
        note: decoded['note'] as String?,
        bookingInviteToken: decoded['bookingInviteToken'] as String?,
        idempotencyKey: decoded['idempotencyKey'] as String?,
        wasSubmitted: decoded['wasSubmitted'] == true,
        legalFields: <LegalField>[
          for (final String wire in _strings(decoded['legalFields']))
            ?LegalField.fromWire(wire),
        ],
        legalOtherPractice: decoded['legalOtherPractice'] as String?,
        legalOtherExpertise: decoded['legalOtherExpertise'] as String?,
      );
    } on FormatException {
      return const RequestDraft();
    }
  }

  /// The persisted documents, or the one a draft from before MUL-3 held.
  ///
  /// **A draft written by an older build restores as one document**, from the single
  /// title and the file list it kept, rather than losing the attachment the client made.
  static List<RequestDocument> _documents(Map<String, Object?> decoded) {
    final Object? rows = decoded['documents'];
    if (rows is List) {
      return <RequestDocument>[
        for (final Object? row in rows)
          if (RequestDocument.fromJson(row) case final RequestDocument d) d,
      ];
    }
    final List<String> legacyIds = _strings(decoded['bookingDocumentIds']);
    final String? legacyId = decoded['documentId'] as String?;
    final List<String> ids = legacyIds.isNotEmpty
        ? legacyIds
        : <String>[?legacyId];
    if (ids.isEmpty) return const <RequestDocument>[];
    return <RequestDocument>[
      RequestDocument(
        fileObjectIds: ids,
        title: decoded['documentTitle'] as String? ?? '',
        mimeType: decoded['documentMimeType'] as String?,
      ),
    ];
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
