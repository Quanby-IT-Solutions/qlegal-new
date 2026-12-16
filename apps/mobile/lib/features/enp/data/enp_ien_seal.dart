import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/enp/data/enp_ien_session.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';

/// The notary's side of the end of an in-person session (IEN-8, PAL-140): sign and seal,
/// apply the pre-signed seal, start the notarial book.
///
/// Every path and field below was read from the contract, not guessed:
/// `quicksign.contract.ts` (`applyPresignedSeal`), `sessions.contract.ts`
/// (`getMeetingEnbSigningStatus`, `startMeetingEnbSigning`,
/// `listMeetingEnbSignatureRequests`) and `ien-attestation.schema.ts`
/// (`ListIenAttestationsResponseSchema`). The web card that drives the same reads is
/// `ien-review-document-card.tsx`, and the book section is
/// `quicksign-enb-signing-section.tsx`.
final enpIenSealClientProvider = Provider<EnpIenSealClient>(
  // The same transport as the preparation client, so one scripted server serves both.
  (ref) => EnpIenSealClient(ref.watch(enpIenSessionClientProvider).dio),
);

/// One principal or witness a pre-signed document is waiting on
/// (`IenPartyAttestationStatusSchema`).
class IenPartyAttestation {
  const IenPartyAttestation({
    required this.role,
    required this.name,
    required this.attested,
  });

  final String role;
  final String name;
  final bool attested;
}

/// The pre-signed attestation picture: who must attest before the notary may sign
/// (`partyAttestations`, `partyAttestationsComplete`).
class IenPartyAttestations {
  const IenPartyAttestations({required this.parties, required this.complete});

  factory IenPartyAttestations.fromJson(Map<String, dynamic> json) {
    final rows = <IenPartyAttestation>[
      for (final p in (json['partyAttestations'] as List? ?? const <Object?>[]))
        if (p is Map)
          IenPartyAttestation(
            role: p['role'] as String? ?? '',
            name: p['name'] as String? ?? '',
            attested: p['attested'] == true,
          ),
    ];
    return IenPartyAttestations(
      parties: rows,
      // The server's own flag wins; without it, every listed party must have attested and
      // an empty list is not a pass.
      complete:
          json['partyAttestationsComplete'] as bool? ??
          (rows.isNotEmpty && rows.every((p) => p.attested)),
    );
  }

  final List<IenPartyAttestation> parties;
  final bool complete;

  List<String> get pendingNames => [
    for (final p in parties)
      if (!p.attested) p.name,
  ];
}

/// `MeetingEnbSigningStatusSchema`, the fields the notary's card reads.
class EnpBookStatus {
  const EnpBookStatus({
    required this.phase,
    required this.canStart,
    required this.usesProviderSignature,
    required this.assignedCount,
    required this.signedCount,
  });

  factory EnpBookStatus.fromJson(Map<String, dynamic> json) => EnpBookStatus(
    phase: EnbPhase.fromJson(json['status']),
    canStart: json['canStartEnbSigning'] == true,
    usesProviderSignature:
        json['ienLiveUsesDoconchainPrincipalSignature'] == true,
    assignedCount: (json['assignedPrincipalCount'] as num?)?.toInt() ?? 0,
    signedCount: (json['enbSignedPrincipalCount'] as num?)?.toInt() ?? 0,
  );

  final EnbPhase phase;

  /// At least one assigned principal has signed the document, so the notary may open the
  /// book (`canStartEnbSigning`).
  final bool canStart;

  /// Live mode: the parties' provider signatures are copied into the book when the notary
  /// seals, so there is nothing to hand over.
  final bool usesProviderSignature;
  final int assignedCount;
  final int signedCount;
}

/// One person with book entries to sign, grouped from the signature requests the way the
/// web's `groupEnbParticipants` does.
class EnpBookParticipant {
  const EnpBookParticipant({
    required this.key,
    required this.name,
    required this.role,
    required this.signed,
  });

  final String key;
  final String name;

  /// `principal` or `witness`.
  final String role;
  final bool signed;
}

