/// The notarial book's rows and the rules the web registry applies to them
/// (`features/registry/lib/*`): which monthly book an act belongs to, how rows are sorted
/// and searched, what the SC sync pill says, and the CSV the book exports.
library;

import 'package:mobile/core/l10n/l10n.dart';

/// The Philippine Standard Time offset. Fixed UTC+8, no daylight saving.
const Duration manilaOffset = Duration(hours: 8);

/// English fallbacks for PDF / CSV export (legal register stays English).
const String enbPartiesInPhilippines = 'All parties are within the Philippines';
const String enbAddressMissing = 'Address not on file';
const String enbIdTypeMissing = 'ID type not recorded';

String enbPartiesInPh(AppL10n l10n) => l10n.enpNbPartiesInPh;
String enbAddressMissingLabel(AppL10n l10n) => l10n.enpNbAddressMissing;
String enbIdTypeMissingLabel(AppL10n l10n) => l10n.enpNbIdTypeMissing;

/// The book sync state of an act (web `SCSyncStatus`).
enum EnbSync { synced, pending, failed, notStarted }

/// A signer's e-signature captured during the live session (Rule 4).
class EnbSignature {
  const EnbSignature({
    required this.signerName,
    required this.signerRole,
    required this.signedAt,
    this.image,
  });

  factory EnbSignature.fromJson(Map<String, dynamic> json) => EnbSignature(
    signerName: _str(json['signerName']) ?? '',
    signerRole: _str(json['signerRole']) ?? 'principal',
    signedAt: _str(json['signedAt']) ?? '',
    image: _str(json['signatureImageData']),
  );

  final String signerName;
  final String signerRole;
  final String signedAt;

  /// A `data:image/...;base64,` URL, when one was captured.
  final String? image;
}

/// A checkbox acknowledgement a party confirmed before notarization.
class EnbAttestation {
  const EnbAttestation({
    required this.role,
    required this.signerName,
    required this.confirmedAt,
    required this.text,
  });

  factory EnbAttestation.fromJson(Map<String, dynamic> json) => EnbAttestation(
    role: _str(json['role']) ?? 'principal',
    signerName: _str(json['signerName']) ?? '',
    confirmedAt: _str(json['confirmedAt']) ?? '',
    text: _str(json['acknowledgmentText']) ?? '',
  );

  final String role;
  final String signerName;
  final String confirmedAt;
  final String text;
}

/// A principal or witness on an act.
class EnbParty {
  const EnbParty({required this.name, required this.role, this.address});

  factory EnbParty.fromJson(Map<String, dynamic> json) {
    final Object? raw = json['address'];
    String? address;
    if (raw is Map) {
      address = <Object?>[
        raw['homeStreet'],
        raw['barangay'],
        raw['cityProvince'],
      ].map(_str).whereType<String>().join(', ');
      if (address.isEmpty) address = null;
    }
    return EnbParty(
      name: _str(json['name']) ?? '',
      role: _str(json['role']) ?? '',
      address: address,
    );
  }

  final String name;
  final String role;
  final String? address;
}

/// Identity evidence the KYC check recorded for one party.
class EnbIdEvidence {
  const EnbIdEvidence({
    required this.name,
    required this.role,
    this.idType,
    this.idNumber,
  });

  factory EnbIdEvidence.fromJson(Map<String, dynamic> json) => EnbIdEvidence(
    name: _str(json['name']) ?? '',
    role: _str(json['role']) ?? 'principal',
    idType: _str(json['governmentIdType']),
    idNumber: _str(json['governmentIdNumber']),
  );

  final String name;
  final String role;
  final String? idType;
  final String? idNumber;
}

/// An inspect / copy / certified-true-copy request linked to an entry.
class EnbAccessRequest {
  const EnbAccessRequest({
    required this.id,
    required this.requesterName,
    required this.requestType,
    required this.certifiedTrueCopy,
    required this.outcome,
    required this.lawfulPurpose,
    required this.requestedAt,
    this.registryActId,
    this.refusalReason,
  });

  factory EnbAccessRequest.fromJson(Map<String, dynamic> json) =>
      EnbAccessRequest(
        id: _str(json['id']) ?? '',
        requesterName: _str(json['requesterName']) ?? '',
        requestType: _str(json['requestType']) ?? 'inspect',
        certifiedTrueCopy: json['certifiedTrueCopy'] == true,
        outcome: _str(json['outcome']) ?? 'pending',
        lawfulPurpose: _str(json['lawfulPurpose']) ?? '',
        requestedAt: _str(json['requestedAt']) ?? '',
        registryActId: _str(json['registryActId']),
        refusalReason: _str(json['refusalReason']),
      );

  final String id;
  final String requesterName;
  final String requestType;
  final bool certifiedTrueCopy;
  final String outcome;
  final String lawfulPurpose;
  final String requestedAt;
  final String? registryActId;
  final String? refusalReason;
}

