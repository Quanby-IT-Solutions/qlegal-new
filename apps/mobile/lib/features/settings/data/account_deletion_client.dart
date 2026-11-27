import 'dart:math' as math;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/services/api/api_client.dart';

/// What the server gives back when a deletion request is filed (SHIP-5).
///
/// **A reference, not a boolean.** A person who asked to be deleted needs something to
/// quote when they ask what happened; "we got it" with nothing to quote is an animation.
class DeletionReceipt {
  const DeletionReceipt({
    required this.reference,
    required this.submittedAt,
    this.retentionNotice,
  });

  final String reference;
  final DateTime submittedAt;

  /// What is kept regardless, in the server's words: issued notarized documents stay
  /// valid and the notarial record is retained because the law requires it.
  final String? retentionNotice;

  /// Null for a body with no reference, which the server's schema never sends
  /// (`DataSubjectReceiptSchema.reference` is `.min(1)`).
  static DeletionReceipt? fromJson(Map<String, Object?> json) {
    final Object? reference = json['reference'];
    if (reference is! String || reference.trim().isEmpty) return null;
    final Object? notice = json['retentionNotice'];
    return DeletionReceipt(
      reference: reference.trim(),
      submittedAt:
          DateTime.tryParse(json['submittedAt'] as String? ?? '') ??
          DateTime.now(),
      retentionNotice: notice is String && notice.trim().isNotEmpty
          ? notice.trim()
          : null,
    );
  }
}

/// Files a request to erase the signed-in user's own account (SHIP-5, App Store guideline
/// 5.1.1(v)).
///
/// **A request, not an erasure.** `POST /privacy/requests/deletion` records the request
/// and answers with a receipt; it does not delete anything itself, and nothing on the
/// server processes the requests yet (SHIP-21). So the user stays signed in afterwards:
/// signing them out would say "your account is gone" about an account that still works.
///
/// The transport came back from `WN-290` (which removed the whole privacy screen while
/// the server had no privacy routes); only the deletion path, because that is the right a
/// store requires and the server now answers it.
abstract interface class AccountDeletionClient {
  Future<DeletionReceipt> requestDeletion();
}

class HttpAccountDeletionClient implements AccountDeletionClient {
  const HttpAccountDeletionClient(this._dio);

  final Dio _dio;

  static String get endpoint =>
      '${ApiConstants.versionedUrl}/privacy/requests/deletion';

  @override
  Future<DeletionReceipt> requestDeletion() async {
    final Response<Object?> response = await _dio.post<Object?>(
      endpoint,
      data: <String, Object?>{'idempotencyKey': _key()},
    );
    final Object? data = response.data;
    final DeletionReceipt? receipt = data is Map<String, Object?>
        ? DeletionReceipt.fromJson(data)
        : null;
    // A receipt with nothing to quote would tell the user their request is on file when
    // the app cannot prove it is.
    if (receipt == null) throw FailureMapper.of(FailureKind.server);
    return receipt;
  }

  /// A per-attempt idempotency key: guards a transport retry or a double tap within one
  /// attempt, not a deliberate second request next week. The server keys it per user and
  /// returns the original receipt for a repeat.
  static String _key() {
    final math.Random rng = math.Random.secure();
    final StringBuffer out = StringBuffer('deletion-');
    for (int i = 0; i < 8; i++) {
      out.write(rng.nextInt(256).toRadixString(16).padLeft(2, '0'));
    }
    return out.toString();
  }
}

final Provider<AccountDeletionClient> accountDeletionClientProvider =
    Provider<AccountDeletionClient>(
      (Ref ref) => HttpAccountDeletionClient(ref.watch(dioProvider)),
    );