/// One notarial-book entry number from `MeetingEnbSignatureRequestSchema.entryNumber`
/// (the same field the web ENB modal shows as "Entry no.").
class EnpBookEntry {
  const EnpBookEntry({
    required this.entryNumber,
    required this.documentTitle,
  });

  final String entryNumber;
  final String documentTitle;
}

/// `MeetingEnbSignatureRequestSchema` rows, grouped by `signerUserId`.
List<EnpBookParticipant> enpBookParticipants(List<Map<String, dynamic>> rows) {
  final order = <String>[];
  final bySigner = <String, List<Map<String, dynamic>>>{};
  for (final row in rows) {
    final key = row['signerUserId'] as String? ?? '';
    if (!bySigner.containsKey(key)) order.add(key);
    bySigner.putIfAbsent(key, () => []).add(row);
  }
  return [
    for (final key in order)
      EnpBookParticipant(
        key: key,
        name: (bySigner[key]!.first['signerName'] as String? ?? '').trim(),
        role: bySigner[key]!.first['signerRole'] as String? ?? 'principal',
        signed: bySigner[key]!.every((r) => r['status'] == 'signed'),
      ),
  ];
}

/// Distinct book entry numbers from the same ENB request rows, in server order.
List<EnpBookEntry> enpBookEntries(List<Map<String, dynamic>> rows) {
  final seen = <String>{};
  final out = <EnpBookEntry>[];
  for (final row in rows) {
    final number = (row['entryNumber'] as String? ?? '').trim();
    if (number.isEmpty || !seen.add(number)) continue;
    out.add(
      EnpBookEntry(
        entryNumber: number,
        documentTitle: (row['documentTitle'] as String? ?? '').trim(),
      ),
    );
  }
  return out;
}

/// Picks the entry number for [documentTitle] when several documents share one meeting.
String? enpBookEntryNumberFor(
  List<EnpBookEntry> entries, {
  String? documentTitle,
}) {
  if (entries.isEmpty) return null;
  final want = (documentTitle ?? '').trim().toLowerCase();
  if (want.isNotEmpty) {
    for (final e in entries) {
      if (e.documentTitle.toLowerCase() == want) return e.entryNumber;
    }
  }
  return entries.length == 1 ? entries.first.entryNumber : null;
}

class EnpIenSealClient {
  EnpIenSealClient(this.dio);
  final Dio dio;

  static Map<String, dynamic> _map(Object? data) {
    if (data is! Map) throw const FormatException('Invalid response');
    final map = Map<String, dynamic>.from(data);
    final inner = map['data'];
    return inner is Map ? Map<String, dynamic>.from(inner) : map;
  }

  static String _meeting(String appointmentId, [String tail = '']) =>
      '${ApiConstants.versionedUrl}/sessions/meetings/${Uri.encodeComponent(appointmentId)}$tail';

  /// `GET /sessions/meetings/{id}/documents/{doc}/signers`: who has signed, and the
  /// provider's own `completed`.
  Future<MeetingDocumentSigners> roster(
    String appointmentId,
    String documentFileId,
  ) => HttpIenSigningClient(
    dio,
  ).signers(meetingId: appointmentId, documentId: documentFileId);

  /// `GET /appointments/{id}`: only the `status` is read. `ended` is the server closing the
  /// act once the book and the seal are done.
  Future<String> appointmentStatus(String appointmentId) async {
    final data = _map(
      (await dio.get<Object?>(
        '${ApiConstants.versionedUrl}/appointments/${Uri.encodeComponent(appointmentId)}',
      )).data,
    );
    return data['status'] as String? ?? '';
  }

  /// `GET /appointments/{id}/ien-attestations?documentFileId=`: pre-signed, who must
  /// attest before the notary can sign.
  Future<IenPartyAttestations> partyAttestations(
    String appointmentId,
    String documentFileId,
  ) async => IenPartyAttestations.fromJson(
    _map(
      (await dio.get<Object?>(
        '${ApiConstants.versionedUrl}/appointments/${Uri.encodeComponent(appointmentId)}/ien-attestations',
        queryParameters: {
          'id': appointmentId,
          'documentFileId': documentFileId,
        },
      )).data,
    ),
  );

