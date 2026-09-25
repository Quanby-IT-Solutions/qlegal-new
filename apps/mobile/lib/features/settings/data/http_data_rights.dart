import 'dart:math' as math;

import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/settings/data/data_rights_client.dart';
import 'package:mobile/features/settings/domain/data_right.dart';

/// The data-subject-rights transport (BEN-3, FR-SET-04, SEC-12). Reachable because of
/// BEN-1.
///
/// Every route acts on the **caller's own** data and none of them takes a user id, which is
/// what separates them from `/admin/users/soft-delete` — a staff action performed *on* a
/// user — and from `/compliance/exports`, which is an audit function (`WN-058`).
class HttpDataRightsClient implements DataRightsClient {
  const HttpDataRightsClient(this._dio);

  final Dio _dio;

  static String get consentsEndpoint =>
      '${ApiConstants.versionedUrl}/privacy/consents';
  static String get withdrawEndpoint => '$consentsEndpoint/withdraw';
  static String get copyEndpoint =>
      '${ApiConstants.versionedUrl}/privacy/requests/copy';
  static String get deletionEndpoint =>
      '${ApiConstants.versionedUrl}/privacy/requests/deletion';

  @override
  Future<List<ConsentRecordSummary>> consents() async {
    final Response<Object?> response = await _dio.get<Object?>(
      consentsEndpoint,
    );
    final Object? body = response.data;
    final Object? rows = body is Map<String, Object?> ? body['data'] : body;
    // Never an empty list from an unreadable body: "you have agreed to nothing" is false,
    // and is exactly the reassuring lie a privacy screen must not tell.
    if (rows is! List) throw FailureMapper.of(FailureKind.server);
    return rows
        .whereType<Map<String, Object?>>()
        .map(_consentFrom)
        .nonNulls
        .toList();
  }

  static ConsentRecordSummary? _consentFrom(Map<String, Object?> json) {
    final Object? purpose = json['purpose'];
    if (purpose is! String || purpose.isEmpty) return null;
    final DateTime? agreedAt = DateTime.tryParse(
      json['agreedAt'] as String? ?? '',
    );
    // A consent with no date cannot be shown honestly — "you agreed at some point" is not
    // a record anyone can act on.
    if (agreedAt == null) return null;
    final Object? withdrawnAtRaw = json['withdrawnAt'];
    final Object? blockedReasonRaw = json['blockedReason'];
    return ConsentRecordSummary(
      purpose: purpose,
      agreedAt: agreedAt,
      // The server's answer, never inferred here. Whether a consent can be withdrawn
      // depends on the lawful basis and on whether a notarization is in progress.
      isWithdrawable: json['isWithdrawable'] == true,
      withdrawnAt: withdrawnAtRaw is String
          ? DateTime.tryParse(withdrawnAtRaw)
          : null,
      blockedReason: blockedReasonRaw is String && blockedReasonRaw.isNotEmpty
          ? blockedReasonRaw
          : null,
    );
  }

  @override
  Future<DataRightReceipt> withdraw(String purpose) => _receipt(
    // Not one of the enumerated `DataRight`s (BEN-3 defect fix) — a withdrawal is a
    // per-consent action now, tagged by nothing but the purpose it names.
    null,
    withdrawEndpoint,
    <String, Object?>{'purpose': purpose, 'idempotencyKey': _keyFor(purpose)},
  );

  @override
  Future<DataRightReceipt> requestCopy() => _receipt(
    DataRight.requestCopy,
    copyEndpoint,
    <String, Object?>{'idempotencyKey': _keyFor('copy')},
  );

  @override
  Future<DataRightReceipt> requestDeletion() => _receipt(
    DataRight.deleteAccount,
    deletionEndpoint,
    <String, Object?>{'idempotencyKey': _keyFor('deletion')},
  );

  Future<DataRightReceipt> _receipt(
    DataRight? right,
    String url,
    Map<String, Object?> body,
  ) async {
    final Response<Object?> response = await _dio.post<Object?>(
      url,
      data: body,
    );
    final Object? data = response.data;
    final DataRightReceipt? receipt = data is Map<String, Object?>
        ? DataRightReceipt.fromJson(right, data)
        : null;
    // `fromJson` returns null for a blank reference. A receipt with nothing to quote is an
    // animation, and showing one would tell the user their request is on file when the app
    // cannot prove it is.
    if (receipt == null) throw FailureMapper.of(FailureKind.server);
    return receipt;
  }

  /// A per-attempt idempotency key.
  ///
  /// Generated fresh each time on purpose: this guards against the **transport** retrying
  /// or the user's second tap arriving twice within one attempt, not against a user
  /// deliberately asking again next week. A key that persisted would make a genuine second
  /// deletion request silently return the first one's receipt.
  static String _keyFor(String scope) {
    final math.Random rng = math.Random.secure();
    final StringBuffer out = StringBuffer(scope)..write('-');
    for (int i = 0; i < 8; i++) {
      out.write(rng.nextInt(256).toRadixString(16).padLeft(2, '0'));
    }
    return out.toString();
  }
}
