import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/request/data/notary_directory.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/open_slots.dart';
import 'package:mobile/services/api/api_client.dart';

final lawyerBookingProvider = Provider<LawyerBooking>(
  (Ref ref) => HttpLawyerBooking(ref.watch(dioProvider)),
);

/// Lawyers who take consultations, read when the lawyer step first shows its list.
final consultationLawyersProvider =
    FutureProvider.autoDispose<List<NotaryOption>>(
      (Ref ref) => ref.watch(lawyerBookingProvider).lawyers(),
    );

/// One lawyer's open times. Read fresh each time the time step opens for them, because
/// another client may have taken a time since.
final lawyerOpenSlotsProvider = FutureProvider.autoDispose
    .family<LawyerOpenSlots, String>(
      (Ref ref, String lawyerId) =>
          ref.watch(lawyerBookingProvider).openSlots(lawyerId),
    );

/// Choosing a lawyer for a consultation, and when (CON-22).
///
/// The web's Find a Lawyer reads the same two routes: the directory with
/// `listing: "lawyers"`, and one lawyer's open times.
abstract interface class LawyerBooking {
  /// Lawyers who take consultations.
  Future<List<NotaryOption>> lawyers();

  /// [lawyerId]'s open times for the next two weeks.
  Future<LawyerOpenSlots> openSlots(String lawyerId);
}

class HttpLawyerBooking implements LawyerBooking {
  const HttpLawyerBooking(this._dio);

  final Dio _dio;

  static String get directoryEndpoint =>
      '${ApiConstants.versionedUrl}/appointments/directory';

  static String get openSlotsEndpoint =>
      '${ApiConstants.versionedUrl}/appointments/enp-open-slots';

  @override
  Future<List<NotaryOption>> lawyers() async {
    final Response<Object?> response = await _dio.get<Object?>(
      directoryEndpoint,
      queryParameters: <String, Object?>{'listing': 'lawyers'},
    );
    final Object? body = response.data;
    if (body is! List) return const <NotaryOption>[];
    return body
        .whereType<Map<String, Object?>>()
        .map(HttpNotaryDirectory.parseEntry)
        .nonNulls
        .toList();
  }

  @override
  Future<LawyerOpenSlots> openSlots(String lawyerId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      openSlotsEndpoint,
      queryParameters: <String, Object?>{'enpId': lawyerId},
    );
    // An answer without a slot list is not "no times": saying the lawyer is fully booked
    // when the server said something else would send the client away for nothing.
    return LawyerOpenSlots.fromJson(response.data) ??
        (throw FailureMapper.of(FailureKind.server));
  }
}
