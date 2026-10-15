import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/session/data/doconchain_sign_link.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/delivery/data/sealed_pdf_fetch.dart';
import 'package:mobile/services/api/provider_call_options.dart';

/// What the server says about signing this document.
class SigningStep {
  const SigningStep({
    required this.signUrl,
    required this.attestationRequired,
    required this.attestationComplete,
  });

  const SigningStep.unavailable()
    : signUrl = null,
      attestationRequired = true,
      attestationComplete = false;

  /// DocOnChain's signing page. **Null until the acknowledgement is recorded** — the
  /// server's own summary says the URL is resolved *after the signer has acknowledged*.
  final String? signUrl;

  /// Whether this act requires the signer to acknowledge a statement first.
  final bool attestationRequired;
  final bool attestationComplete;

  /// Whether the acknowledgement still stands between the user and signing.
  bool get needsAcknowledgement => attestationRequired && !attestationComplete;

  bool get canOpen => (signUrl ?? '').isNotEmpty;

  static SigningStep fromJson(Map<String, Object?> json) => SigningStep(
    signUrl: json['signDocumentUrl'] as String?,
    // Unreadable reads as "required and not done": the failure that matters is letting
    // someone sign a notarial instrument without the statement they must acknowledge.
    attestationRequired: json['attestationRequired'] != false,
    attestationComplete: json['attestationComplete'] == true,
  );
}

/// The words the signer is asked to acknowledge.
///
/// **Fetched, never written here.** The acknowledgement is the record of intent in a
/// notarial act; its wording belongs to whoever is accountable for the act, and the server
/// holds it per notarisation type, session mode, signing mode and role. Composing a
/// sentence in the client would put words in a signer's mouth that nobody approved.
class AttestationText {
  const AttestationText({required this.content, required this.role});

  final String content;
  final String role;
}

/// Where one signer stands in the order (`WN-218`).
///
/// The server decides this, not the client. Signing is sequential — the whole point of
/// `meeting-signers.service.ts` refusing an out-of-turn link — so a screen that guessed
/// whose turn it was would offer a button the server is about to refuse.
enum SignerTurn {
  /// Done. Their signature is on the document.
  signed,

  /// Theirs now. Everyone before them has finished.
  current,

  /// Someone ahead of them has not finished yet.
  waiting;

  static SignerTurn fromJson(Object? raw) => switch (raw) {
    'signed' => SignerTurn.signed,
    'current' => SignerTurn.current,
    // An unreadable status is `waiting`: it offers nothing and claims nothing, which is
    // the only safe reading of a state we did not understand.
    _ => SignerTurn.waiting,
  };
}

/// One party on a meeting document.
class DocumentSigner {
  const DocumentSigner({
    required this.userId,
    required this.email,
    required this.displayName,
    required this.role,
    required this.sequence,
    required this.turn,
    this.signedAt,
  });

  final String userId;
  final String email;
  final String displayName;

  /// `notary` | `principal` | `witness`, verbatim from the server. Left as a string
  /// because this screen only ever displays it and compares it to `notary`; inventing an
  /// enum here would add a mapping that nothing needs.
  final String role;

  /// Position in the signing order.
  final int sequence;

  final SignerTurn turn;
  final String? signedAt;

  bool get isNotary => role == 'notary';

  static DocumentSigner fromJson(Map<String, Object?> json) => DocumentSigner(
    userId: json['userId'] as String? ?? '',
    email: json['email'] as String? ?? '',
    displayName: json['displayName'] as String? ?? '',
    role: json['role'] as String? ?? '',
    sequence: (json['sequence'] as num?)?.toInt() ?? 0,
    turn: SignerTurn.fromJson(json['status']),
    signedAt: json['signedAt'] as String?,
  );
}

/// The roster for one meeting document, and what the server says about it (`WN-218`).
///
/// **This is the answer to "may I sign, and has it worked".** Before this existed the app
/// opened a signing link and never asked again: it could not tell a signer it was not
/// their turn, could not notice their signature had landed, and could not know the
/// notarised PDF was ready. Every one of those is a question the server already answered
/// on a route the app was not calling.
class MeetingDocumentSigners {
  const MeetingDocumentSigners({
    required this.signers,
    required this.signedCount,
    required this.totalCount,
    required this.completed,
    required this.declined,
    required this.notarizedPdfReady,
    this.notarizedDocumentUrl,
    this.plotCompletedAt,
    this.documentPassword,
    this.signingProjectId,
  });

