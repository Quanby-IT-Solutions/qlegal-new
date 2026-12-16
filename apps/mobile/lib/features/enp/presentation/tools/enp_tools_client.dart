import 'dart:io';

import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/services/api/api_client.dart';

/// API access for the ENP tools pages (spec §4.5, §4.11, §4.12, §4.13).
///
/// Phase p6 owns this file. It talks to endpoints web already uses, with the same paths
/// as the oRPC contracts (`appointments`, `client-billing`, `vouchers`, `enp`): no new
/// server behaviour. Failures are thrown as-is and shown through [enpError].
final enpToolsClientProvider = Provider<EnpToolsClient>(
  (ref) => EnpToolsClient(ref.watch(dioProvider)),
);

final enpRecordingsProvider = FutureProvider.autoDispose<List<EnpRecording>>(
  (ref) => ref.watch(enpToolsClientProvider).recordings(),
);

final enpRecordingExtensionsProvider =
    FutureProvider.autoDispose<List<EnpRecordingExtension>>(
      (ref) => ref.watch(enpToolsClientProvider).recordingExtensions(),
    );

/// Firm vs solo billing mode (matches web): firm admin/secretary → firm endpoints;
/// firm ENP (`firmBranding`) → solo list read-only; otherwise solo with grant.
final enpBillingModeProvider = FutureProvider.autoDispose<EnpBillingMode>(
  (ref) => ref.watch(enpToolsClientProvider).billingMode(),
);

final enpBillingAccountsProvider =
    FutureProvider.autoDispose<List<EnpBillingAccount>>((ref) async {
      final EnpBillingMode mode = await ref.watch(enpBillingModeProvider.future);
      return ref.watch(enpToolsClientProvider).billingAccounts(firm: mode.useFirmApi);
    });

final enpBillingAccountProvider = FutureProvider.autoDispose
    .family<EnpBillingAccountDetail, String>((ref, id) async {
      final EnpBillingMode mode = await ref.watch(enpBillingModeProvider.future);
      return ref
          .watch(enpToolsClientProvider)
          .billingAccount(id, firm: mode.useFirmApi);
    });

final enpQreditBalanceProvider = FutureProvider.autoDispose<EnpQreditBalance>(
  (ref) => ref.watch(enpToolsClientProvider).qreditBalance(),
);

final enpClientInviteLinkProvider =
    FutureProvider.autoDispose<EnpClientInviteLink>(
      (ref) => ref.watch(enpToolsClientProvider).clientJoinLink(),
    );

class EnpToolsClient {
  EnpToolsClient(this.dio);

  final Dio dio;

  String get _base => ApiConstants.versionedUrl;

  Future<Object?> _get(String path, {Map<String, dynamic>? query}) async =>
      (await dio.get<Object?>('$_base$path', queryParameters: query)).data;

  Future<Object?> _send(String method, String path, [Object? body]) async =>
      (await dio.request<Object?>(
        '$_base$path',
        data: body,
        options: Options(method: method),
      )).data;

  static Map<String, dynamic> _map(Object? v) =>
      v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

  static List<Map<String, dynamic>> _list(Object? v) => v is List
      ? v.whereType<Map>().map((m) => Map<String, dynamic>.from(m)).toList()
      : <Map<String, dynamic>>[];

  // ── Recordings (spec §4.5) ────────────────────────────────────────────────

  Future<List<EnpRecording>> recordings() async => _list(
    await _get('/appointments/meeting-recordings'),
  ).map(EnpRecording.fromJson).toList();

  Future<List<EnpRecordingExtension>> recordingExtensions() async => _list(
    _map(
      await _get('/appointments/meeting-recordings/access-extensions'),
    )['items'],
  ).map(EnpRecordingExtension.fromJson).toList();

