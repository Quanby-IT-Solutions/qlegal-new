import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/preferred_appointment_sheet.dart';

class _Router implements HttpClientAdapter {
  final List<RequestOptions> sent = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    return ResponseBody.fromString(
      '{}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

Dio _shellLike(HttpClientAdapter a) {
  final Dio dio = Dio()..httpClientAdapter = a;
  dio.interceptors.add(
    ShellInterceptor(
      policy: const NetworkPolicy(),
      connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      client: dio,
      sleep: (Duration _) async {},
    ),
  );
  return dio;
}

RequestDraft _draft({DateTime? preferred, AppointmentPurpose? purpose}) =>
    RequestDraft(
      purpose: purpose ?? AppointmentPurpose.notarization,
      documents: const <RequestDocument>[
        RequestDocument(
          fileObjectIds: <String>['file-1'],
          title: 'Deed of Sale',
          purpose: 'Bank requirement',
        ),
      ],
      mode: SessionMode.remote,
      clientRecordingRequested: false,
      preferredNotarizationAt: preferred,
    );

Future<Map<String, Object?>> _createBody(RequestDraft draft) async {
  final _Router router = _Router();
  try {
    await HttpRequestClient(_shellLike(router)).submit(draft);
  } on Object {
    // The stub answers `{}`; only the posted body matters here.
  }
  final RequestOptions create = router.sent.firstWhere(
    (RequestOptions o) =>
        o.method == 'POST' && o.path.contains('/document-review-requests'),
  );
  return jsonDecode(jsonEncode(create.data)) as Map<String, Object?>;
}

void main() {
  test('scheduledNotarizationAt carries the PHT pick converted to UTC', () async {
    // 17 December 2026, 1:30 PM in Manila is 05:30 UTC.
    final DateTime pick = manilaWallClockToUtc(
      DateTime(2026, 12, 17),
      const TimeOfDay(hour: 13, minute: 30),
    );
    final Map<String, Object?> body = await _createBody(
      _draft(preferred: pick),
    );
    expect(body['scheduledNotarizationAt'], '2026-12-17T05:30:00.000Z');
    // Notarization proposedSlots stay empty, as before; the backend fills them in.
    expect(body['proposedSlots'], isEmpty);
  });

  test('a local-time pick is still sent as UTC', () async {
    final DateTime local = DateTime.utc(2026, 12, 17, 5, 30).toLocal();
    final Map<String, Object?> body = await _createBody(
      _draft(preferred: local),
    );
    expect(body['scheduledNotarizationAt'], '2026-12-17T05:30:00.000Z');
  });

  test('no pick, no scheduledNotarizationAt', () async {
    final Map<String, Object?> body = await _createBody(_draft());
    expect(body.containsKey('scheduledNotarizationAt'), isFalse);
  });

  test('the preferred appointment survives the saved draft', () {
    final RequestDraft draft = _draft(
      preferred: DateTime.utc(2026, 12, 17, 5, 30),
    );
    final RequestDraft back = RequestDraft.fromDraftValues(draft.toDraftValues());
    expect(back.preferredNotarizationAt, DateTime.utc(2026, 12, 17, 5, 30));
    expect(
      draft
          .copyWith(mode: SessionMode.inPerson)
          .withDocument(
            const RequestDocument(
              fileObjectIds: <String>['f2'],
              title: 'b.pdf',
            ),
          )
          .preferredNotarizationAt,
      DateTime.utc(2026, 12, 17, 5, 30),
    );
  });
}
