import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/create/enp_upload_for_client_api.dart';

/// The categories the upload offers, in the web's order (`PH_NOTARIAL_DOCUMENT_TYPES`),
/// each with the wire value and the English label sent as API `documentType` /
/// `typeLabel`. UI labels come from [phDocumentTypeUiLabel].
const List<({String value, String label})> phDocumentTypes =
    <({String value, String label})>[
      (value: 'affidavit', label: 'Affidavit'),
      (value: 'power_of_attorney', label: 'Special/General Power of Attorney'),
      (
        value: 'deed',
        label: 'Deed (Sale, Donation, Assignment, Extrajudicial Settlement)',
      ),
      (
        value: 'contract_agreement',
        label: 'Contract/Agreement (Lease, Loan, Employment, MOA/MOU)',
      ),
      (
        value: 'mortgage_security',
        label: 'Mortgage/Security document (and releases)',
      ),
      (value: 'waiver_release_quitclaim', label: 'Waiver/Release/Quitclaim'),
      (
        value: 'consent_authorization',
        label: 'Consent/Authorization (e.g. parental travel consent)',
      ),
      (
        value: 'certification_sworn_declaration',
        label: 'Certification/Sworn declaration',
      ),
      (
        value: 'promissory_note',
        label: 'Promissory note/Acknowledgment of debt',
      ),
      (value: 'notarial_will', label: 'Notarial will'),
      (value: 'other', label: 'Other (free text)'),
    ];

/// Localized display label for a [phDocumentTypes] wire [value].
String phDocumentTypeUiLabel(AppL10n l10n, String value) {
  switch (value) {
    case 'affidavit':
      return l10n.enpUpDocTypeAffidavit;
    case 'power_of_attorney':
      return l10n.enpUpDocTypePowerOfAttorney;
    case 'deed':
      return l10n.enpUpDocTypeDeed;
    case 'contract_agreement':
      return l10n.enpUpDocTypeContract;
    case 'mortgage_security':
      return l10n.enpUpDocTypeMortgage;
    case 'waiver_release_quitclaim':
      return l10n.enpUpDocTypeWaiver;
    case 'consent_authorization':
      return l10n.enpUpDocTypeConsent;
    case 'certification_sworn_declaration':
      return l10n.enpUpDocTypeCertification;
    case 'promissory_note':
      return l10n.enpUpDocTypePromissory;
    case 'notarial_will':
      return l10n.enpUpDocTypeNotarialWill;
    case 'other':
      return l10n.enpUpDocTypeOther;
    default:
      return value;
  }
}

/// The notarial acts a client upload may name (`AppointmentNotarizationTypeEnum`).
/// English [label] is the API wire string; UI uses [uploadNotarialActUiLabel].
const List<({String value, String label})> uploadNotarialActs =
    <({String value, String label})>[
      (value: 'acknowledgment', label: 'Acknowledgment'),
      (value: 'jurat', label: 'Jurat'),
      (value: 'oath_affirmation', label: 'Oath or affirmation'),
      (value: 'copy_certification', label: 'Copy certification'),
      (value: 'signature_witnessing', label: 'Signature witnessing'),
    ];

/// Localized display label for an [uploadNotarialActs] wire [value].
String uploadNotarialActUiLabel(AppL10n l10n, String value) {
  switch (value) {
    case 'acknowledgment':
      return l10n.enpUpActAcknowledgment;
    case 'jurat':
      return l10n.enpUpActJurat;
    case 'oath_affirmation':
      return l10n.enpUpActOathAffirmation;
    case 'copy_certification':
      return l10n.enpUpActCopyCertification;
    case 'signature_witnessing':
      return l10n.enpUpActSignatureWitnessing;
    default:
      return value;
  }
}

/// The most signers one document lists (`UPLOAD_SIGNER_COUNT_MAX`).
const int uploadSignerCountMax = 20;

/// The session modes the notary may start an upload in (`SESSION_MODE_OPTIONS`).
const List<String> uploadSessionModes = <String>[
  'remote',
  'in_person',
  'hybrid',
];

/// What the notary fills in for one attached document (web
/// `OnBehalfUploadDocumentDetailsStep`): its type, the act, the purpose and how many
/// people sign. The notary names each signer on the quote, as the web client upload does
/// (`signersPendingNotary`).
class UploadDocumentDraft {
  UploadDocumentDraft(this.file);

