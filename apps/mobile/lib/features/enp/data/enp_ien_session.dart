import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/session/data/enp_session_documents.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/api/provider_call_options.dart';

/// Notary-side preparation of an in-person (IEN) QuickSign document (IEN-6, PAL-138).
///
/// Every path and field below was read from the contract, not guessed:
/// `packages/contracts/src/modules/v1/quicksign/quicksign.contract.ts` and
/// `quicksign.schema.ts`. The web card that drives the same calls is
/// `apps/web/features/quicksign/components/ien-review-document-card.tsx`.
final enpIenSessionClientProvider = Provider<EnpIenSessionClient>(
  (ref) => EnpIenSessionClient(ref.watch(dioProvider)),
);

/// The most extra signers of one kind a quote may carry
/// (`EXPECTED_SESSION_SIGNER_COUNT_MAX`).
const int ienSignerCountMax = 10;

/// One person the notary types in: an extra client, witness or notary.
class IenSigner {
  const IenSigner({this.firstName = '', this.lastName = '', this.email = ''});

  /// Splits a stored display name the way the web card does: first word, then the rest.
  factory IenSigner.fromName(String name, String email) {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty);
    return IenSigner(
      firstName: parts.isEmpty ? '' : parts.first,
      lastName: parts.skip(1).join(' '),
      email: email,
    );
  }

  final String firstName;
  final String lastName;
  final String email;

  /// `isWitnessFieldComplete` on the web: both names and a plausible email.
  bool get isComplete =>
      firstName.trim().isNotEmpty &&
      lastName.trim().isNotEmpty &&
      RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email.trim());

  String get displayName =>
      [firstName, lastName].where((p) => p.trim().isNotEmpty).join(' ').trim();

  /// `QuicksignSignerInputSchema`.
  Map<String, String> toJson() => {
    'firstName': firstName.trim(),
    'lastName': lastName.trim(),
    'email': email.trim(),
  };
}

/// One row of `QuicksignProject.signatories`.
class IenSignatory {
  const IenSignatory({
    required this.name,
    required this.email,
    required this.role,
    required this.order,
    this.signedAt,
  });

  factory IenSignatory.fromJson(Map<String, dynamic> json) => IenSignatory(
    name: json['name'] as String? ?? '',
    email: json['email'] as String? ?? '',
    role: json['role'] as String? ?? '',
    order: (json['order'] as num?)?.toInt() ?? 0,
    signedAt: json['signedAt'] as String?,
  );

  final String name;
  final String email;

  /// `principal`, `witness` or `notary`.
  final String role;
  final int order;
  final String? signedAt;
}

/// How many extra signers of each kind a document's quote asks for.
///
/// Mirrors `quoteEditableSignerSlots`: the session roles list includes the review's
/// own principal and the session notary, so only the rest is typed in by hand.
class IenQuoteSlots {
  const IenQuoteSlots({
    required this.additionalPrincipals,
    required this.additionalEnps,
    required this.witnesses,
  });

  factory IenQuoteSlots.fromRoles(List<String> roles) {
    final principals = roles.where((r) => r == 'principal').length;
    final enps = roles.where((r) => r == 'enp').length;
    return IenQuoteSlots(
      additionalPrincipals: principals > 0 ? principals - 1 : 0,
      additionalEnps: enps > 0 ? enps - 1 : 0,
      witnesses: roles.where((r) => r == 'witness').length,
    );
  }

  final int additionalPrincipals;
  final int additionalEnps;
  final int witnesses;

  int get editable => additionalPrincipals + additionalEnps + witnesses;
}

/// The step a document is at, derived only from server state.
enum IenStep { signers, plot, finalise, prepared }

/// `QuicksignProject`, the fields this screen reads.
class IenProject {
  const IenProject({
    required this.id,
    required this.title,
    required this.status,
    required this.signingMode,
    required this.signatories,
    this.doconchainProjectUuid,
    this.appointmentId,
    this.documentFileId,
    this.plotCompletedAt,
    this.principalSigningInviteSentAt,
    this.signingComplete = false,
  });