/// One entry of the notarial book: the API's `RegistryAct`, mapped the way the web's
/// `mapApiRegistryActToRow` does.
class EnbAct {
  const EnbAct({
    required this.id,
    required this.actNumber,
    required this.entryNumber,
    required this.completionStatus,
    required this.title,
    required this.actType,
    required this.executedAt,
    required this.scStatus,
    required this.scExternalRef,
    required this.parties,
    required this.storageStatus,
    required this.storageDaysRemaining,
    this.incompleteReason,
    this.incompleteCircumstances,
    this.voidRequestReason,
    this.voidRequestedAt,
    this.voidRequestAttachmentFileId,
    this.voidReason,
    this.documentUrl,
    this.documentFileObjectId,
    this.projectUuid,
    this.documentCode,
    this.documentPassword,
    this.qsignVerificationCode,
    this.qsignRevisionNumber = 0,
    this.scRejectionReason,
    this.scEnvironment,
    this.appointmentStatus,
    this.appointmentCancelReason,
    this.appointmentPurpose,
    this.purposeOfNotarization,
    this.sessionMode,
    this.signingMode,
    this.bookNo,
    this.pageNo,
    this.feePhp,
    this.edstAmountPhp,
    this.feeRemarks,
    this.notarizationLocation,
    this.appointmentLocation,
    this.partySigningLocations = const <String>[],
    this.signatures = const <EnbSignature>[],
    this.attestations = const <EnbAttestation>[],
    this.idEvidence = const <EnbIdEvidence>[],
    this.accessRequests = const <EnbAccessRequest>[],
    this.storageExpiresAt,
  });

  factory EnbAct.fromJson(Map<String, dynamic> json) {
    List<Map<String, dynamic>> maps(Object? v) => v is List
        ? v
              .whereType<Map<dynamic, dynamic>>()
              .map((Map<dynamic, dynamic> e) => Map<String, dynamic>.from(e))
              .toList()
        : <Map<String, dynamic>>[];
    return EnbAct(
      id: _str(json['id']) ?? '',
      actNumber: _str(json['actNumber']) ?? '',
      entryNumber: _str(json['entryNumber']),
      completionStatus: _str(json['completionStatus']) ?? 'completed',
      incompleteReason: _str(json['incompleteReason']),
      incompleteCircumstances: _str(json['incompleteCircumstances']),
      voidRequestReason: _str(json['voidRequestReason']),
      voidRequestedAt: _str(json['voidRequestedAt']),
      voidRequestAttachmentFileId: _str(json['voidRequestAttachmentFileId']),
      voidReason: _str(json['voidReason']),
      actType: _str(json['actType']) ?? 'other',
      title: _str(json['title']) ?? '',
      parties: maps(json['parties']).map(EnbParty.fromJson).toList(),
      executedAt: _str(json['executedAt']) ?? '',
      documentUrl: _str(json['documentUrl']),
      documentFileObjectId: _str(json['documentFileObjectId']),
      projectUuid: _str(json['doconchainProjectUuid']),
      documentCode: _str(json['doconchainDocumentCode']),
      documentPassword: _str(json['documentPassword']),
      qsignVerificationCode: _str(json['qsignVerificationCode']),
      qsignRevisionNumber: (json['qsignRevisionNumber'] as num?)?.toInt() ?? 0,
      scStatus: _str(json['scStatus']) ?? 'draft',
      scRejectionReason: _str(json['scRejectionReason']),
      scExternalRef: _str(json['scExternalRef']),
      scEnvironment: _str(json['scEnvironment']),
      appointmentStatus: _str(json['appointmentStatus']),
      appointmentCancelReason: _str(json['appointmentCancelReason']),
      appointmentPurpose: _str(json['appointmentPurpose']),
      purposeOfNotarization: _str(json['purposeOfNotarization']),
      sessionMode: _str(json['sessionMode']),
      signingMode: _str(json['signingMode']),
      bookNo: _str(json['bookNo']),
      pageNo: _str(json['pageNo']),
      feePhp: (json['feePhp'] as num?)?.toInt(),
      edstAmountPhp: (json['edstAmountPhp'] as num?)?.toDouble(),
      feeRemarks: _str(json['feeRemarks']),
      notarizationLocation: _str(json['notarizationLocation']),
      appointmentLocation: _str(json['appointmentLocation']),
      partySigningLocations: json['partySigningLocations'] is List
          ? (json['partySigningLocations'] as List<dynamic>)
                .map(_str)
                .whereType<String>()
                .toList()
          : const <String>[],
      signatures: maps(
        json['principalEnbSignatures'],
      ).map(EnbSignature.fromJson).toList(),
      attestations: maps(
        json['ienNotarialAttestations'],
      ).map(EnbAttestation.fromJson).toList(),
      idEvidence: maps(
        json['partyIdentityEvidence'],
      ).map(EnbIdEvidence.fromJson).toList(),
      accessRequests: maps(
        json['enbAccessRequests'],
      ).map(EnbAccessRequest.fromJson).toList(),
      storageExpiresAt: _str(json['storageExpiresAt']),
      storageStatus: _str(json['storageStatus']) ?? 'active',
      storageDaysRemaining:
          (json['storageDaysRemaining'] as num?)?.toInt() ?? 90,
    );
  }

  final String id;
  final String actNumber;
  final String? entryNumber;