  final UploadedClientFile file;
  String? phType;
  String typeOther = '';
  String? act;
  String purpose = '';

  /// Whether the client signs. False tags them as the requester only.
  bool clientSigns = true;

  /// Everyone who signs, including the client when they sign.
  int signerCount = 1;

  /// Field-level problems keyed `type`, `typeOther`, `act`, `purpose`, `signers`.
  Map<String, String> validate({
    required String typeMessage,
    required String typeOtherMessage,
    required String actMessage,
    required String purposeMessage,
    required String signersMessage,
  }) {
    final Map<String, String> errors = <String, String>{};
    if (phType == null) {
      errors['type'] = typeMessage;
    } else if (phType == 'other' && typeOther.trim().isEmpty) {
      errors['typeOther'] = typeOtherMessage;
    }
    if (act == null) errors['act'] = actMessage;
    if (purpose.trim().isEmpty) errors['purpose'] = purposeMessage;
    if (signerCount < 1 || signerCount > uploadSignerCountMax) {
      errors['signers'] = signersMessage;
    }
    return errors;
  }

  String get typeLabel {
    if (phType == 'other') return typeOther.trim();
    for (final ({String value, String label}) t in phDocumentTypes) {
      if (t.value == phType) return t.label;
    }
    return '';
  }

  /// The `signingDetails` the server stores for this document (web
  /// `clientCountOnlySigningDetails`): only the client as party 0, the number of signers
  /// and `signersPendingNotary` while the notary still has to name them.
  Map<String, dynamic> signingDetails({
    required String clientName,
    required String sessionMode,
    required String appearance,
  }) {
    final List<String> parts = clientName
        .trim()
        .split(RegExp(r'\s+'))
        .where((String p) => p.isNotEmpty)
        .toList();
    final String first = parts.isEmpty ? '' : parts.first;
    final String last = parts.length < 2 ? '' : parts.sublist(1).join(' ');
    final int total = signerCount < 1 ? 1 : signerCount;
    final int partyCount = total + (clientSigns ? 0 : 1);
    return <String, dynamic>{
      'mode': 'live',
      'partyStructure': partyCount > 1 ? 'multiple' : 'individual',
      'principalCapacity': 'individual',
      'parties': <Map<String, dynamic>>[
        <String, dynamic>{
          'partyIndex': 0,
          'name': clientName.trim().isEmpty ? 'Client' : clientName.trim(),
          if (!clientSigns) 'requesterOnly': true,
          if (first.isNotEmpty && last.isNotEmpty) ...<String, dynamic>{
            'firstName': first,
            'middleName': null,
            'lastName': last,
            'suffix': null,
          },
          'email': null,
          'signingStatus': clientSigns ? 'to_sign' : null,
          'appearanceMode': sessionMode == 'hybrid' ? appearance : null,
          'principalCapacity': clientSigns ? 'individual' : null,
          'signedAt': null,
          'signedLocation': null,
        },
      ],
      'notarizationMode': sessionMode,
      'clientPartyCount': total,
      if (!clientSigns || total > 1) 'signersPendingNotary': true,
    };
  }

  /// One entry of `documents` in the create body (`CreateDocumentReviewUploadFileBase`).
  Map<String, dynamic> toPayload({
    required String clientName,
    required String sessionMode,
    required String appearance,
  }) => <String, dynamic>{
    'fileObjectId': file.fileObjectId,
    'displayName': file.displayName,
    'documentType': typeLabel,
    'phDocumentType': phType,
    if (phType == 'other') 'documentTypeOther': typeOther.trim(),
    'purposeOfNotarization': purpose.trim(),
    'notarizationType': act,
    'signingDetails': signingDetails(
      clientName: clientName,
      sessionMode: sessionMode,
      appearance: appearance,
    ),
  };
}

/// The seats a quote line starts with, from the document's signing details
/// (`sessionSeatsFromSigningDetails`): the notary plus every signer.
({int count, List<String> roles}) sessionSeats(UploadDocumentDraft draft) {
  final int others = draft.signerCount < 1 ? 1 : draft.signerCount;
  return (
    count: others + 1,
    roles: <String>['enp', ...List<String>.filled(others, 'principal')],
  );
}