  /// `GET /sessions/meetings/{id}/enb-signing`.
  Future<EnpBookStatus> bookStatus(String appointmentId) async =>
      EnpBookStatus.fromJson(
        _map(
          (await dio.get<Object?>(
            _meeting(appointmentId, '/enb-signing'),
            queryParameters: {'meetingId': appointmentId},
          )).data,
        ),
      );

  /// `POST /sessions/meetings/{id}/enb-signing/start`: opens the notarial book. Answers
  /// the fresh status. Idempotent on the server: a second call re-sends the prompts.
  Future<EnpBookStatus> startBook(String appointmentId) async =>
      EnpBookStatus.fromJson(
        _map(
          (await dio.post<Object?>(
            _meeting(appointmentId, '/enb-signing/start'),
            data: {'meetingId': appointmentId},
          )).data,
        ),
      );

  /// Raw `MeetingEnbSignatureRequestSchema` rows for this meeting.
  Future<List<Map<String, dynamic>>> bookRequestRows(
    String appointmentId,
  ) async {
    final data = (await dio.get<Object?>(
      _meeting(appointmentId, '/enb-signing/requests'),
      queryParameters: {'meetingId': appointmentId},
    )).data;
    final list = data is Map ? data['data'] : data;
    if (list is! List) return const [];
    return [
      for (final row in list)
        if (row is Map) Map<String, dynamic>.from(row),
    ];
  }

  /// `GET /sessions/meetings/{id}/enb-signing/requests`.
  Future<List<EnpBookParticipant>> bookParticipants(
    String appointmentId,
  ) async => enpBookParticipants(await bookRequestRows(appointmentId));

  /// Distinct entry numbers from the same requests (web "Entry no.").
  Future<List<EnpBookEntry>> bookEntries(String appointmentId) async =>
      enpBookEntries(await bookRequestRows(appointmentId));
}

// ---- What the card may offer, derived from server state ---------------------------------

/// Why "Sign and seal" is locked. [none] means it is open.
enum IenSignLock {
  none,

  /// The server's answers have not arrived, so nothing is offered.
  unknown,

  /// The sign links have not gone out (live), or the session is not prepared.
  linksNotSent,

  /// Live: a client has not finished the document.
  partiesPending,

  /// Live: the clients are done and a witness is not.
  witnessesPending,

  /// Pre-signed: a client or witness has not attested. Signing that is still owed is
  /// [partiesPending] or [witnessesPending], as on a live document.
  attestationsPending,
}

/// The notary's position on one document, derived only from server state. The rules are
/// the web card's (`ien-review-document-card.tsx` `enpReadyToSign`, `enpSigned`) and the
/// server's own order (`ien-attestation.service.ts` `assertNonNotarySignersComplete`,
/// `assertPreSignedPartyAttestationsComplete`).
class EnpSealState {
  const EnpSealState({
    required this.lock,
    required this.enpSigned,
    required this.linksSent,
    required this.partiesComplete,
    required this.pendingAttesters,
    required this.preSigned,
  });

  final IenSignLock lock;
  final bool enpSigned;
  final bool linksSent;
  final bool partiesComplete;
  final List<String> pendingAttesters;
  final bool preSigned;

  /// "Sign and seal" and "Apply seal" are open: everything the server requires first is
  /// done and the notary has not signed.
  bool get canSign => lock == IenSignLock.none && !enpSigned;

  /// The document is finished: live needs every party and the notary, pre-signed needs the
  /// notary's seal (the parties only attest).
  bool get documentComplete =>
      preSigned ? enpSigned : partiesComplete && enpSigned;