  /// `completed`, `incomplete` or `void`.
  final String completionStatus;
  final String? incompleteReason;
  final String? incompleteCircumstances;
  final String? voidRequestReason;
  final String? voidRequestedAt;
  final String? voidRequestAttachmentFileId;
  final String? voidReason;
  final String actType;
  final String title;
  final List<EnbParty> parties;
  final String executedAt;
  final String? documentUrl;
  final String? documentFileObjectId;
  final String? projectUuid;
  final String? documentCode;
  final String? documentPassword;
  final String? qsignVerificationCode;
  final int qsignRevisionNumber;
  final String scStatus;
  final String? scRejectionReason;
  final String? scExternalRef;
  final String? scEnvironment;
  final String? appointmentStatus;
  final String? appointmentCancelReason;
  final String? appointmentPurpose;
  final String? purposeOfNotarization;
  final String? sessionMode;
  final String? signingMode;
  final String? bookNo;
  final String? pageNo;
  final int? feePhp;
  final double? edstAmountPhp;
  final String? feeRemarks;
  final String? notarizationLocation;
  final String? appointmentLocation;
  final List<String> partySigningLocations;
  final List<EnbSignature> signatures;
  final List<EnbAttestation> attestations;
  final List<EnbIdEvidence> idEvidence;
  final List<EnbAccessRequest> accessRequests;
  final String? storageExpiresAt;
  final String storageStatus;
  final int storageDaysRemaining;

  bool get isVoid => completionStatus == 'void';
  bool get isIncomplete => completionStatus == 'incomplete';
  bool get isCompleted => completionStatus == 'completed';
  bool get isCancelled => appointmentStatus == 'cancelled';
  bool get isPreSigned => signingMode == 'pre_signed';
  bool get storageExpired => storageStatus == 'expired';

  /// A void request from the client that the ENP has not acted on yet.
  bool get hasPendingVoidRequest =>
      isCompleted &&
      (voidRequestReason?.trim().isNotEmpty ?? false) &&
      voidRequestedAt != null;

  /// `NRID` and `NRN`, split from `scExternalRef` ("NRID|NRN", or a bare NRID).
  ({String nrid, String nrn}) get scRefs {
    final String raw = scExternalRef?.trim() ?? '';
    if (raw.isEmpty) return (nrid: '—', nrn: '—');
    if (raw.contains('|')) {
      final List<String> parts = raw.split('|');
      final String nrid = parts.first.trim();
      final String nrn = parts.length > 1 ? parts[1].trim() : '';
      return (nrid: nrid.isEmpty ? '—' : nrid, nrn: nrn.isEmpty ? '—' : nrn);
    }
    if (raw.startsWith('mock_sc_')) return (nrid: '—', nrn: '—');
    return (nrid: raw, nrn: '—');
  }

  String get nrid => scRefs.nrid;

  /// True when the Supreme Court has returned a live NRID (not a stub).
  bool get hasLiveNrid => nrid != '—' && !nrid.startsWith('NRID-STUB-');

  EnbSync get sync {
    if (hasLiveNrid) return EnbSync.synced;
    switch (scStatus) {
      case 'synced':
      case 'approved':
        return EnbSync.synced;
      case 'sync_failed':
      case 'rejected':
        return EnbSync.failed;
      case 'draft':
        return EnbSync.notStarted;
      default:
        return EnbSync.pending;
    }
  }

  /// Pending or not started: counted by "Pending SC sync" (web KPI / bulk pending).
  bool get needsSync => sync == EnbSync.pending || sync == EnbSync.notStarted;

  /// Pending, not started, or failed: Sync / Bulk SC sync retries these (N-03 / ENP-005).
  /// Web per-row [ScSyncButton] retries failed; mobile Sync must include them too.
  bool get needsSyncOrRetry => needsSync || sync == EnbSync.failed;

  /// List/detail title: prefer a real document name; never show a raw file/object id.
  /// Falls back to act number (web `registryNo`) then the SC entry number.
  String get displayTitle {
    final String raw = title.trim();
    if (raw.isNotEmpty && !_looksLikeRawFileId(raw)) return raw;
    final String act = actNumber.trim();
    if (act.isNotEmpty) return act;
    final String entry = entryNo.trim();
    if (entry.isNotEmpty) return entry;
    return raw;
  }

  static bool _looksLikeRawFileId(String value) {
    final String v = value.replaceAll(RegExp(r'[\s\-_]'), '');
    if (v.length < 20) return false;
    return RegExp(r'^[0-9a-fA-F]+$').hasMatch(v);
  }

  /// The backend's stand-in so older clients do not disable sync on incomplete rows.
  static const String _noPdfSentinel = 'incomplete-enb-no-notarized-pdf';

  String get realDocumentUrl {
    final String raw = documentUrl?.trim() ?? '';
    return raw == _noPdfSentinel ? '' : raw;
  }

  /// The notarized PDF is not yet linked. Incomplete acts never have one by design.
  bool get pdfUploadPending => !isIncomplete && realDocumentUrl.isEmpty;

  /// Sync is possible: not expired, and a completed act has its notarized file linked.
  bool get canSync {
    if (sync == EnbSync.synced || storageExpired) return false;
    final bool needsPdf =
        isCompleted && pdfUploadPending && documentFileObjectId == null;
    return !needsPdf;
  }

