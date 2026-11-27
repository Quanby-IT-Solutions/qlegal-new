import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/session/domain/pending_ien_signing.dart';
import 'package:mobile/services/api/api_client.dart';

/// The in-person signings waiting for this user (IEN-5, PAL-137).
abstract interface class PendingIenSigningClient {
  Future<List<PendingIenSigning>> list();
}

/// `GET /appointments/pending-ien-quicksign` (`listPendingPrincipalIenQuicksign`,
/// `appointments.contract.ts:148-156`). It takes no input and answers `{ items: [...] }`.
class HttpPendingIenSigningClient implements PendingIenSigningClient {
  const HttpPendingIenSigningClient(this._dio);

  final Dio _dio;

  static String get endpoint =>
      '${ApiConstants.versionedUrl}/appointments/pending-ien-quicksign';

  @override
  Future<List<PendingIenSigning>> list() async {
    final Response<Object?> response = await _dio.get<Object?>(endpoint);
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }
    final Object? inner = body['data'];
    final Object? items = (inner is Map<String, Object?>
        ? inner
        : body)['items'];
    if (items is! List<Object?>) throw FailureMapper.of(FailureKind.server);
    return <PendingIenSigning>[
      for (final Object? item in items)
        if (item is Map<String, Object?>) ?PendingIenSigning.fromJson(item),
    ];
  }
}

final Provider<PendingIenSigningClient> pendingIenSigningClientProvider =
    Provider<PendingIenSigningClient>(
      (Ref ref) => HttpPendingIenSigningClient(ref.watch(dioProvider)),
    );

/// The pending list, refreshed by invalidating this provider (pull, resume).
///
/// **Auto-disposed** so one account's signings are never shown to the next one signed in.
///
/// **A failed read is an empty list, not an error on Home.** The section is an addition to
/// the front door; a network blip must not replace the dashboard with an error. The
/// Documents row still opens the sign page, which asks the server itself.
final FutureProvider<List<PendingIenSigning>> pendingIenSigningsProvider =
    FutureProvider.autoDispose<List<PendingIenSigning>>((Ref ref) async {
      try {
        return await ref.watch(pendingIenSigningClientProvider).list();
      } on Object {
        return const <PendingIenSigning>[];
      }
    });
