import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/delivery/data/sealed_pdf_fetch.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_model.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_register_pdf.dart';
import 'package:mobile/services/api/api_client.dart';

/// The notarial book's API (`/v1/registry/*`, the routes the web registry hooks call).
///
/// It lives in the Notarial Book folder because no ENP data client covers the registry.
class NotarialBookClient {
  NotarialBookClient(this._dio);

  final Dio _dio;

  String get _base => '${ApiConstants.versionedUrl}/registry';

  Future<Object?> _get(String path, {Map<String, dynamic>? query}) async =>
      (await _dio.get<Object?>('$_base$path', queryParameters: query)).data;

  Future<Object?> _post(String path, Map<String, dynamic> body) async =>
      (await _dio.post<Object?>('$_base$path', data: body)).data;

  /// `GET /registry/export-context`: ENF accreditation number printed on the register.
  Future<String?> exportContext() async {
    final Object? data = await _get('/export-context');
    if (data is! Map) return null;
    final Object? v = data['enfAccreditationNo'];
    if (v is String && v.trim().isNotEmpty) return v.trim();
    return null;
  }

  /// `GET /profile/me` fields the printable register header needs (roll, commission).
  Future<EnbRegisterExportProfile> exportProfile({
    required String fallbackName,
  }) async {
    try {
      final Response<Object?> response = await _dio.get<Object?>(
        '${ApiConstants.versionedUrl}/profile/me',
      );
      final Object? data = response.data;
      if (data is! Map) {
        return EnbRegisterExportProfile(name: fallbackName);
      }
      String? s(Object? v) =>
          v is String && v.trim().isNotEmpty ? v.trim() : null;
      return EnbRegisterExportProfile(
        name: s(data['name']) ?? fallbackName,
        namePrefix: s(data['namePrefix']),
        rollNumber: s(data['rollNumber']),
        commissionNumber: s(data['commissionNumber']),
        rollDate: s(data['rollDate']),
        commissionExpiry: s(data['commissionExpiry']),
      );
    } catch (_) {
      return EnbRegisterExportProfile(name: fallbackName);
    }
  }

  /// `GET /registry`: every act in the ENP's book.
  Future<List<EnbAct>> listActs() async {
    final Object? data = await _get('');
    if (data is! List) throw const FormatException('Expected a list of acts');
    return data
        .whereType<Map<dynamic, dynamic>>()
        .map(
          (Map<dynamic, dynamic> e) =>
              EnbAct.fromJson(Map<String, dynamic>.from(e)),
        )
        .toList();
  }

  /// `GET /registry/ledger-signature`: the ENP signature printed on the book. The
  /// resolved image is the ledger one, else the profile's saved signature.
  Future<EnbLedgerSignature> ledgerSignature() async {
    final Object? data = await _get('/ledger-signature');
    if (data is! Map) return const EnbLedgerSignature();
    String? img(Object? v) => v is String && v.isNotEmpty ? v : null;
    return EnbLedgerSignature(
      ledger: img(data['imageData']),
      profile: img(data['profileImageData']),
      resolved: img(data['resolvedImageData']) ?? img(data['imageData']),
    );
  }

  /// `PUT /registry/ledger-signature`: saves a PNG data URL, or clears it with null.
  Future<void> saveLedgerSignature(String? pngDataUrl) async {
    await _dio.put<Object?>(
      '$_base/ledger-signature',
      data: <String, dynamic>{'imageData': pngDataUrl},
    );
  }

  /// `POST /registry/sc-sync`: submits acts for Supreme Court sync. Throws when every
  /// act failed, with the first error the server gave (web `useRegistryBulkScSyncMutation`).
  Future<BulkSyncResult> bulkSync(List<String> actIds) async {
    final Object? data = await _post('/sc-sync', <String, dynamic>{
      'actIds': actIds,
    });
    final Map<String, dynamic> map = data is Map
        ? Map<String, dynamic>.from(data)
        : <String, dynamic>{};
    final List<Map<String, dynamic>> results = map['results'] is List
        ? (map['results'] as List<dynamic>)
              .whereType<Map<dynamic, dynamic>>()
              .map((Map<dynamic, dynamic> e) => Map<String, dynamic>.from(e))
              .toList()
        : <Map<String, dynamic>>[];
    final List<Map<String, dynamic>> failed = results
        .where((Map<String, dynamic> r) => r['success'] != true)
        .toList();
    if (failed.isNotEmpty && failed.length == actIds.length) {
      String message = 'SC sync failed';
      for (final Map<String, dynamic> r in failed) {
        final Object? e = r['error'];
        if (e is String && e.trim().isNotEmpty) {
          message = e.trim();
          break;
        }
      }
      throw BulkSyncException(message);
    }
    return BulkSyncResult(
      submitted: actIds.length - failed.length,
      failed: failed.length,
    );
  }