  const MeetingDocumentSigners.empty()
    : signers = const <DocumentSigner>[],
      signedCount = 0,
      totalCount = 0,
      completed = false,
      declined = false,
      notarizedPdfReady = false,
      notarizedDocumentUrl = null,
      plotCompletedAt = null,
      documentPassword = null,
      signingProjectId = null;

  final List<DocumentSigner> signers;
  final int signedCount;
  final int totalCount;

  /// Every assigned signer has signed.
  final bool completed;

  /// A party refused the document. **Not a delay** — the act is over and there will be no
  /// notarised PDF, so a screen that keeps saying "waiting for the others" is lying.
  final bool declined;

  /// The sealed PDF exists and may be fetched.
  final bool notarizedPdfReady;
  final String? notarizedDocumentUrl;

  /// When the notary confirmed signature fields were placed. Null until then, and until
  /// then there is nowhere on the page for a signature to go.
  final String? plotCompletedAt;

  /// The password that opens the sealed PDF (`quicksign_projects.document_password`).
  ///
  /// **The server has always sent this; the app threw it away.** DocOnChain seals the
  /// notarised PDF with a password, so the file handed to the system sheet opens a viewer
  /// that asks for one — and the only place it appeared was the notary's registry on the
  /// web, which a client cannot reach. A sealed document nobody can open is not delivered.
  final String? documentPassword;

  /// The signing provider's project for this document, once the notary has created one
  /// (`doconchainProjectUuid`). The ENP's panel offers "Create signing project" until it
  /// exists (MUL-10).
  final String? signingProjectId;

  /// The sealed PDF is locked and we know the key.
  bool get isPasswordProtected => (documentPassword ?? '').trim().isNotEmpty;

  bool get fieldsPlaced => (plotCompletedAt ?? '').isNotEmpty;

  /// This signer's row, matched on the address the account is registered under.
  ///
  /// Case-insensitive: DocOnChain and legacy rows do not preserve the case a signer typed,
  /// and `MeetingDocumentSignerStatusSchema` deliberately relaxes its own email validation
  /// for the same reason.
  DocumentSigner? forEmail(String email) {
    final String needle = email.trim().toLowerCase();
    if (needle.isEmpty) return null;
    for (final DocumentSigner signer in signers) {
      if (signer.email.trim().toLowerCase() == needle) return signer;
    }
    return null;
  }

  static MeetingDocumentSigners fromJson(Map<String, Object?> json) {
    final Object? rows = json['signers'];
    return MeetingDocumentSigners(
      signers: <DocumentSigner>[
        if (rows is List)
          for (final Object? row in rows)
            if (row is Map<String, Object?>) DocumentSigner.fromJson(row),
      ],
      signedCount: (json['signedCount'] as num?)?.toInt() ?? 0,
      totalCount: (json['totalCount'] as num?)?.toInt() ?? 0,
      completed: json['completed'] == true,
      declined: json['doconchainDeclined'] == true,
      notarizedPdfReady: json['notarizedPdfReady'] == true,
      notarizedDocumentUrl: json['notarizedDocumentUrl'] as String?,
      plotCompletedAt: json['plotCompletedAt'] as String?,
      documentPassword: json['documentPassword'] as String?,
      signingProjectId: json['doconchainProjectUuid'] as String?,
    );
  }
}

/// Opening the signer's own DocOnChain link for a meeting document (`WN-211`).
abstract interface class IenSigningClient {
  /// Asks for this signer's link.
  ///
  /// **Throws whatever the shell made of the refusal**, and catches nothing itself. FND-6
  /// keeps protocol-level errors inside `ShellInterceptor`, which maps them to a `QFailure`
  /// with copy somebody approved — a feature printing a server's raw sentence is how
  /// internals reach a user, however useful the sentence looked.
  Future<String> openSigningLink({
    required String meetingId,
    required String documentId,
    required String email,
  });