/// The title the review gets when the notary leaves it blank.
String resolvedUploadTitle(
  String title,
  List<UploadDocumentDraft> drafts,
  AppL10n l10n,
) {
  final String trimmed = title.trim();
  if (trimmed.isNotEmpty) return trimmed;
  if (drafts.length == 1) {
    final String name = drafts.first.file.displayName;
    return name.isEmpty ? l10n.enpUpDocumentFallback : name;
  }
  return l10n.enpUpDocumentUploadTitle(drafts.length);
}

/// The review the quote sheet is built on, before the server has one (web
/// `buildDraftRequest`). It carries the fields the sheet reads.
Map<String, dynamic> buildDraftReview({
  required String enpUserId,
  required String enpName,
  required EnpClientOption client,
  required String title,
  required String note,
  required String sessionMode,
  required String appearance,
  required List<UploadDocumentDraft> drafts,
}) {
  final String now = DateTime.now().toUtc().toIso8601String();
  final List<Map<String, dynamic>> files = <Map<String, dynamic>>[
    for (final (int i, UploadDocumentDraft d) in drafts.indexed)
      () {
        final seats = sessionSeats(d);
        return <String, dynamic>{
          'fileObjectId': d.file.fileObjectId,
          'displayName': d.file.displayName,
          'documentType': d.typeLabel,
          'mimeType': d.file.mimeType,
          'sizeBytes': d.file.sizeBytes,
          'sortOrder': i,
          'notarizationType': d.act,
          'feePhp': null,
          'feeRemarks': null,
          'edstCount': 0,
          'edstStamps': <Object?>[],
          'signingMode': 'live',
          'expectedSessionSignerCount': seats.count,
          'sessionSignerRoles': seats.roles,
          'sessionSignerSlots': <Object?>[],
          'clientDocumentType': d.typeLabel,
          'purposeOfNotarization': d.purpose.trim(),
          'clientSigningMode': 'live',
          'clientSigningDetails': d.signingDetails(
            clientName: client.name,
            sessionMode: sessionMode,
            appearance: appearance,
          ),
          'createdAt': now,
        };
      }(),
  ];
  final first = drafts.isEmpty
      ? (count: 2, roles: <String>['enp', 'principal'])
      : sessionSeats(drafts.first);
  return <String, dynamic>{
    'id': 'draft',
    'clientId': client.id,
    'clientName': client.name,
    'clientEmail': client.email,
    'enpId': enpUserId,
    'enpName': enpName,
    'title': title,
    'note': note.isEmpty ? null : note,
    'notarizationType': drafts.isEmpty ? null : drafts.first.act,
    'sessionMode': sessionMode,
    'signingMode': 'live',
    'appointmentPurpose': 'notarization',
    'clientAppearanceMode': sessionMode == 'hybrid' ? appearance : null,
    'status': 'pending',
    'proposedSlots': <Object?>[],
    'clientTimeDecision': 'no_client_time',
    'initiatedBy': 'enp',
    'expectedSessionSignerCount': first.count,
    'sessionSignerRoles': first.roles,
    'sessionSignerSlots': <Object?>[],
    'files': files,
    'createdAt': now,
    'updatedAt': now,
  };
}

/// The `POST /document-review-requests/enp/upload-with-quote` body: the quote sheet's own
/// body plus the client, the title, the session mode and one `documents` entry per file
/// (web `CreateEnpInitiatedDocumentReviewSchema`).
Map<String, dynamic> buildUploadWithQuoteBody({
  required Map<String, dynamic> quote,
  required EnpClientOption client,
  required String title,
  required String note,
  required String sessionMode,
  required String appearance,
  required List<UploadDocumentDraft> drafts,
}) => <String, dynamic>{
  ...quote,
  'clientUserId': client.id,
  if (client.email.isNotEmpty) 'clientEmail': client.email,
  'title': title,
  if (note.isNotEmpty) 'note': note,
  'sessionMode': sessionMode,
  if (sessionMode == 'hybrid') 'clientAppearanceMode': appearance,
  'documents': <Map<String, dynamic>>[
    for (final UploadDocumentDraft d in drafts)
      d.toPayload(
        clientName: client.name,
        sessionMode: sessionMode,
        appearance: appearance,
      ),
  ],
};