  /// `POST /registry/{id}/void`.
  Future<void> voidAct(String actId, String reason) async {
    await _post('/${Uri.encodeComponent(actId)}/void', <String, dynamic>{
      'reason': reason,
    });
  }

  /// `POST /registry/incomplete`: records an act that was not completed (ENB rule b).
  Future<void> recordIncomplete({
    required String title,
    required String actType,
    required String principalName,
    required String reason,
    required String circumstances,
  }) async {
    await _post('/incomplete', <String, dynamic>{
      'title': title,
      'actType': actType,
      'parties': <Map<String, String>>[
        <String, String>{'name': principalName, 'role': 'Principal'},
      ],
      'incompleteReason': reason,
      'incompleteCircumstances': circumstances,
    });
  }

  /// `POST /registry/monthly-book/email`: emails the month's book to ENF accreditation
  /// and uploads it to the Supreme Court. Returns the server's message and whether the
  /// Supreme Court upload went through.
  Future<MonthlySubmitResult> emailMonthlyBook({
    required String bookKey,
    required String subject,
    required String body,
  }) async {
    final Object? data = await _post('/monthly-book/email', <String, dynamic>{
      'bookYearKey': bookKey,
      'subject': subject,
      'body': body,
    });
    final Map<String, dynamic> map = data is Map
        ? Map<String, dynamic>.from(data)
        : <String, dynamic>{};
    return MonthlySubmitResult(
      message: (map['message'] as String?) ?? '',
      supremeCourtSubmitted: map['supremeCourtStatus'] == 'submitted',
    );
  }

  /// `POST /registry/{id}/refresh-notarized-document`: resolves the verification code.
  Future<String?> refreshDocumentCode(String actId) async {
    final Object? data = await _post(
      '/${Uri.encodeComponent(actId)}/refresh-notarized-document',
      <String, dynamic>{},
    );
    if (data is Map && data['documentCode'] is String) {
      final String code = (data['documentCode'] as String).trim();
      return code.isEmpty ? null : code;
    }
    return null;
  }

  /// `POST /registry/{id}/upgrade-storage`: one more year of storage for one token.
  Future<void> upgradeStorage(String actId) async {
    await _post(
      '/${Uri.encodeComponent(actId)}/upgrade-storage',
      <String, dynamic>{},
    );
  }

  /// `GET /registry/enb-access-requests`.
  Future<List<EnbAccessRequest>> accessRequests() async {
    final Object? data = await _get('/enb-access-requests');
    if (data is! List) return <EnbAccessRequest>[];
    return data
        .whereType<Map<dynamic, dynamic>>()
        .map(
          (Map<dynamic, dynamic> e) =>
              EnbAccessRequest.fromJson(Map<String, dynamic>.from(e)),
        )
        .toList();
  }

  /// `POST /registry/enb-access-requests/decide`: grants (with the ENP's signature) or
  /// refuses (with a reason) an inspect/copy request.
  Future<void> decideAccessRequest({
    required String id,
    required bool grant,
    String? refusalReason,
    String? signatureImage,
  }) async {
    await _post('/enb-access-requests/decide', <String, dynamic>{
      'id': id,
      'outcome': grant ? 'granted' : 'refused',
      if (!grant && refusalReason != null) 'refusalReason': refusalReason,
      if (grant && signatureImage != null)
        'enpSignatureImageData': signatureImage,
    });
  }

  /// `GET /registry/acts/{id}/notarized-pdf`: the sealed PDF, waiting out the vault's
  /// "not yet" answers the way every other sealed-PDF fetch does.
  Future<Uint8List> notarizedPdf(String actId) => SealedPdfFetch.fetch(
    dio: _dio,
    endpoint: '$_base/acts/${Uri.encodeComponent(actId)}/notarized-pdf',
    sleep: (Duration d) => Future<void>.delayed(d),
  );

  /// `GET /document-verification/{code}/trail`: who scanned, asked for a code or viewed
  /// the document. ENP and principal only.
  Future<List<VerificationTrailEntry>> verificationTrail(String code) async {
    final Response<Object?> response = await _dio.get<Object?>(
      '${ApiConstants.versionedUrl}/document-verification/'
      '${Uri.encodeComponent(code.trim())}/trail',
      queryParameters: <String, dynamic>{'page': 1},
    );
    final Object? data = response.data;
    if (data is! Map || data['entries'] is! List) {
      return <VerificationTrailEntry>[];
    }
    return (data['entries'] as List<dynamic>)
        .whereType<Map<dynamic, dynamic>>()
        .map(
          (Map<dynamic, dynamic> e) =>
              VerificationTrailEntry.fromJson(Map<String, dynamic>.from(e)),
        )
        .toList();
  }
}