  /// Why [canSync] is false, for the tooltip-equivalent line under the button.
  String? get syncBlockedKey {
    if (sync == EnbSync.synced) return null;
    if (storageExpired) return 'storageExpired';
    if (isCompleted && pdfUploadPending && documentFileObjectId == null) {
      return 'needsPdf';
    }
    return null;
  }

  bool get canMarkVoid => isCompleted;

  bool get hasNotarizedDocument =>
      isCompleted &&
      ((documentFileObjectId?.trim().isNotEmpty ?? false) ||
          realDocumentUrl.isNotEmpty);

  /// View/Download of the sealed PDF (web `registryActCanOpenNotarizedPdf`).
  bool get canOpenPdf {
    final bool has =
        (documentFileObjectId?.trim().isNotEmpty ?? false) ||
        realDocumentUrl.isNotEmpty;
    if (!has) return false;
    return hasNotarizedDocument || !isCancelled;
  }

  List<EnbParty> get principals => parties
      .where(
        (EnbParty p) => !_has(p.role, 'notary') && !_has(p.role, 'witness'),
      )
      .toList();

  List<EnbParty> get witnesses =>
      parties.where((EnbParty p) => _has(p.role, 'witness')).toList();

  /// The Doc. number: the running count for the year, from `ACT-YYYY-NNN`.
  String get docNo => parseDocNo(actNumber);

  /// The SC entry number, `doc-page-month-year` (web `formatEnbEntryNumber`).
  String get entryNo => formatEntryNumber(
    actNumber: actNumber,
    pageNo: pageNo,
    executedAt: executedAt,
  );

  /// "Doc 42 · Page 3 · Book 1".
  String bookLine({
    required String doc,
    required String page,
    required String book,
  }) {
    final List<String> parts = <String>['$doc $docNo'];
    if (pageNo?.trim().isNotEmpty ?? false) {
      parts.add('$page ${pageNo!.trim()}');
    }
    if (bookNo?.trim().isNotEmpty ?? false) {
      parts.add('$book ${bookNo!.trim()}');
    }
    return parts.join(' · ');
  }

  /// Where the parties were: lobby geolocation, then the appointment's place, then what
  /// the client entered per signer, then the book's own statement.
  String get location => notarizationLocation?.trim().isNotEmpty ?? false
      ? notarizationLocation!.trim()
      : appointmentLocation?.trim().isNotEmpty ?? false
      ? appointmentLocation!.trim()
      : _joinedPlaces(partySigningLocations) ?? enbPartiesInPhilippines;

  /// The monthly book (Manila time) this act belongs to.
  String? get bookKey => bookKeyOf(executedAt);

  /// The Manila calendar day, `YYYY-MM-DD`.
  String get dayKey => manilaDayKey(executedAt);

  /// The fee as the screen shows it: peso amount, a waived fee with eDST, or a dash.
  String get feeLabel => formatFee(feePhp, edstAmountPhp);

  EnbParty? get firstPrincipal {
    final List<EnbParty> p = principals;
    return p.isEmpty ? null : p.first;
  }
}

String? _str(Object? v) {
  if (v is! String) return null;
  final String t = v.trim();
  return t.isEmpty ? null : t;
}

bool _has(String value, String word) =>
    RegExp('\\b$word\\b', caseSensitive: false).hasMatch(value);

String? _joinedPlaces(List<String> places) {
  final Set<String> seen = <String>{};
  final List<String> kept = <String>[];
  for (final String raw in places) {
    final String p = raw.trim();
    if (p.isEmpty || !seen.add(p)) continue;
    kept.add(p);
  }
  return kept.isEmpty ? null : kept.join('; ');
}

/// The document number of `ACT-2026-042` is 42; a non-numeric tail reads as-is.
String parseDocNo(String actNumber) {
  final String t = actNumber.trim();
  final int? n = int.tryParse(t.split('-').last);
  if (n != null) return '$n';
  return t.isEmpty ? '1' : t;
}

DateTime? _parse(String iso) => DateTime.tryParse(iso);

/// `YYYY-MM` of an instant in Manila time, or null when it is not a date.
String? bookKeyOf(String executedAt) {
  final DateTime? d = _parse(executedAt);
  return d == null ? null : manilaBookKey(d);
}

String manilaBookKey(DateTime d) {
  final DateTime m = d.toUtc().add(manilaOffset);
  return '${m.year}-${m.month.toString().padLeft(2, '0')}';
}

/// The Manila calendar day of an instant, `YYYY-MM-DD` ('' when it is not a date).
String manilaDayKey(String iso) {
  final DateTime? d = _parse(iso);
  if (d == null) return iso.length >= 10 ? iso.substring(0, 10) : '';
  final DateTime m = d.toUtc().add(manilaOffset);
  return '${m.year}-${m.month.toString().padLeft(2, '0')}-'
      '${m.day.toString().padLeft(2, '0')}';
}

/// The current monthly book key in Manila time.
String currentBookKey([DateTime? now]) => manilaBookKey(now ?? DateTime.now());