  /// Records that this signer finished, so the next one may begin (`WN-218`).
  ///
  /// **The step the app never took.** The signing sheet opened a link and closed itself;
  /// nothing told the server. The row stayed `pending`, the next signer's link stayed
  /// refused, and the notary watched a session stall on a signature that had already been
  /// made. This is the same call `apps/web` makes when its signing tab returns.
  Future<void> markSigned({
    required String meetingId,
    required String documentId,
  });

  /// The roster, and whether this signature has landed yet.
  ///
  /// [awaitProviderSync] asks the server to reconcile with the signing provider before
  /// answering, rather than returning what it last cached. Worth the wait exactly once —
  /// straight after the signing view closes — and wasteful on every other read.
  Future<MeetingDocumentSigners> signers({
    required String meetingId,
    required String documentId,
    bool awaitProviderSync = false,
  });

  /// The signer's link for a **pure in-person appointment**, which has no meeting (NPR-3).
  ///
  /// `GET /appointments/{id}/ien-sign-url`. Every other method here is meeting-scoped,
  /// which is right for REN and wrong for IEN: an in-person notarisation creates no
  /// LiveKit room and no meeting id, so a client that could only ask per-meeting had no
  /// way to reach IEN signing at all — and routed those appointments to the video lobby
  /// instead.
  ///
  /// Returns the whole [SigningStep], not just a URL: the server may answer with no link
  /// *because the acknowledgement is outstanding*, and that is a different state from
  /// having no link at all.
  Future<SigningStep> appointmentSignUrl({
    required String appointmentId,
    required String documentFileId,
    String role = 'principal',
  });

  /// The sealed PDF for this meeting's document, as bytes (`WN-240`).
  ///
  /// **Not the delivered-documents list.** That list is what the client is handed *after*
  /// the act is filed, and it is empty for a session that has only just finished — a
  /// signer who asked for their document there was told there were none. This reads the
  /// meeting's own copy, which exists the moment `notarizedPdfReady` says it does.
  ///
  /// Bytes rather than a URL: the route is session-guarded, so an address handed to the
  /// operating system would arrive without the bearer token and be refused.
  Future<List<int>> notarizedPdf({
    required String meetingId,
    required String documentId,
  });
}

/// The shipped client.
class HttpIenSigningClient implements IenSigningClient {
  const HttpIenSigningClient(
    this._dio, {
    Future<void> Function(Duration)? sleep,
  }) : _sleep = sleep ?? Future<void>.delayed;

  final Dio _dio;

  /// Injected so a test can wait out the `425` retries without really waiting.
  final Future<void> Function(Duration) _sleep;

  /// `POST /sessions/meetings/{id}/documents/{doc}/initiate-signing`.
  ///
  /// **This is the endpoint the ENP's own screen uses**, which is the check `WN-210` says I
  /// failed to make: `resolveIenSignUrl` is a real route on a different flow, and reading
  /// its schema told me what it does but not whether it was the one.
  static String endpoint(String meetingId, String documentId) =>
      '${ApiConstants.versionedUrl}/sessions/meetings/$meetingId'
      '/documents/$documentId/initiate-signing';

  /// `POST /sessions/meetings/{id}/documents/{doc}/sign-link`.
  ///
  /// The fallback web already reaches for when `initiate-signing` answers without a
  /// usable link. The contract calls it the "signer-owned DocOnChain token fallback": it
  /// mints the link against the signer's own token rather than the org's, which is the
  /// case initiate cannot always serve.
  static String signLinkEndpoint(String meetingId, String documentId) =>
      '${ApiConstants.versionedUrl}/sessions/meetings/$meetingId'
      '/documents/$documentId/sign-link';

  /// `POST /sessions/meetings/{id}/documents/{doc}/mark-signed` (`WN-218`).
  static String markSignedEndpoint(String meetingId, String documentId) =>
      '${ApiConstants.versionedUrl}/sessions/meetings/$meetingId'
      '/documents/$documentId/mark-signed';

  /// `GET /sessions/meetings/{id}/documents/{doc}/signers` (`WN-218`).
  static String signersEndpoint(String meetingId, String documentId) =>
      '${ApiConstants.versionedUrl}/sessions/meetings/$meetingId'
      '/documents/$documentId/signers';