  factory IenProject.fromJson(Map<String, dynamic> json) => IenProject(
    id: json['id'] as String? ?? '',
    title: json['title'] as String? ?? '',
    status: json['status'] as String? ?? '',
    signingMode: json['signingMode'] as String? ?? 'live',
    doconchainProjectUuid: json['doconchainProjectUuid'] as String?,
    appointmentId: json['appointmentId'] as String?,
    documentFileId: json['documentFileId'] as String?,
    plotCompletedAt: json['plotCompletedAt'] as String?,
    principalSigningInviteSentAt:
        json['principalSigningInviteSentAt'] as String?,
    signingComplete: json['signingComplete'] == true,
    signatories: [
      for (final s in (json['signatories'] as List? ?? const <Object?>[]))
        if (s is Map) IenSignatory.fromJson(Map<String, dynamic>.from(s)),
    ],
  );

  final String id;
  final String title;
  final String status;

  /// `live` or `pre_signed`.
  final String signingMode;
  final String? doconchainProjectUuid;
  final String? appointmentId;

  /// The file the in-person sign links point at (`QuicksignProject.documentFileId`).
  final String? documentFileId;
  final String? plotCompletedAt;
  final String? principalSigningInviteSentAt;

  /// `QuicksignProject.signingComplete`: the server's own "this document is finished".
  final bool signingComplete;
  final List<IenSignatory> signatories;

  bool get isPreSigned => signingMode == 'pre_signed';
  bool get plotDone => (plotCompletedAt ?? '').isNotEmpty;
  bool get prepared => (appointmentId ?? '').isNotEmpty;

  /// A project the provider has no project for yet, and that nothing has moved past.
  /// The backend skips plotted and prepared ones when initiating (`isPlotReady`).
  bool get needsPrepare =>
      !prepared && !plotDone && (doconchainProjectUuid ?? '').trim().isEmpty;
  bool get linksSent => (principalSigningInviteSentAt ?? '').isNotEmpty;

  /// `plotReady` on the web card: a provider project exists and the project is still
  /// draft or pending, unless plotting already finished.
  bool get plotReady =>
      (doconchainProjectUuid ?? '').trim().isNotEmpty &&
      (status == 'draft' || status == 'pending_signatures' || plotDone);

  /// Live documents lock the signers once anyone has signed.
  bool get signersLocked =>
      signatories.any((s) => (s.signedAt ?? '').isNotEmpty);

  List<IenSignatory> _byRole(String role) =>
      signatories.where((s) => s.role == role).toList()
        ..sort((a, b) => a.order.compareTo(b.order));

  /// Saved extra clients: principals after the first (`skipFirst`).
  List<IenSigner> savedAdditionalPrincipals() => [
    for (final s in _byRole('principal').skip(1))
      IenSigner.fromName(s.name, s.email),
  ];

  /// Saved witnesses.
  List<IenSigner> savedWitnesses() => [
    for (final s in _byRole('witness')) IenSigner.fromName(s.name, s.email),
  ];

  /// Saved extra notaries: every notary except the session notary's own email.
  List<IenSigner> savedAdditionalEnps(String sessionEnpEmail) {
    final own = sessionEnpEmail.trim().toLowerCase();
    return [
      for (final s in _byRole('notary'))
        if (s.email.trim().toLowerCase() != own)
          IenSigner.fromName(s.name, s.email),
    ];
  }

  /// `quoteSignersSavedForQuote`: the saved counts match what the quote asks for.
  bool signersSavedFor(IenQuoteSlots slots, String sessionEnpEmail) =>
      slots.editable == 0 ||
      (savedWitnesses().length == slots.witnesses &&
          savedAdditionalPrincipals().length == slots.additionalPrincipals &&
          savedAdditionalEnps(sessionEnpEmail).length == slots.additionalEnps);

  /// First unfinished step. After finalise the document is `prepared`.
  IenStep step(IenQuoteSlots slots, String sessionEnpEmail) {
    if (prepared) return IenStep.prepared;
    if (!signersSavedFor(slots, sessionEnpEmail)) return IenStep.signers;
    if (!plotDone) return IenStep.plot;
    return IenStep.finalise;
  }
}