/// The signature printed on the register: the ledger one, the profile one, and the one
/// in force.
class EnbLedgerSignature {
  const EnbLedgerSignature({this.ledger, this.profile, this.resolved});
  final String? ledger;
  final String? profile;
  final String? resolved;
}

/// How many acts a bulk sync submitted and how many it could not.
class BulkSyncResult {
  const BulkSyncResult({required this.submitted, required this.failed});
  final int submitted;
  final int failed;
}

/// A bulk sync in which every act failed.
class BulkSyncException implements Exception {
  const BulkSyncException(this.message);
  final String message;
  @override
  String toString() => message;
}

/// The result of submitting a monthly book.
class MonthlySubmitResult {
  const MonthlySubmitResult({
    required this.message,
    required this.supremeCourtSubmitted,
  });
  final String message;
  final bool supremeCourtSubmitted;
}

/// One row of a document's verification trail.
class VerificationTrailEntry {
  const VerificationTrailEntry({
    required this.at,
    required this.label,
    required this.result,
    this.verifier,
  });

  factory VerificationTrailEntry.fromJson(Map<String, dynamic> json) {
    String? s(Object? v) =>
        v is String && v.trim().isNotEmpty ? v.trim() : null;
    return VerificationTrailEntry(
      at: s(json['at']) ?? '',
      label: s(json['activityLabel']) ?? s(json['activity']) ?? '',
      result: s(json['result']) ?? '',
      verifier:
          s(json['verifierName']) ??
          s(json['verifierOrganization']) ??
          s(json['actor']),
    );
  }

  final String at;
  final String label;
  final String result;
  final String? verifier;
}

final Provider<NotarialBookClient> notarialBookClientProvider =
    Provider<NotarialBookClient>(
      (Ref ref) => NotarialBookClient(ref.watch(dioProvider)),
    );

/// Every act in the ENP's book.
final FutureProvider<List<EnbAct>> enbActsProvider =
    FutureProvider.autoDispose<List<EnbAct>>(
      (Ref ref) => ref.watch(notarialBookClientProvider).listActs(),
    );

/// Shared SC sync counts for Home and Notarial Book (ENP-005 / R-08).
class EnbSyncCounts {
  const EnbSyncCounts({
    required this.pendingAll,
    required this.failedAll,
    required this.byBookKey,
  });

  final int pendingAll;
  final int failedAll;
  final Map<String, ({int pending, int failed})> byBookKey;

  ({int pending, int failed}) forBook(String? bookKey) {
    if (bookKey == null) return (pending: pendingAll, failed: failedAll);
    return byBookKey[bookKey] ?? (pending: 0, failed: 0);
  }
}

final Provider<AsyncValue<EnbSyncCounts>> enbSyncCountsProvider =
    Provider<AsyncValue<EnbSyncCounts>>((Ref ref) {
      return ref.watch(enbActsProvider).whenData((List<EnbAct> acts) {
        final Map<String, ({int pending, int failed})> byBook =
            <String, ({int pending, int failed})>{};
        int pendingAll = 0;
        int failedAll = 0;
        for (final EnbAct a in acts) {
          final bool pending = a.needsSync;
          final bool failed = a.sync == EnbSync.failed;
          if (pending) pendingAll++;
          if (failed) failedAll++;
          final String? key = a.bookKey;
          if (key == null) continue;
          final ({int pending, int failed}) cur =
              byBook[key] ?? (pending: 0, failed: 0);
          byBook[key] = (
            pending: cur.pending + (pending ? 1 : 0),
            failed: cur.failed + (failed ? 1 : 0),
          );
        }
        return EnbSyncCounts(
          pendingAll: pendingAll,
          failedAll: failedAll,
          byBookKey: byBook,
        );
      });
    });

/// The ENP's book signature (a PNG data URL), or null when none is saved.
final FutureProvider<EnbLedgerSignature> enbLedgerSignatureProvider =
    FutureProvider.autoDispose<EnbLedgerSignature>(
      (Ref ref) => ref.watch(notarialBookClientProvider).ledgerSignature(),
    );

/// Inspect / copy requests, merged with the ones the acts carry.
final FutureProvider<List<EnbAccessRequest>> enbAccessRequestsProvider =
    FutureProvider.autoDispose<List<EnbAccessRequest>>(
      (Ref ref) => ref.watch(notarialBookClientProvider).accessRequests(),
    );