  /// Short-lived signed URL for playback or download (web `resolveRecordingPlaybackUrl`).
  Future<String> recordingUrl(String fileObjectId) async {
    final Map<String, dynamic> data = _map(
      await _get(
        '/files/${Uri.encodeComponent(fileObjectId)}',
        query: <String, dynamic>{'variant': 'signed'},
      ),
    );
    final Object? url = data['url'];
    if (url is String && url.trim().startsWith('http')) return url.trim();
    // Local-disk storage answers a non-http url: fall back to the authenticated route.
    return '$_base/files/${Uri.encodeComponent(fileObjectId)}';
  }

  Future<void> deleteRecording(
    String appointmentId,
    String fileObjectId,
  ) async {
    await _send(
      'DELETE',
      '/appointments/${Uri.encodeComponent(appointmentId)}/meeting-recordings/${Uri.encodeComponent(fileObjectId)}',
    );
  }

  Future<EnpRecordingExtension> createExtension(
    String appointmentId,
    String fileObjectId,
  ) async => EnpRecordingExtension.fromJson(
    _map(
      await _send(
        'POST',
        '/appointments/meeting-recordings/access-extension',
        <String, Object?>{
          'appointmentId': appointmentId,
          'fileObjectId': fileObjectId,
        },
      ),
    ),
  );

  Future<EnpRecordingExtension> cancelExtension(
    String paymentIntentId,
  ) async => EnpRecordingExtension.fromJson(
    _map(
      await _send(
        'POST',
        '/appointments/meeting-recordings/access-extension/${Uri.encodeComponent(paymentIntentId)}/cancel',
        <String, Object?>{},
      ),
    ),
  );

  /// Uploads the bank-transfer proof, then submits it with the reference number
  /// (web `uploadRecordingExtensionProof` + `submitRecordingAccessExtensionProof`).
  Future<EnpRecordingExtension> submitExtensionProof({
    required String paymentIntentId,
    required String filePath,
    required String fileName,
    required String referenceNo,
  }) async {
    final Map<String, dynamic> uploaded = _map(
      (await dio.post<Object?>(
        '$_base/files/recording-extension-proof-upload',
        data: FormData.fromMap(<String, Object?>{
          'file': await MultipartFile.fromFile(filePath, filename: fileName),
          'payment_intent_id': paymentIntentId,
        }),
      )).data,
    );
    final Object? fileId = uploaded['fileObjectId'];
    if (fileId is! String || fileId.isEmpty) {
      throw StateError('Upload succeeded but no file id was returned');
    }
    return EnpRecordingExtension.fromJson(
      _map(
        await _send(
          'POST',
          '/appointments/meeting-recordings/access-extension/${Uri.encodeComponent(paymentIntentId)}/proof',
          <String, Object?>{
            'proofFileObjectId': fileId,
            'referenceNo': referenceNo,
          },
        ),
      ),
    );
  }

  // ── Billing accounts (spec §4.11) ─────────────────────────────────────────

  /// Detects firm vs solo the way web does: `role` for firm admin/secretary endpoints,
  /// `firmBranding` for firm-ENP read-only on the solo list.
  Future<EnpBillingMode> billingMode() async {
    final Map<String, dynamic> profile = _map(await _get('/profile/me'));
    final String role = _str(profile['role']);
    final bool useFirmApi = role == 'sub_org_admin' || role == 'secretary';
    final Object? branding = profile['firmBranding'];
    final bool hasFirm =
        branding is Map && branding.isNotEmpty && branding['subOrgId'] != null;
    return EnpBillingMode(
      useFirmApi: useFirmApi,
      // Web `BillingAccountsContent`: readOnly = Boolean(firmBranding) on ENP shell.
      readOnly: !useFirmApi && hasFirm,
    );
  }

  String _billingBase({required bool firm}) =>
      firm ? '/client-billing/firm/accounts' : '/client-billing/accounts';

  Future<List<EnpBillingAccount>> billingAccounts({bool firm = false}) async =>
      _list(
        _map(await _get(_billingBase(firm: firm)))['items'],
      ).map(EnpBillingAccount.fromJson).toList();