  static EnpSealState derive({
    required IenProject project,
    required String sessionEnpEmail,
    required int quoteWitnessCount,
    MeetingDocumentSigners? roster,
    IenPartyAttestations? parties,
  }) {
    final preSigned = project.isPreSigned;
    final signers = roster?.signers ?? const <DocumentSigner>[];
    bool signedRow(DocumentSigner s) =>
        s.turn == SignerTurn.signed || (s.signedAt ?? '').isNotEmpty;
    bool signedSig(IenSignatory s) => (s.signedAt ?? '').isNotEmpty;

    final own = sessionEnpEmail.trim().toLowerCase();
    DocumentSigner? notaryRow;
    for (final s in signers) {
      if (s.role != 'notary') continue;
      if (s.email.trim().toLowerCase() == own) {
        notaryRow = s;
        break;
      }
      notaryRow ??= s;
    }
    IenSignatory? notarySig;
    for (final s in project.signatories) {
      if (s.role != 'notary') continue;
      if (s.email.trim().toLowerCase() == own) {
        notarySig = s;
        break;
      }
      notarySig ??= s;
    }
    final notaryRowSigned = notaryRow != null && signedRow(notaryRow);
    final notarySigSigned = notarySig != null && signedSig(notarySig);

    final bool enpSigned;
    if (preSigned) {
      // The seal counts only if it came after the fields were placed (`plotCompletedAt`),
      // because a sealed project is rebuilt when the seal is applied.
      final plotted = DateTime.tryParse(
        roster?.plotCompletedAt ?? project.plotCompletedAt ?? '',
      );
      final signedAt = DateTime.tryParse(notaryRow?.signedAt ?? '');
      final usesSeal =
          project.plotDone &&
          (project.doconchainProjectUuid ?? '').trim().isNotEmpty;
      final afterPlot =
          notaryRowSigned &&
          (plotted == null || signedAt == null || !signedAt.isBefore(plotted));
      enpSigned =
          roster?.completed == true ||
          project.signingComplete ||
          (usesSeal ? afterPlot : notaryRowSigned || notarySigSigned);
    } else {
      enpSigned = notaryRowSigned || notarySigSigned;
    }

    // Parties: the roster first, then the project's own signatories.
    bool allSigned(String role) {
      final fromRoster = signers.where((s) => s.role == role).toList();
      if (fromRoster.isNotEmpty) return fromRoster.every(signedRow);
      final fromProject = project.signatories
          .where((s) => s.role == role)
          .toList();
      if (fromProject.isNotEmpty) return fromProject.every(signedSig);
      return false;
    }

    final hasWitnesses =
        signers.any((s) => s.role == 'witness') ||
        project.signatories.any((s) => s.role == 'witness') ||
        quoteWitnessCount > 0;
    final principalSigned = allSigned('principal');
    final witnessesSigned = !hasWitnesses || allSigned('witness');
    final partiesComplete = principalSigned && witnessesSigned;

    final linksSent = preSigned
        ? project.prepared
        : project.linksSent || (project.prepared && signers.any(signedRow));

    // Pre-signed: the server also waits for every party who still has to sign in the
    // session (`to_sign`). Viewers signed the upload and owe only their attestation.
    bool stillToSign(String role) =>
        signers.any((s) => s.role == role && !s.isViewer && !signedRow(s));

    IenSignLock lock;
    if (!linksSent) {
      lock = IenSignLock.linksNotSent;
    } else if (preSigned) {
      if (parties == null) {
        lock = IenSignLock.unknown;
      } else if (!parties.complete) {
        lock = IenSignLock.attestationsPending;
      } else if (roster == null) {
        lock = IenSignLock.unknown;
      } else if (stillToSign('principal')) {
        lock = IenSignLock.partiesPending;
      } else if (stillToSign('witness')) {
        lock = IenSignLock.witnessesPending;
      } else {
        lock = IenSignLock.none;
      }
    } else if (roster == null && !project.signatories.any(signedSig)) {
      lock = IenSignLock.unknown;
    } else if (!principalSigned) {
      lock = IenSignLock.partiesPending;
    } else if (!witnessesSigned) {
      lock = IenSignLock.witnessesPending;
    } else {
      lock = IenSignLock.none;
    }

    return EnpSealState(
      lock: lock,
      enpSigned: enpSigned,
      linksSent: linksSent,
      partiesComplete: partiesComplete,
      pendingAttesters: parties?.pendingNames ?? const [],
      preSigned: preSigned,
    );
  }
}
