import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/services/api/api_client.dart';
import 'enp_appointments.dart';

final enpDashboardClientProvider = Provider(
  (ref) => EnpDashboardClient(ref.watch(dioProvider)),
);
final enpDashboardProvider = FutureProvider.autoDispose(
  (ref) => ref.watch(enpDashboardClientProvider).load(),
);

class EnpDashboardClient {
  EnpDashboardClient(this.dio);
  final Dio dio;
  Future<Object?> get(String path, {Map<String, dynamic>? query}) async =>
      (await dio.get<Object?>(
        '${ApiConstants.versionedUrl}$path',
        queryParameters: query,
      )).data;
  Future<DashboardData> load() async {
    final profile = Map<String, dynamic>.from(await get('/profile/me') as Map);
    if (profile['role'] != 'enp') {
      throw StateError('Dashboard is available to ENP accounts.');
    }
    final sections = <String, Object?>{};
    final errors = <String, String>{};
    Future<void> read(
      String key,
      String path, {
      Map<String, dynamic>? query,
    }) async {
      try {
        sections[key] = await get(path, query: query);
      } catch (error) {
        errors[key] = enpError(error);
      }
    }

    await Future.wait([
      read('appointments', '/appointments', query: {'page': 1, 'limit': 100}),
      read('tokens', '/tokens'),
      read('maintenance', '/maintenance/notices'),
      if (profile['commissionApplicationsModuleEnabled'] == true)
        read('commissions', '/enp-commission-applications/mine'),
      if (profile['lmsCertificationEnabled'] == true)
        read('certificate', '/integration/lms/training/certificate'),
    ]);
    return DashboardData(profile, sections, errors);
  }

  Future<void> syncCertificate() async {
    await dio.post<Object?>(
      '${ApiConstants.versionedUrl}/integration/lms/training/sync-completion',
    );
  }

  Future<List<int>> certificatePdf() async => (await dio.get<List<int>>(
    '${ApiConstants.versionedUrl}/integration/lms/training/certificate/download',
    options: Options(responseType: ResponseType.bytes),
  )).data!;
}

class DashboardData {
  DashboardData(this.profile, this.sections, this.errors);
  final Map<String, dynamic> profile;
  final Map<String, Object?> sections;
  final Map<String, String> errors;
  Map<String, dynamic> map(String key) => sections[key] is Map
      ? Map<String, dynamic>.from(sections[key] as Map)
      : {};
  List<Map<String, dynamic>> list(String key) => mapList(sections[key] ?? []);
  List<EnpRecord> get appointments =>
      mapList(map('appointments')['items'] ?? []).map(EnpRecord.new).toList();
  Map<String, dynamic> get counts => Map<String, dynamic>.from(
    map('appointments')['statusCounts'] as Map? ?? {},
  );
  List<EnpRecord> get quoted => appointments
      .where(
        (a) =>
            (a.data['quoteTotalPhp'] as num? ?? 0) > 0 &&
            !['cancelled', 'declined'].contains(a.status),
      )
      .toList();
  num get earnings =>
      quoted.fold<num>(0, (sum, a) => sum + (a.data['quoteTotalPhp'] as num));
  List<EnpRecord> upcoming(DateTime now) =>
      (appointments
              .where(
                (a) =>
                    !['cancelled', 'declined', 'ended'].contains(a.status) &&
                    (a
                            .date('scheduledAt')
                            ?.isBefore(
                              now.subtract(const Duration(hours: 1)),
                            ) ==
                        false),
              )
              .toList()
            ..sort(
              (a, b) =>
                  a.date('scheduledAt')!.compareTo(b.date('scheduledAt')!),
            ))
          .take(4)
          .toList();

  /// Documents by what they are, for the "Document type overview" donut (UI pass 1014).
  ///
  /// **The server's `documentTypeOverview` is not used.** It labelled each slice with the
  /// request's *title*, so a lawyer saw "IEN test 20261014-082646" three times instead of
  /// kinds of document. Here each non-cancelled, non-declined appointment contributes the
  /// instrument the lawyer or client named on its files (`files[].documentType`, one per
  /// file); with no file naming one, the record's own `documentType`; then its
  /// `notarizationType` (acknowledgment, jurat, ...); then `consultation`; and finally the
  /// empty key, which the screen draws as "Other". Keys are returned as the data carries
  /// them, so the screen can localise the known notarisation kinds.
  ///
  /// Counts cover the appointments the dashboard loaded (the first 100), as every other
  /// figure computed from [appointments] does. At most [maxSlices] slices: the smallest
  /// are folded into the empty key so a long tail does not become an unreadable legend.
  List<({String key, int value})> documentTypeCounts({int maxSlices = 6}) {
    final counts = <String, int>{};
    void add(String key) => counts[key] = (counts[key] ?? 0) + 1;
    String clean(Object? v) => v is String ? v.trim() : '';
    for (final a in appointments) {
      if (['cancelled', 'declined'].contains(a.status)) continue;
      final named = [
        for (final f in a.data['files'] is List ? a.data['files'] as List : [])
          if (f is Map && clean(f['documentType']).isNotEmpty)
            clean(f['documentType']),
      ];
      if (named.isNotEmpty) {
        named.forEach(add);
        continue;
      }
      final direct = clean(a.data['documentType']);
      final kind = clean(a.data['notarizationType']);
      add(
        direct.isNotEmpty
            ? direct
            : kind.isNotEmpty
            ? kind
            : a.isConsultation
            ? 'consultation'
            : '',
      );
    }
    final rows = counts.entries.toList()
      ..sort((x, y) {
        // The empty key always sorts last, whatever its count.
        if (x.key.isEmpty != y.key.isEmpty) return x.key.isEmpty ? 1 : -1;
        final byValue = y.value.compareTo(x.value);
        return byValue != 0 ? byValue : x.key.compareTo(y.key);
      });
    final shown = <String, int>{};
    for (final e in rows) {
      if (e.key.isNotEmpty && shown.length < maxSlices - 1) {
        shown[e.key] = e.value;
      } else {
        shown[''] = (shown[''] ?? 0) + e.value;
      }
    }
    return [for (final e in shown.entries) (key: e.key, value: e.value)];
  }

  List<({DateTime month, num amount})> monthly(DateTime now) =>
      List.generate(6, (i) {
        final month = DateTime(now.year, now.month - 5 + i);
        return (
          month: month,
          amount: quoted
              .where(
                (a) =>
                    a.date('scheduledAt')?.year == month.year &&
                    a.date('scheduledAt')?.month == month.month,
              )
              .fold<num>(0, (sum, a) => sum + (a.data['quoteTotalPhp'] as num)),
        );
      });
  List<String> get missingCredentials =>
      {
            'rollNumber': 'Roll of Attorneys no.',
            'rollDate': 'Commission start date',
            'commissionNumber': 'NPN',
            'commissionExpiry': 'Commission valid until',
            'ptrNumber': 'PTR no.',
            'ptrLocation': 'PTR place',
            'ptrDate': 'PTR date',
            'ibpNumber': 'IBP membership no.',
            'ibpDate': 'IBP date',
            'mclePeriod': 'MCLE compliance note',
            'mcleNumber': 'MCLE compliance no.',
            'mcleDate': 'MCLE date',
            'officeAddress': 'Business / notary address',
            'commissionArea': 'Commission area',
          }.entries
          .where(
            (e) =>
                '${profile[e.key] ?? (e.key == 'commissionArea' ? profile['regionProvinceCity'] : null) ?? ''}'
                    .trim()
                    .isEmpty,
          )
          .map((e) => e.value)
          .toList();
}