  Future<EnpBillingAccountDetail> billingAccount(
    String accountId, {
    bool firm = false,
  }) async => EnpBillingAccountDetail.fromJson(
    _map(
      await _get(
        '${_billingBase(firm: firm)}/${Uri.encodeComponent(accountId)}',
      ),
    ),
  );

  Future<void> grantBillingAccount({
    required String companyName,
    String? notes,
    bool firm = false,
  }) async {
    await _send('POST', _billingBase(firm: firm), <String, Object?>{
      'companyName': companyName.trim(),
      'termsDays': 30,
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
    });
  }

  Future<void> setBillingRetainer({
    required String accountId,
    required int monthlyAmountPhp,
    required String coverage,
    required String startsOn,
    bool firm = false,
  }) async {
    await _send(
      'POST',
      '${_billingBase(firm: firm)}/${Uri.encodeComponent(accountId)}/retainer',
      <String, Object?>{
        'monthlyAmountPhp': monthlyAmountPhp,
        'coverage': coverage.trim(),
        'startsOn': startsOn,
      },
    );
  }

  Future<void> updateRetainerCoverage(
    String accountId,
    String coverage, {
    bool firm = false,
  }) async {
    await _send(
      'PATCH',
      '${_billingBase(firm: firm)}/${Uri.encodeComponent(accountId)}/retainer/coverage',
      <String, Object?>{'coverage': coverage.trim()},
    );
  }

  Future<void> endRetainer(String accountId, {bool firm = false}) async {
    await _send(
      'POST',
      '${_billingBase(firm: firm)}/${Uri.encodeComponent(accountId)}/retainer/end',
      <String, Object?>{},
    );
  }

  // ── Qredits and vouchers (spec §4.12) ─────────────────────────────────────

  Future<EnpQreditBalance> qreditBalance() async =>
      EnpQreditBalance.fromJson(_map(await _get('/tokens')));

  Future<EnpVoucherResult> redeemVoucher(String code) async =>
      EnpVoucherResult.fromJson(
        _map(
          await _send('POST', '/vouchers/redeem', <String, Object?>{
            'code': code,
          }),
        ),
      );

  // ── Client invite QR (spec §4.13) ─────────────────────────────────────────

  Future<EnpClientInviteLink> clientJoinLink() async =>
      EnpClientInviteLink.fromJson(_map(await _get('/enp/client-join-link')));
}

int _int(Object? v) => v is num ? v.toInt() : int.tryParse('$v') ?? 0;
String _str(Object? v) => v is String ? v : '';
String? _strOrNull(Object? v) => v is String && v.isNotEmpty ? v : null;
DateTime? _date(Object? v) =>
    v is String ? DateTime.tryParse(v)?.toLocal() : null;

/// Which billing API family to call and whether Grant / retainer edits are allowed.
class EnpBillingMode {
  const EnpBillingMode({required this.useFirmApi, required this.readOnly});

  /// `sub_org_admin` / `secretary` → `/client-billing/firm/accounts…`.
  final bool useFirmApi;

  /// Firm ENP on the ENP shell: view only (web `firmBranding` → readOnly).
  final bool readOnly;
}

/// Days of access left that count as "expiring soon" (web `RECORDING_EXPIRING_WITHIN_DAYS`).
const int enpRecordingExpiringWithinDays = 14;

/// The fixed bank-transfer price of one extension (web `RECORDING_EXTENSION_PRICE_PHP`).
const int enpRecordingExtensionPricePhp = 50;

enum EnpRecordingAccess { available, expiring, expired }

class EnpRecording {
  const EnpRecording({
    required this.id,
    required this.appointmentId,
    required this.appointmentTitle,
    required this.fileObjectId,
    required this.fileName,
    required this.linkedAt,
    required this.accessUntil,
    required this.sessionRun,
    this.sizeBytes,
    this.extensionProofStatus,
  });