/// A string the server's QuickSign error carries in `data.quicksign.code`
/// (`QuicksignErrorCodeSchema`), or null.
String? ienErrorCode(Object error) {
  if (error is! DioException) return null;
  final body = error.response?.data;
  if (body is! Map) return null;
  final data = body['data'];
  if (data is! Map) return null;
  final quicksign = data['quicksign'];
  if (quicksign is! Map) return null;
  final code = quicksign['code'];
  return code is String ? code : null;
}

class EnpIenSessionClient {
  EnpIenSessionClient(this.dio);
  final Dio dio;
  String _path(String id, [String tail = '']) =>
      '${ApiConstants.versionedUrl}/quicksign/${Uri.encodeComponent(id)}$tail';

  static Map<String, dynamic> _map(Object? data) {
    if (data is! Map) throw const FormatException('Invalid QuickSign response');
    return Map<String, dynamic>.from(data);
  }

  /// `GET /quicksign/{id}`.
  Future<IenProject> project(String id) async =>
      IenProject.fromJson(_map((await dio.get<Object?>(_path(id))).data));

  /// `POST /document-review-requests/{id}/prepare-quicksign-signing` with scope `all`:
  /// creates and initiates the provider project of every document in the review.
  /// Response `{bootstrappedCount, initiatedCount, totalDocuments, allReady}`.
  Future<void> prepareReview(String reviewId) async {
    await dio.post<Object?>(
      '${ApiConstants.versionedUrl}/document-review-requests/${Uri.encodeComponent(reviewId)}/prepare-quicksign-signing',
      data: {'scope': 'all'},
      options: providerCallOptions(),
    );
  }

  /// `POST /quicksign/{id}/initiate-signing`: the single-project fallback.
  Future<void> initiateProject(String id) async {
    await dio.post<Object?>(
      _path(id, '/initiate-signing'),
      data: <String, Object?>{},
      options: providerCallOptions(),
    );
  }

  /// `PUT /quicksign/{id}/quote-signers`: replaces the extra clients, notaries and
  /// witnesses in one write. Counts must equal the quote's, or the server refuses.
  Future<IenProject> setQuoteSigners(
    String id, {
    required List<IenSigner> additionalPrincipals,
    required List<IenSigner> additionalEnps,
    required List<IenSigner> witnesses,
  }) async => IenProject.fromJson(
    _map(
      (await dio.put<Object?>(
        _path(id, '/quote-signers'),
        data: {
          'additionalPrincipals': [
            for (final s in additionalPrincipals) s.toJson(),
          ],
          'additionalEnps': [for (final s in additionalEnps) s.toJson()],
          'witnesses': [for (final s in witnesses) s.toJson()],
        },
      )).data,
    ),
  );

  /// `POST /quicksign/{id}/plot-link` returns `{plotLink, projectUuid}`. The link goes
  /// through the same normaliser as the video room's panel.
  Future<String> plotLink(String id) async {
    final data = _map(
      (await dio.post<Object?>(
        _path(id, '/plot-link'),
        data: <String, Object?>{},
        options: providerCallOptions(),
      )).data,
    );
    return normalizePlotLink(data['plotLink'] as String? ?? '');
  }

  /// `POST /quicksign/{id}/plot-complete` returns `{ok: true, plotCompletedAt}`.
  Future<void> plotComplete(String id) async {
    final result = _map(
      (await dio.post<Object?>(
        _path(id, '/plot-complete'),
        data: <String, Object?>{},
        options: providerCallOptions(),
      )).data,
    );
    if (result['ok'] != true) {
      throw const FormatException('Plot confirmation failed');
    }
  }

  /// `POST /quicksign/{id}/finalize` with `sessionMode: in_person` and `prepareOnly`.
  /// Books the `kind: quicksign` appointment and links it; no links are sent.
  /// `scheduledAt` is left out so the server uses now, as the schema allows.
  Future<void> finalizePrepare(
    String id, {
    required String title,
    required String notarizationType,
  }) async {
    await dio.post<Object?>(
      _path(id, '/finalize'),
      data: {
        if (title.trim().isNotEmpty) 'title': title.trim(),
        'notarizationType': notarizationType,
        'sessionMode': 'in_person',
        'prepareOnly': true,
      },
    );
  }