/// Moves a `YYYY-MM` key by [delta] months.
String shiftBookKey(String key, int delta) {
  final List<String> parts = key.split('-');
  int year = int.tryParse(parts.first) ?? 0;
  int month = int.tryParse(parts.length > 1 ? parts[1] : '') ?? 0;
  if (year == 0 || month == 0) return key;
  month += delta;
  while (month > 12) {
    month -= 12;
    year += 1;
  }
  while (month < 1) {
    month += 12;
    year -= 1;
  }
  return '$year-${month.toString().padLeft(2, '0')}';
}

/// English month names for PDF / CSV / non-UI export paths.
const List<String> monthNames = <String>[
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/// English short month names for PDF / CSV / non-UI export paths.
const List<String> monthShort = <String>[
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

List<String> monthNamesOf(AppL10n l10n) => <String>[
  l10n.enpNbMonthFullJanuary,
  l10n.enpNbMonthFullFebruary,
  l10n.enpNbMonthFullMarch,
  l10n.enpNbMonthFullApril,
  l10n.enpNbMonthFullMay,
  l10n.enpNbMonthFullJune,
  l10n.enpNbMonthFullJuly,
  l10n.enpNbMonthFullAugust,
  l10n.enpNbMonthFullSeptember,
  l10n.enpNbMonthFullOctober,
  l10n.enpNbMonthFullNovember,
  l10n.enpNbMonthFullDecember,
];

List<String> monthShortOf(AppL10n l10n) => <String>[
  l10n.enpNbMonthShortJan,
  l10n.enpNbMonthShortFeb,
  l10n.enpNbMonthShortMar,
  l10n.enpNbMonthShortApr,
  l10n.enpNbMonthShortMay,
  l10n.enpNbMonthShortJun,
  l10n.enpNbMonthShortJul,
  l10n.enpNbMonthShortAug,
  l10n.enpNbMonthShortSep,
  l10n.enpNbMonthShortOct,
  l10n.enpNbMonthShortNov,
  l10n.enpNbMonthShortDec,
];

/// "December 2026". Pass [l10n] for UI; omit for English export.
String bookMonthLabel(String key, [AppL10n? l10n]) {
  final List<String> p = key.split('-');
  final int? m = p.length > 1 ? int.tryParse(p[1]) : null;
  if (m == null || m < 1 || m > 12) return key;
  final List<String> names = l10n == null ? monthNames : monthNamesOf(l10n);
  return '${names[m - 1]} ${p.first}';
}

/// The last day an ENP may submit [key]'s book: the 10th of the next month, as a
/// Manila date.
DateTime submissionDeadline(String key) {
  final String next = shiftBookKey(key, 1);
  final List<String> p = next.split('-');
  return DateTime.utc(int.parse(p[0]), int.parse(p[1]), 10);
}

/// The start of the deadline's day expressed as today's Manila date.
DateTime manilaToday([DateTime? now]) {
  final DateTime m = (now ?? DateTime.now()).toUtc().add(manilaOffset);
  return DateTime.utc(m.year, m.month, m.day);
}

/// Whole days from [now] (Manila) to the deadline of [key]; negative when overdue.
int daysToDeadline(String key, [DateTime? now]) =>
    submissionDeadline(key).difference(manilaToday(now)).inDays;

/// "10 Jan 2027". Pass [l10n] for UI; omit for English export.
String formatDeadline(DateTime d, [AppL10n? l10n]) {
  final List<String> short = l10n == null ? monthShort : monthShortOf(l10n);
  return '${d.day} ${short[d.month - 1]} ${d.year}';
}

/// "Nov 14, 2026, 09:05 AM" in Manila time. The input is returned when it is no date.
/// Pass [l10n] for UI; omit for English export.
String formatManilaDateTime(String iso, [AppL10n? l10n]) {
  final DateTime? d = _parse(iso);
  if (d == null) return iso;
  final DateTime m = d.toUtc().add(manilaOffset);
  final int h12 = m.hour % 12 == 0 ? 12 : m.hour % 12;
  final List<String> short = l10n == null ? monthShort : monthShortOf(l10n);
  return '${short[m.month - 1]} ${m.day.toString().padLeft(2, '0')}, '
      '${m.year}, ${h12.toString().padLeft(2, '0')}:'
      '${m.minute.toString().padLeft(2, '0')} ${m.hour < 12 ? 'AM' : 'PM'}';
}

/// "Nov 14, 2026" in Manila time. Pass [l10n] for UI; omit for English export.
String formatManilaDate(String iso, [AppL10n? l10n]) {
  final DateTime? d = _parse(iso);
  if (d == null) return iso;
  final DateTime m = d.toUtc().add(manilaOffset);
  final List<String> short = l10n == null ? monthShort : monthShortOf(l10n);
  return '${short[m.month - 1]} ${m.day.toString().padLeft(2, '0')}, ${m.year}';
}

/// "16 DEC" for a `YYYY-MM-DD` day key. Pass [l10n] for UI; omit for English export.
String dayHeading(String dayKey, [AppL10n? l10n]) {
  final List<String> p = dayKey.split('-');
  if (p.length < 3) return dayKey;
  final int? m = int.tryParse(p[1]);
  final int? d = int.tryParse(p[2]);
  if (m == null || d == null || m < 1 || m > 12) return dayKey;
  final List<String> short = l10n == null ? monthShort : monthShortOf(l10n);
  return '$d ${short[m - 1].toUpperCase()}';
}

/// `doc-page-month-year` ("1-001-04-2026"); an act number already in that shape is kept.
String formatEntryNumber({
  required String actNumber,
  required String? pageNo,
  required String executedAt,
}) {
  final String trimmed = actNumber.trim();
  if (RegExp(r'^\d+-\d{3}-\d{2}-\d{4}$').hasMatch(trimmed)) return trimmed;
  final DateTime? d = _parse(executedAt);
  if (d == null) return trimmed.isEmpty ? '—' : trimmed;
  final DateTime m = d.toUtc().add(manilaOffset);
  final String month = m.month.toString().padLeft(2, '0');
  final String digits = (pageNo?.trim() ?? '').replaceAll(RegExp(r'\D'), '');
  final int? n = int.tryParse(digits);
  final String page = n != null && n > 0
      ? n.toString().padLeft(3, '0')
      : (digits.isEmpty ? '001' : digits.padLeft(3, '0'));
  final String tail = page.length > 3 ? page.substring(page.length - 3) : page;
  return '${parseDocNo(trimmed)}-$tail-$month-${m.year}';
}

/// "₱1,500", or the web's wording for a waived fee, or "—" when there is no quote.
String formatFee(int? feePhp, double? edstPhp) {
  if (feePhp == null) return '—';
  if (feePhp > 0) return '₱${_grouped(feePhp.toDouble(), decimals: 0)}';
  if (feePhp < 0) return '—';
  if (edstPhp != null && edstPhp > 0) {
    return 'PHP 0.00 + PHP ${_grouped(edstPhp)} EDST';
  }
  return 'PHP 0.00';
}

String _grouped(double amount, {int decimals = 2}) {
  final List<String> p = amount.abs().toStringAsFixed(decimals).split('.');
  final String whole = p.first.replaceAllMapped(
    RegExp(r'\B(?=(\d{3})+(?!\d))'),
    (Match _) => ',',
  );
  return decimals == 0 ? whole : '$whole.${p.last}';
}

/// The act type as the SC register's notarial-act column names it.
/// Pass [l10n] for UI; omit for English PDF / CSV export.
String scActLabel(String actType, [AppL10n? l10n]) {
  if (l10n == null) {
    return switch (actType) {
      'jurat' || 'affidavit' => 'Jurat',
      'oath' => 'Affirmation or Oath',
      'certification' => 'Copy Certification',
      _ => 'Acknowledgment',
    };
  }
  return switch (actType) {
    'jurat' || 'affidavit' => l10n.enpNbScActJurat,
    'oath' => l10n.enpNbScActAffirmation,
    'certification' => l10n.enpNbScActCopyCert,
    _ => l10n.enpNbScActAcknowledgment,
  };
}

/// The act types the incomplete-act form offers. Pass [l10n] for UI labels.
Map<String, String> actTypeLabels(AppL10n l10n) => <String, String>{
  'deed_of_sale': l10n.enpNbActTypeDeedOfSale,
  'affidavit': l10n.enpNbActTypeAffidavit,
  'special_power_of_attorney': l10n.enpNbActTypeSpecialPowerOfAttorney,
  'general_power_of_attorney': l10n.enpNbActTypeGeneralPowerOfAttorney,
  'acknowledgment': l10n.enpNbActTypeAcknowledgment,
  'jurat': l10n.enpNbActTypeJurat,
  'oath': l10n.enpNbActTypeOath,
  'certification': l10n.enpNbActTypeCopyCertification,
  'protest': l10n.enpNbActTypeProtest,
  'deposition': l10n.enpNbActTypeDeposition,
  'other': l10n.enpNbActTypeOther,
};

/// IEN, REN or Hybrid. Pass [l10n] for UI; omit for English PDF / CSV export.
String notarizationMode(String? sessionMode, [AppL10n? l10n]) {
  if (l10n == null) {
    return switch (sessionMode) {
      'in_person' => 'IEN',
      'hybrid' => 'Hybrid',
      _ => 'REN',
    };
  }
  return switch (sessionMode) {
    'in_person' => l10n.enpNbModeIen,
    'hybrid' => l10n.enpNbModeHybrid,
    _ => l10n.enpNbModeRen,
  };
}

/// How the book orders rows.
enum EnbSort { book, newest }

int _pageNo(String? v) {
  final int? n = int.tryParse((v ?? '').replaceAll(RegExp(r'\D'), ''));
  return n != null && n > 0 ? n : 0;
}

int _docNo(EnbAct a) =>
    int.tryParse(a.docNo.replaceAll(RegExp(r'\D'), '')) ?? 0;

/// Newest monthly book, then highest page, then highest doc no, then latest seal time.
int compareByBookOrder(EnbAct a, EnbAct b) {
  final String? ka = a.bookKey;
  final String? kb = b.bookKey;
  if (ka != null && kb != null && ka != kb) return kb.compareTo(ka);
  final int page = _pageNo(b.pageNo) - _pageNo(a.pageNo);
  if (page != 0) return page;
  final int doc = _docNo(b) - _docNo(a);
  if (doc != 0) return doc;
  return (_parse(b.executedAt)?.millisecondsSinceEpoch ?? 0) -
      (_parse(a.executedAt)?.millisecondsSinceEpoch ?? 0);
}

/// Newest calendar day first, then the book order within that day.
int compareByNewest(EnbAct a, EnbAct b) {
  final String da = a.dayKey;
  final String db = b.dayKey;
  if (da.isNotEmpty && db.isNotEmpty && da != db) return db.compareTo(da);
  return compareByBookOrder(a, b);
}

/// Doc no., entry no., book, page, title, NRID, project UUID or a principal's name.
bool actMatchesSearch(EnbAct a, String query) {
  final String q = query.trim().toLowerCase();
  if (q.isEmpty) return true;
  bool has(String? v) => v != null && v.toLowerCase().contains(q);
  return has(a.docNo) ||
      has(a.actNumber) ||
      has(a.entryNumber) ||
      has(a.entryNo) ||
      has(a.bookNo) ||
      has(a.pageNo) ||
      has(a.title) ||
      has(a.nrid) ||
      has(a.projectUuid) ||
      a.principals.any((EnbParty p) => has(p.name));
}

/// What the filter sheet holds.
class EnbFilter {
  const EnbFilter({this.actType, this.sort = EnbSort.book});

  /// Null = all act types.
  final String? actType;
  final EnbSort sort;

  int get activeCount =>
      (actType != null ? 1 : 0) + (sort != EnbSort.book ? 1 : 0);

  EnbFilter copyWith({
    String? actType,
    bool clearActType = false,
    EnbSort? sort,
  }) => EnbFilter(
    actType: clearActType ? null : (actType ?? this.actType),
    sort: sort ?? this.sort,
  );
}

/// The acts of one monthly book ([bookKey] null = every book), filtered, searched and
/// sorted exactly as the web page does.
List<EnbAct> visibleActs(
  List<EnbAct> all, {
  required String? bookKey,
  required String query,
  required EnbFilter filter,
}) {
  final List<EnbAct> out =
      all.where((EnbAct a) {
        if (filter.actType != null && a.actType != filter.actType) return false;
        if (bookKey != null && a.bookKey != bookKey) return false;
        return actMatchesSearch(a, query);
      }).toList()..sort(
        filter.sort == EnbSort.book ? compareByBookOrder : compareByNewest,
      );
  return out;
}

/// Groups already-sorted rows by Manila calendar day, keeping their order.
List<({String day, List<EnbAct> acts})> groupByDay(List<EnbAct> acts) {
  final List<({String day, List<EnbAct> acts})> groups =
      <({String day, List<EnbAct> acts})>[];
  for (final EnbAct a in acts) {
    if (groups.isNotEmpty && groups.last.day == a.dayKey) {
      groups.last.acts.add(a);
    } else {
      groups.add((day: a.dayKey, acts: <EnbAct>[a]));
    }
  }
  return groups;
}

/// The numbers of the KPI card for one monthly book.
class EnbCounts {
  const EnbCounts({
    required this.total,
    required this.pendingSync,
    required this.incomplete,
    required this.voided,
  });

  factory EnbCounts.of(List<EnbAct> acts) => EnbCounts(
    total: acts.length,
    pendingSync: acts.where((EnbAct a) => a.needsSync).length,
    incomplete: acts.where((EnbAct a) => a.isIncomplete).length,
    voided: acts.where((EnbAct a) => a.isVoid).length,
  );

  final int total;
  final int pendingSync;
  final int incomplete;
  final int voided;
}

/// One line of competent evidence of identity: "Philippine National ID, No. CRN-1".
/// Pass [l10n] for UI missing-ID fallback; omit for English PDF / CSV export.
String idEvidenceLine(
  List<EnbIdEvidence> evidence,
  String name,
  String role,
  List<String> partyNames, [
  AppL10n? l10n,
]) {
  final EnbIdEvidence? match = _matchEvidence(evidence, name, role, partyNames);
  final String type =
      match?.idType ??
      (l10n == null ? enbIdTypeMissing : enbIdTypeMissingLabel(l10n));
  final String? number = match?.idNumber;
  return number == null ? type : '$type, No. $number';
}

String _norm(String v) => v
    .toLowerCase()
    .replaceAll(RegExp(r'[^a-z0-9\s]'), ' ')
    .replaceAll(RegExp(r'\s+'), ' ')
    .trim();

String _firstLast(String v) {
  final List<String> w = _norm(
    v,
  ).split(' ').where((String s) => s.isNotEmpty).toList();
  return w.length <= 2 ? w.join(' ') : '${w.first} ${w.last}';
}

/// The same matching the web resolver uses: exact name, normalised name, first + last
/// name when unambiguous, then the only record for the only party. Anything ambiguous
/// returns null rather than borrow another party's ID.
EnbIdEvidence? _matchEvidence(
  List<EnbIdEvidence> evidence,
  String name,
  String role,
  List<String> partyNames,
) {
  final List<EnbIdEvidence> rows = evidence
      .where((EnbIdEvidence e) => e.role == role)
      .toList();
  if (rows.isEmpty) return null;

  EnbIdEvidence? agreed(List<EnbIdEvidence> m) {
    if (m.isEmpty) return null;
    final EnbIdEvidence f = m.first;
    return m.every(
          (EnbIdEvidence e) => e.idType == f.idType && e.idNumber == f.idNumber,
        )
        ? f
        : null;
  }

  bool exact(String a, String b) =>
      a.trim().toLowerCase() == b.trim().toLowerCase();

  final List<EnbIdEvidence> byExact = rows
      .where((EnbIdEvidence e) => exact(e.name, name))
      .toList();
  if (byExact.isNotEmpty) return agreed(byExact);

  final String key = _norm(name);
  final List<EnbIdEvidence> byNorm = rows
      .where((EnbIdEvidence e) => _norm(e.name) == key)
      .toList();
  if (byNorm.isNotEmpty) return agreed(byNorm);

  final List<String> others = partyNames
      .where((String o) => _norm(o) != key)
      .toList();
  bool ownedByOther(EnbIdEvidence r) =>
      others.any((String o) => exact(r.name, o) || _norm(r.name) == _norm(o));

  final String short = _firstLast(name);
  if (short.contains(' ')) {
    final List<EnbIdEvidence> records = rows
        .where((EnbIdEvidence e) => _firstLast(e.name) == short)
        .toList();
    final List<String> parties = partyNames
        .where((String o) => _firstLast(o) == short)
        .toList();
    if (records.length == 1 &&
        parties.length == 1 &&
        !ownedByOther(records.first)) {
      return agreed(records);
    }
    if (records.isNotEmpty) return null;
  }
  if (partyNames.length == 1 && rows.length == 1 && !ownedByOther(rows.first)) {
    return agreed(rows);
  }
  return null;
}

/// "Name: ID type, No. 123" per principal or witness.
/// Pass [l10n] for UI missing-ID fallback; omit for English PDF / CSV export.
List<String> partyIdLines(EnbAct a, String role, [AppL10n? l10n]) {
  final List<String> names = (role == 'principal' ? a.principals : a.witnesses)
      .map((EnbParty p) => p.name.trim())
      .where((String n) => n.isNotEmpty)
      .toList();
  return <String>[
    for (final String n in names)
      '$n: ${idEvidenceLine(a.idEvidence, n, role, names, l10n)}',
  ];
}

/// The SC "Not completed — reasons" column: incomplete circumstances, void or cancelled.
String notCompletedReasons(EnbAct a) {
  if (a.isCancelled) {
    final String reason =
        a.appointmentCancelReason ??
        a.incompleteReason ??
        a.incompleteCircumstances ??
        '';
    return reason.isEmpty ? 'Cancelled' : 'Cancelled. Reason: $reason';
  }
  if (a.isIncomplete) {
    return <String?>[
      a.incompleteReason,
      a.incompleteCircumstances,
    ].whereType<String>().join('. ');
  }
  if (a.isVoid) {
    final String? reason = a.voidReason ?? a.voidRequestReason;
    return reason == null ? 'Void' : 'Void. Reason: $reason';
  }
  return '';
}

/// The book as CSV, the columns the SC register uses (web `generateCsvContent`).
String buildCsv(List<EnbAct> acts) {
  const List<String> header = <String>[
    'Entry No.',
    'Electronic Notarial Act',
    'Date and Time',
    'Document Title or Description',
    'Principals (Name and Address)',
    'Witnesses (Name and Address)',
    'Competent Evidence of Identity',
    'Fee Charged',
    'Parties Within Philippines Statement',
    'Mode (IEN/REN) and Circumstances',
    'Not Completed — Reasons',
    'Inspect / Copy / CTC Requests',
  ];
  String cell(String v) => '"${v.replaceAll('"', '""')}"';
  final List<String> rows = <String>[
    for (final EnbAct a in acts)
      <String>[
        a.entryNo,
        scActLabel(a.actType),
        a.executedAt,
        a.title,
        a.principals
            .where((EnbParty p) => p.name.isNotEmpty)
            .map((EnbParty p) => '${p.name}, ${p.address ?? enbAddressMissing}')
            .join('; '),
        a.witnesses
            .where((EnbParty p) => p.name.isNotEmpty)
            .map((EnbParty p) => '${p.name}, ${p.address ?? '—'}')
            .join('; '),
        <String>[
          ...partyIdLines(a, 'principal'),
          ...partyIdLines(a, 'witness'),
        ].join('; '),
        a.feeLabel == '—'
            ? '—'
            : (a.feePhp != null && a.feePhp! > 0 ? '${a.feePhp}' : a.feeLabel),
        a.location == enbPartiesInPhilippines
            ? enbPartiesInPhilippines
            : '$enbPartiesInPhilippines; ${a.location}',
        notarizationMode(a.sessionMode),
        notCompletedReasons(a),
        a.accessRequests
            .map(
              (EnbAccessRequest r) =>
                  '${r.requestType}${r.certifiedTrueCopy ? ' (CTC)' : ''}: '
                  '${r.requesterName} — ${r.outcome}',
            )
            .join(' | '),
      ].map(cell).join(','),
  ];
  return <String>[header.join(','), ...rows].join('\n');
}