  factory EnpRecording.fromJson(Map<String, dynamic> j) => EnpRecording(
    id: _str(j['id']),
    appointmentId: _str(j['appointmentId']),
    appointmentTitle: _str(j['appointmentTitle']),
    fileObjectId: _str(j['fileObjectId']),
    fileName: _str(j['fileName']),
    linkedAt: _date(j['linkedAt']) ?? DateTime.fromMillisecondsSinceEpoch(0),
    accessUntil: _date(j['accessUntil']),
    sessionRun: j['sessionRun'] is num ? _int(j['sessionRun']) : 1,
    sizeBytes: j['sizeBytes'] is num ? _int(j['sizeBytes']) : null,
    extensionProofStatus: _strOrNull(j['extensionProofStatus']),
  );

  final String id;
  final String appointmentId;
  final String appointmentTitle;
  final String fileObjectId;
  final String fileName;
  final DateTime linkedAt;
  final DateTime? accessUntil;
  final int sessionRun;
  final int? sizeBytes;
  final String? extensionProofStatus;

  String get title => appointmentTitle.isNotEmpty ? appointmentTitle : fileName;

  /// Web default: 90 days from the session when the server sends no end date.
  DateTime get accessEnd =>
      accessUntil ?? linkedAt.add(const Duration(days: 90));

  int daysLeft(DateTime now) => accessEnd.difference(now).inDays;

  EnpRecordingAccess access(DateTime now) {
    if (!accessEnd.isAfter(now)) return EnpRecordingAccess.expired;
    return daysLeft(now) <= enpRecordingExpiringWithinDays
        ? EnpRecordingAccess.expiring
        : EnpRecordingAccess.available;
  }
}

/// One appointment's recordings, oldest part first (web `groupRecordingsByAppointment`).
class EnpRecordingGroup {
  const EnpRecordingGroup({
    required this.appointmentId,
    required this.title,
    required this.parts,
  });

  final String appointmentId;
  final String title;
  final List<EnpRecording> parts;

  EnpRecording get latest => parts.last;

  /// Earliest end of access among the parts (the one that decides "expiring").
  DateTime get accessEnd =>
      parts.map((p) => p.accessEnd).reduce((a, b) => a.isAfter(b) ? a : b);

  /// Number of distinct meetings (a reschedule starts a new run).
  int get runCount => parts.map((p) => p.sessionRun).toSet().length;

  /// Parts of the latest meeting, oldest first: what "Play all" queues.
  List<EnpRecording> get latestRunParts {
    final int run = parts
        .map((p) => p.sessionRun)
        .reduce((a, b) => a > b ? a : b);
    return parts.where((p) => p.sessionRun == run).toList();
  }
}

List<EnpRecordingGroup> groupEnpRecordings(List<EnpRecording> recordings) {
  final Map<String, List<EnpRecording>> byId = <String, List<EnpRecording>>{};
  for (final EnpRecording r in recordings) {
    byId.putIfAbsent(r.appointmentId, () => <EnpRecording>[]).add(r);
  }
  final List<EnpRecordingGroup> groups = byId.entries.map((e) {
    final List<EnpRecording> sorted = [...e.value]
      ..sort((a, b) {
        final int c = a.linkedAt.compareTo(b.linkedAt);
        return c != 0 ? c : a.fileObjectId.compareTo(b.fileObjectId);
      });
    return EnpRecordingGroup(
      appointmentId: e.key,
      title: sorted.first.title,
      parts: sorted,
    );
  }).toList()..sort((a, b) => b.latest.linkedAt.compareTo(a.latest.linkedAt));
  return groups;
}

class EnpRecordingExtension {
  const EnpRecordingExtension({
    required this.paymentIntentId,
    required this.appointmentId,
    required this.fileObjectId,
    required this.appointmentTitle,
    required this.amountPhp,
    required this.proofStatus,
    this.referenceNo,
    this.rejectionReason,
    this.createdAt,
  });

