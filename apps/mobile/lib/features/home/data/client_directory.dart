import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/request/data/notary_directory.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/open_slots.dart';
import 'package:mobile/services/api/api_client.dart';

/// The client home's ENP and lawyer directory, and one person's open times.
///
/// The same two routes web's booking reads: `GET /appointments/directory` with a
/// `purpose` (notarization lists commissioned ENPs; consultation lists lawyers and ENPs who
/// offer consultation), and `GET /appointments/enp-open-slots` with the same purpose, which
/// reads that purpose's own weekly schedule.
abstract interface class ClientDirectory {
  Future<List<NotaryOption>> list(AppointmentPurpose purpose);

  Future<LawyerOpenSlots> openSlots(String enpId, AppointmentPurpose purpose);
}

class HttpClientDirectory implements ClientDirectory {
  const HttpClientDirectory(this._dio);

  final Dio _dio;

  static String get directoryEndpoint =>
      '${ApiConstants.versionedUrl}/appointments/directory';

  static String get openSlotsEndpoint =>
      '${ApiConstants.versionedUrl}/appointments/enp-open-slots';

  @override
  Future<List<NotaryOption>> list(AppointmentPurpose purpose) async {
    final Response<Object?> response = await _dio.get<Object?>(
      directoryEndpoint,
      queryParameters: <String, Object?>{'purpose': purpose.wireName},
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
  Future<LawyerOpenSlots> openSlots(
    String enpId,
    AppointmentPurpose purpose,
  ) async {
    final Response<Object?> response = await _dio.get<Object?>(
      openSlotsEndpoint,
      queryParameters: <String, Object?>{
        'enpId': enpId,
        'purpose': purpose.wireName,
      },
    );
    return LawyerOpenSlots.fromJson(response.data) ??
        (throw FailureMapper.of(FailureKind.server));
  }
}

final Provider<ClientDirectory> clientDirectoryProvider =
    Provider<ClientDirectory>(
      (Ref ref) => HttpClientDirectory(ref.watch(dioProvider)),
    );

/// One purpose's listing. Notarization is ENPs only; consultation is lawyers plus the
/// ENPs who offer consultation (the server decides both).
final directoryListingProvider = FutureProvider.autoDispose
    .family<List<NotaryOption>, AppointmentPurpose>(
      (Ref ref, AppointmentPurpose purpose) =>
          ref.watch(clientDirectoryProvider).list(purpose),
    );

/// Home's "Our ENPs": everyone a client can book, ENPs first, each person once.
final FutureProvider<List<NotaryOption>> homeDirectoryProvider =
    FutureProvider.autoDispose<List<NotaryOption>>((Ref ref) async {
      final List<List<NotaryOption>> lists =
          await Future.wait(<Future<List<NotaryOption>>>[
            ref.watch(
              directoryListingProvider(AppointmentPurpose.notarization).future,
            ),
            ref.watch(
              directoryListingProvider(AppointmentPurpose.consultation).future,
            ),
          ]);
      return onlineFirst(mergeDirectoryListings(lists[0], lists[1]));
    });

/// Online people first; everyone else keeps the order they came in. The directory has no
/// last-seen time (NotaryDirectoryEntrySchema carries only isOnline), so offline people
/// cannot be ordered by how recently they were online.
List<NotaryOption> onlineFirst(List<NotaryOption> people) => <NotaryOption>[
  for (final NotaryOption p in people)
    if (p.isOnline) p,
  for (final NotaryOption p in people)
    if (!p.isOnline) p,
];

/// [notarization] then [consultation], without repeating a person in both.
List<NotaryOption> mergeDirectoryListings(
  List<NotaryOption> notarization,
  List<NotaryOption> consultation,
) {
  final Set<String> seen = <String>{};
  return <NotaryOption>[
    for (final NotaryOption n in <NotaryOption>[
      ...notarization,
      ...consultation,
    ])
      if (seen.add(n.id)) n,
  ];
}

/// One person's open times for one purpose. Read fresh each time the Book sheet asks.
final openSlotsForProvider = FutureProvider.autoDispose
    .family<LawyerOpenSlots, ({String enpId, AppointmentPurpose purpose})>(
      (Ref ref, ({String enpId, AppointmentPurpose purpose}) key) =>
          ref.watch(clientDirectoryProvider).openSlots(key.enpId, key.purpose),
    );