  /// `GET /sessions/meetings/{id}/documents/{doc}/notarized-pdf` (`WN-240`).
  /// The appointment-scoped IEN link (NPR-3). No meeting id, because there is no meeting.
  static String appointmentSignUrlEndpoint(String appointmentId) =>
      '${ApiConstants.versionedUrl}/appointments/$appointmentId/ien-sign-url';

  static String notarizedPdfEndpoint(String meetingId, String documentId) =>
      '${ApiConstants.versionedUrl}/sessions/meetings/$meetingId'
      '/documents/$documentId/notarized-pdf';

  @override
  Future<SigningStep> appointmentSignUrl({
    required String appointmentId,
    required String documentFileId,
    String role = 'principal',
  }) async {
    final Response<Object?> response = await _dio.get<Object?>(
      appointmentSignUrlEndpoint(appointmentId),
      queryParameters: <String, Object?>{
        'documentFileId': documentFileId,
        'role': role,
      },
    );
    final Object? body = response.data;
    final Object? inner = body is Map<String, Object?> ? body['data'] : null;
    final Object? row = inner is Map<String, Object?> ? inner : body;
    // A 2xx that is not an object tells us nothing. `SigningStep.unavailable()` reads as
    // "acknowledgement outstanding, no link", which is the safe direction: it withholds a
    // signing page rather than inventing one.
    return row is Map<String, Object?>
        ? SigningStep.fromJson(row)
        : const SigningStep.unavailable();
  }

  @override
  Future<List<int>> notarizedPdf({
    required String meetingId,
    required String documentId,
  }) {
    // **Waits the seal out, as the delivery downloader always did** (`WN-262`). This was
    // a plain `GET`, so the `425` DocOnChain answers while it is still publishing arrived
    // as a `DioException` and the Requests list reported "something went wrong" over a
    // document that was fine — the vault's own sentence, "DocOnChain has not published…",
    // sitting unread in the bytes of the failed response.
    //
    // `SealedPdfFetch` is the one copy of that policy: retry the "not yet" statuses, keep
    // the PDF check so a zero-byte instrument is never written as one, and raise
    // `NotarizedPdfNotReady` when the wait runs out so the screen can say so.
    return SealedPdfFetch.fetch(
      dio: _dio,
      endpoint: notarizedPdfEndpoint(meetingId, documentId),
      sleep: _sleep,
    );
  }

  @override
  Future<String> openSigningLink({
    required String meetingId,
    required String documentId,
    required String email,
  }) async {
    final Response<Object?> response = await _dio.post<Object?>(
      endpoint(meetingId, documentId),
      data: <String, Object?>{
        'meetingId': meetingId,
        'documentId': documentId,
        // Validated against the account server-side — "Signing email must match your
        // account" — so this is a check, not a choice.
        'email': email,
      },
      options: providerCallOptions(),
    );
    final String? link = extractMeetingSignLink(response.data);
    if (link != null) return upgradeInsecureSignLink(link);

    // **Initiate answered without a link web would have accepted.** Web does not treat
    // that as a failure — it asks the sign-link route, which mints against the signer's
    // own token. Mobile stopped at the refusal, so the same session that signs on a
    // laptop failed on a phone.
    final Response<Object?> fallback = await _dio.post<Object?>(
      signLinkEndpoint(meetingId, documentId),
      data: <String, Object?>{
        'meetingId': meetingId,
        'documentId': documentId,
        // Named `signerEmail` here and `email` on initiate. Two routes, two schemas.
        'signerEmail': email,
      },
      options: providerCallOptions(),
    );
    final String? fallbackLink = extractMeetingSignLink(fallback.data);
    if (fallbackLink != null) return upgradeInsecureSignLink(fallbackLink);

    // Both routes answered with the plotting workspace rather than a signer session,
    // which means the notary has not confirmed plotting yet. A state conflict, not a
    // fault: `conflict` carries copy that says to wait, where `server` says something
    // broke and invites a retry that cannot succeed.
    final String? raw =
        extractDoconchainLink(response.data) ??
        extractDoconchainLink(fallback.data);
    if (raw != null && isDoconchainPlotWorkspaceLink(raw)) {
      throw FailureMapper.of(FailureKind.conflict);
    }

    // A 200 with no link is not a signing session. Refusing here beats handing the web
    // view an empty string and letting it show a blank page mid-act.
    throw FailureMapper.of(FailureKind.server);
  }