  factory EnpRecordingExtension.fromJson(Map<String, dynamic> j) {
    final Map<String, dynamic> ext = j['externalPayment'] is Map
        ? Map<String, dynamic>.from(j['externalPayment'] as Map)
        : <String, dynamic>{};
    return EnpRecordingExtension(
      paymentIntentId: _str(j['paymentIntentId']),
      appointmentId: _str(j['appointmentId']),
      fileObjectId: _str(j['fileObjectId']),
      appointmentTitle: _str(j['appointmentTitle']),
      amountPhp: _int(j['amountPhp']),
      proofStatus: _str(ext['proofStatus']).isEmpty
          ? 'awaiting_proof'
          : _str(ext['proofStatus']),
      referenceNo: _strOrNull(ext['referenceNo']),
      rejectionReason: _strOrNull(ext['rejectionReason']),
      createdAt: _date(j['createdAt']),
    );
  }

  final String paymentIntentId;
  final String appointmentId;
  final String fileObjectId;
  final String appointmentTitle;
  final int amountPhp;

  /// awaiting_proof, submitted, rejected or confirmed.
  final String proofStatus;
  final String? referenceNo;
  final String? rejectionReason;
  final DateTime? createdAt;
}

class EnpBillingRetainer {
  const EnpBillingRetainer({
    required this.monthlyAmountPhp,
    required this.usedPhp,
    required this.remainingPhp,
    required this.coverage,
    required this.status,
    this.startsAt,
    this.endsAt,
  });

  factory EnpBillingRetainer.fromJson(Map<String, dynamic> j) =>
      EnpBillingRetainer(
        monthlyAmountPhp: _int(j['monthlyAmountPhp']),
        usedPhp: _int(j['usedPhp']),
        remainingPhp: _int(j['remainingPhp']),
        coverage: _str(j['coverage']),
        status: _str(j['status']),
        startsAt: _date(j['startsAt']),
        endsAt: _date(j['endsAt']),
      );

  final int monthlyAmountPhp;
  final int usedPhp;
  final int remainingPhp;
  final String coverage;
  final String status;
  final DateTime? startsAt;
  final DateTime? endsAt;

  bool get isActive => status == 'active';
}

class EnpBillingAccount {
  const EnpBillingAccount({
    required this.id,
    required this.companyName,
    required this.status,
    required this.unbilledPhp,
    required this.termsDays,
    this.notes,
    this.activeRetainer,
  });

  factory EnpBillingAccount.fromJson(Map<String, dynamic> j) =>
      EnpBillingAccount(
        id: _str(j['id']),
        companyName:
            _strOrNull(j['companyName']) ??
            _strOrNull(j['clientName']) ??
            _str(j['enpName']),
        status: _str(j['status']),
        unbilledPhp: _int(j['arrangementUnbilledPhp']),
        termsDays: _int(j['termsDays']),
        notes: _strOrNull(j['notes']),
        activeRetainer: j['activeRetainer'] is Map
            ? EnpBillingRetainer.fromJson(
                Map<String, dynamic>.from(j['activeRetainer'] as Map),
              )
            : null,
      );

  final String id;
  final String companyName;

  /// active, suspended or closed.
  final String status;
  final int unbilledPhp;
  final int termsDays;
  final String? notes;
  final EnpBillingRetainer? activeRetainer;
}

class EnpBillingLine {
  const EnpBillingLine({
    required this.description,
    required this.amountPhp,
    required this.chargedAt,
    this.usedBy,
  });

  factory EnpBillingLine.fromJson(Map<String, dynamic> j) => EnpBillingLine(
    description: _str(j['description']),
    amountPhp: _int(j['amountPhp']),
    chargedAt: _date(j['chargedAt']),
    usedBy: _strOrNull(j['usedByClientName']),
  );