  /// `POST /quicksign/{id}/finalize` with `sessionMode: in_person` and `prepareOnly: false`
  /// (IEN-7, PAL-139): the web card's "Send sign links". It emails and messages every
  /// principal and witness and answers with the per-signer links
  /// (`QuicksignFinalizeResponseSchema`). Run it only after the appointment exists
  /// ([finalizePrepare]) and, on a live document, after the anchor is set.
  Future<IenSendResult> sendLinks(
    String id, {
    required String title,
    required String notarizationType,
  }) async => IenSendResult.fromJson(
    _map(
      (await dio.post<Object?>(
        _path(id, '/finalize'),
        data: {
          if (title.trim().isNotEmpty) 'title': title.trim(),
          'notarizationType': notarizationType,
          'sessionMode': 'in_person',
          'prepareOnly': false,
        },
      )).data,
    ),
  );
}

/// One document of a review request, as the preparation screen lists it.
class IenDocumentRow {
  const IenDocumentRow({
    required this.projectId,
    required this.title,
    required this.notarizationType,
    required this.slots,
  });
  final String projectId;
  final String title;
  final String notarizationType;
  final IenQuoteSlots slots;
}

/// Builds the rows exactly as `IenReviewDocumentsPanel` does: files ordered by
/// `sortOrder`, only those with a QuickSign project, roles from the file then the review.
List<IenDocumentRow> ienDocumentRows(
  EnpRecord review, {
  required String Function(int index) fallbackTitle,
}) {
  final files = review.objects('files')
    ..sort(
      (a, b) => ((a['sortOrder'] as num?) ?? 0).compareTo(
        (b['sortOrder'] as num?) ?? 0,
      ),
    );
  final rows = <IenDocumentRow>[];
  for (final entry in files.asMap().entries) {
    final file = entry.value;
    final projectId = (file['quicksignProjectId'] as String? ?? '').trim();
    if (projectId.isEmpty) continue;
    final fileRoles = file['sessionSignerRoles'];
    final reviewRoles = review.data['sessionSignerRoles'];
    final roles = [
      for (final r
          in (fileRoles is List
              ? fileRoles
              : reviewRoles is List
              ? reviewRoles
              : const ['enp', 'principal']))
        '$r',
    ];
    final name = (file['displayName'] as String? ?? '').trim();
    rows.add(
      IenDocumentRow(
        projectId: projectId,
        title: name.isNotEmpty ? name : fallbackTitle(entry.key + 1),
        notarizationType:
            (file['notarizationType'] as String?) ??
            review.text('notarizationType', 'acknowledgment'),
        slots: IenQuoteSlots.fromRoles(roles),
      ),
    );
  }
  return rows;
}

/// `QuicksignFinalizeResponseSchema`, the fields the sign-link handoff reads.
class IenSendResult {
  const IenSendResult({
    required this.appointmentId,
    required this.documentFileId,
    required this.clientSignUrl,
    required this.enpSignUrl,
    required this.witnessLinks,
    required this.linksSent,
  });

  factory IenSendResult.fromJson(Map<String, dynamic> json) => IenSendResult(
    appointmentId: json['appointmentId'] as String? ?? '',
    documentFileId: json['documentFileId'] as String? ?? '',
    clientSignUrl:
        json['clientSignDocumentUrl'] as String? ??
        json['signDocumentUrl'] as String? ??
        '',
    enpSignUrl: json['enpSignDocumentUrl'] as String? ?? '',
    witnessLinks: {
      for (final w in (json['witnessSignerStatuses'] as List? ?? const []))
        if (w is Map &&
            (w['email'] as String? ?? '').isNotEmpty &&
            (w['signDocumentUrl'] as String? ?? '').isNotEmpty)
          (w['email'] as String).trim().toLowerCase():
              w['signDocumentUrl'] as String,
    },
    linksSent: json['signingLinksSent'] == true,
  );

  final String appointmentId;
  final String documentFileId;

  /// `clientSignDocumentUrl`: the principal's `…/ien-sign` link, built by the server.
  final String clientSignUrl;
  final String enpSignUrl;

  /// `witnessSignerStatuses[].signDocumentUrl`, by lowercased email.
  final Map<String, String> witnessLinks;
  final bool linksSent;
}