  @override
  Future<void> markSigned({
    required String meetingId,
    required String documentId,
  }) async {
    await _dio.post<Object?>(
      markSignedEndpoint(meetingId, documentId),
      data: <String, Object?>{'meetingId': meetingId, 'documentId': documentId},
    );
  }

  @override
  Future<MeetingDocumentSigners> signers({
    required String meetingId,
    required String documentId,
    bool awaitProviderSync = false,
  }) async {
    final Response<Object?> response = await _dio.get<Object?>(
      signersEndpoint(meetingId, documentId),
      queryParameters: <String, Object?>{
        'meetingId': meetingId,
        'documentId': documentId,
        // Sent only when true. The server reads it as a flag, and an unnecessary
        // reconciliation costs a round trip to the signing provider on every poll.
        if (awaitProviderSync) 'awaitDoconchainSync': true,
      },
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      // A roster that is not an object is not a roster. Refusing beats drawing an empty
      // signer list, which reads as "nobody has to sign this".
      throw FailureMapper.of(FailureKind.server);
    }
    // oRPC answers some routes inside a `data` envelope and some bare; both shapes are
    // read rather than assumed, which is the mistake `WN-212` cost a round on.
    final Object? inner = body['data'];
    return MeetingDocumentSigners.fromJson(
      inner is Map<String, Object?> ? inner : body,
    );
  }
}

/// Used where signing must not be offered.
class UnavailableIenSigningClient implements IenSigningClient {
  const UnavailableIenSigningClient();