  final String description;
  final int amountPhp;
  final DateTime? chargedAt;
  final String? usedBy;
}

class EnpBillingStatement {
  const EnpBillingStatement({
    required this.id,
    required this.periodLabel,
    required this.arrangementPhp,
    required this.status,
    this.issuedAt,
  });

  factory EnpBillingStatement.fromJson(Map<String, dynamic> j) =>
      EnpBillingStatement(
        id: _str(j['id']),
        periodLabel: _str(j['periodLabel']),
        arrangementPhp: _int(j['arrangementPhp']),
        status: _str(j['status']),
        issuedAt: _date(j['issuedAt']),
      );

  final String id;
  final String periodLabel;
  final int arrangementPhp;
  final String status;
  final DateTime? issuedAt;
}

class EnpBillingAccountDetail {
  const EnpBillingAccountDetail({
    required this.account,
    required this.retainerUsage,
    required this.statements,
  });

  factory EnpBillingAccountDetail.fromJson(Map<String, dynamic> j) =>
      EnpBillingAccountDetail(
        account: EnpBillingAccount.fromJson(
          j['account'] is Map
              ? Map<String, dynamic>.from(j['account'] as Map)
              : <String, dynamic>{},
        ),
        retainerUsage: EnpToolsClient._list(
          j['retainerUsage'],
        ).map(EnpBillingLine.fromJson).toList(),
        statements: EnpToolsClient._list(
          j['statements'],
        ).map(EnpBillingStatement.fromJson).toList(),
      );

  final EnpBillingAccount account;
  final List<EnpBillingLine> retainerUsage;
  final List<EnpBillingStatement> statements;
}

class EnpQreditBalance {
  const EnpQreditBalance({
    required this.available,
    required this.pendingApproval,
    required this.debt,
  });

  factory EnpQreditBalance.fromJson(Map<String, dynamic> j) => EnpQreditBalance(
    available: _int(j['availableTokens']),
    pendingApproval: _int(j['pendingApprovalTokens']),
    debt: _int(j['tokenDebt']),
  );

  final int available;
  final int pendingApproval;
  final int debt;
}

class EnpVoucherResult {
  const EnpVoucherResult({
    required this.qredits,
    required this.availableTokens,
    required this.debtRepaid,
  });

  factory EnpVoucherResult.fromJson(Map<String, dynamic> j) => EnpVoucherResult(
    qredits: _int(j['qredits']),
    availableTokens: _int(j['availableTokens']),
    debtRepaid: _int(j['debtRepaid']),
  );

  final int qredits;
  final int availableTokens;
  final int debtRepaid;
}

class EnpClientInviteLink {
  const EnpClientInviteLink({
    required this.inviteUrl,
    required this.displayName,
  });

  factory EnpClientInviteLink.fromJson(Map<String, dynamic> j) =>
      EnpClientInviteLink(
        inviteUrl: _str(j['inviteUrl']),
        displayName: _str(j['enpDisplayName']),
      );

  final String inviteUrl;
  final String displayName;
}

/// Reads a picked proof file (PDF, PNG, JPG or WEBP up to 10 MB), as web validates it.
String? validateEnpProofFile(AppL10n l10n, String path, int sizeBytes) {
  final String ext = path.split('.').last.toLowerCase();
  if (!<String>{'pdf', 'png', 'jpg', 'jpeg', 'webp'}.contains(ext)) {
    return l10n.enpToolsProofType;
  }
  if (sizeBytes <= 0) return l10n.enpToolsProofEmpty;
  if (sizeBytes > 10 * 1024 * 1024) return l10n.enpToolsProofTooLarge;
  return null;
}

/// Size in bytes of a picked file (0 when it cannot be read).
int enpPickedSize(PlatformFile f) {
  final String? path = f.path;
  if (path == null) return 0;
  final File file = File(path);
  return file.existsSync() ? file.lengthSync() : 0;
}