  @override
  Future<SigningStep> appointmentSignUrl({
    required String appointmentId,
    required String documentFileId,
    String role = 'principal',
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<List<int>> notarizedPdf({
    required String meetingId,
    required String documentId,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<String> openSigningLink({
    required String meetingId,
    required String documentId,
    required String email,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> markSigned({
    required String meetingId,
    required String documentId,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<MeetingDocumentSigners> signers({
    required String meetingId,
    required String documentId,
    bool awaitProviderSync = false,
  }) async => const MeetingDocumentSigners.empty();
}

/// One document booked on an appointment, as something that can be signed (`WN-294`).
///
/// **The list used to be a single id.** `/appointments/{id}/attachments` answers every
/// document linked to the appointment, newest first, and the app read `[0]` — so an
/// appointment carrying two documents had exactly one that could be reached from a phone,
/// and it was whichever had been uploaded last.
@immutable
class SigningDocument {
  const SigningDocument({required this.fileObjectId, this.name});

  final String fileObjectId;

  /// What the server calls it — `displayName`, or the file's own name. Null when it
  /// answered neither, in which case the screen numbers it instead of inventing a title.
  final String? name;

  static SigningDocument? fromJson(Map<String, Object?> json) {
    final Object? id = json['fileObjectId'];
    if (id is! String || id.isEmpty) return null;
    final Object? name = json['documentName'];
    return SigningDocument(
      fileObjectId: id,
      name: name is String && name.trim().isNotEmpty ? name.trim() : null,
    );
  }

  @override
  bool operator ==(Object other) =>
      other is SigningDocument &&
      other.fileObjectId == fileObjectId &&
      other.name == name;

  @override
  int get hashCode => Object.hash(fileObjectId, name);
}

/// What the appointment says about signing (`WN-209`).
class AppointmentSigning {
  const AppointmentSigning({
    required this.isActive,
    required this.notarisationType,
    required this.sessionMode,
    this.documents = const <SigningDocument>[],
  });

  /// `enb_signing_status == 'active'` — the notary has started, and is waiting.
  final bool isActive;

  /// The two keys the acknowledgement wording is filed under, server-side.
  final String notarisationType;
  final String sessionMode;

  /// Every booked document, oldest first (`WN-294`).
  ///
  /// **Oldest first, which is not the order the server sends.** `/attachments` orders by
  /// `desc(createdAt)`; a signer thinks of their documents in the order they uploaded
  /// them, and the notary plots them in that order too, so "Document 1" has to be the one
  /// they attached first rather than the one they attached last.
  final List<SigningDocument> documents;

  /// The first booked document. Null when the appointment carries none, which is a
  /// session with nothing to sign rather than an error.
  String? get documentFileId =>
      documents.isEmpty ? null : documents.first.fileObjectId;

  /// Whether this appointment carries more than one document to sign.
  bool get isMultiDocument => documents.length > 1;
}

/// Reads one appointment, for the two things signing needs from it.
abstract interface class IenSigningReader {
  Future<AppointmentSigning> read(String appointmentId);
}

/// The shipped reader.
class HttpIenSigningReader implements IenSigningReader {
  const HttpIenSigningReader(this._dio);

  final Dio _dio;

  /// The appointment, for the act it is and the setting it happens in.
  static String endpoint(String id) =>
      '${ApiConstants.versionedUrl}/appointments/$id';

  /// **Where the document actually is** (`WN-212`).
  ///
  /// `GET /appointments/{id}` answers `documentsCount` and no list; the files are on
  /// `/attachments`, which is what the ENP's own panel reads. I looked for a
  /// `bookingDocuments` array because the *list* schema names one, found nothing, and a
  /// silent catch turned that into "this session has no document" — so the button never
  /// appeared. The same mistake as `WN-210`, one field along: the contract told me what
  /// exists somewhere, not what this route returns.
  static String attachmentsEndpoint(String id) =>
      '${ApiConstants.versionedUrl}/appointments/$id/attachments';

  /// Every attachment, from whatever shape `/attachments` answered in (`WN-294`).
  ///
  /// **Extracted so a test can exercise it with real values** (`WN-212`). The version
  /// before this was checked by grepping the source for `fileObjectId`; changing the field
  /// the loop actually read left the string elsewhere in the file and the test passed with
  /// the app broken. Ninth check of this session that could not fail, and the same cure as
  /// `WN-204`'s: a decision worth guarding is a function, not a phrase.
  ///
  /// Reversed into upload order: the route orders by `desc(createdAt)`, and the document a
  /// client calls their first is the one they attached first.
  @visibleForTesting
  static List<SigningDocument> documentsIn(Object? rows) {
    if (rows is! List) return const <SigningDocument>[];
    final List<SigningDocument> found = <SigningDocument>[];
    final Set<String> seen = <String>{};
    for (final Object? row in rows) {
      if (row is! Map<String, Object?>) continue;
      final SigningDocument? document = SigningDocument.fromJson(row);
      // The same file can be linked twice — `/attachments` keys its rows on
      // `appointment:file:index`, not on the file — and two rows for one document would
      // be two entries in a list the signer is counting.
      if (document == null || !seen.add(document.fileObjectId)) continue;
      found.add(document);
    }
    return found.reversed.toList(growable: false);
  }

  /// The document the app signs when it can only reach one.
  ///
  /// Kept for the callers that genuinely want a single document — the delivery and
  /// document-list reads, which fetch one file at a time.
  @visibleForTesting
  static String? firstFileObjectId(Object? rows) {
    final List<SigningDocument> documents = documentsIn(rows);
    return documents.isEmpty ? null : documents.first.fileObjectId;
  }

  @override
  Future<AppointmentSigning> read(String appointmentId) async {
    final Response<Object?> appointment = await _dio.get<Object?>(
      endpoint(appointmentId),
    );
    final Object? body = appointment.data;
    final Map<String, Object?> row = body is Map<String, Object?>
        ? (body['data'] as Map<String, Object?>? ?? body)
        : const <String, Object?>{};

    final Response<Object?> attachments = await _dio.get<Object?>(
      attachmentsEndpoint(appointmentId),
    );
    final Object? files = attachments.data;
    final Object? rows = files is Map<String, Object?>
        ? files['items'] ?? files['data']
        : files;

    return AppointmentSigning(
      isActive: row['enbSigningStatus'] == 'active',
      notarisationType: row['notarizationType'] as String? ?? '',
      sessionMode: row['sessionMode'] as String? ?? '',
      documents: documentsIn(rows),
    );
  }
}

/// Used where signing must not be offered.
class UnavailableIenSigningReader implements IenSigningReader {
  const UnavailableIenSigningReader();

  @override
  Future<AppointmentSigning> read(String appointmentId) async =>
      const AppointmentSigning(
        isActive: false,
        notarisationType: '',
        sessionMode: '',
      );
}
