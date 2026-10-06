import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';

import 'wir14_test.dart' show shellLike;

/// CON-4 (PAL-55) — a consultation carries no upload cap.
///
/// A consultation is created with `skipTotalSizeLimit: true`, so a cap on it limits
/// nothing, yet `estimateConsultationSessionTokenCharge` adds a Qredit when the cap is 50.
/// Web omits the key for a consultation (`principal-upload-document-form.tsx`); these pin
/// the phone to the same, including for a 50 MB choice carried over from a notarisation.
void main() {
  Future<Map<String, Object?>> submitted(RequestDraft draft) async {
    final _Captured captured = _Captured();
    await HttpRequestClient(shellLike(captured)).submit(draft);
    return jsonDecode(jsonEncode(captured.options.single.data))
        as Map<String, Object?>;
  }

  test(
    'CON4-T01: a consultation create body has no uploadLimitMb key',
    () async {
      final Map<String, Object?> body = await submitted(
        const RequestDraft(
          purpose: AppointmentPurpose.consultation,
          consultationDurationMinutes: 30,
          mode: SessionMode.remote,
          uploadLimitMb: uploadLimitMaxMb,
        ),
      );
      expect(body.containsKey('uploadLimitMb'), isFalse);
    },
  );

  test('CON4-T02: a notarisation at 50 MB still sends it', () async {
    final Map<String, Object?> body = await submitted(
      const RequestDraft(
        purpose: AppointmentPurpose.notarization,
        mode: SessionMode.remote,
        clientRecordingRequested: false,
        uploadLimitMb: uploadLimitMaxMb,
        bookingDocumentIds: <String>['f1'],
      ),
    );
    expect(body['uploadLimitMb'], uploadLimitMaxMb);
  });

  test(
    'CON4-T03: switching a 50 MB draft to a consultation resets the cap',
    () {
      const RequestDraft notarisation = RequestDraft(
        purpose: AppointmentPurpose.notarization,
        uploadLimitMb: uploadLimitMaxMb,
      );
      expect(
        notarisation.withPurpose(AppointmentPurpose.consultation).uploadLimitMb,
        uploadLimitBaseMb,
      );
    },
  );
}

/// Records what the client posted, and answers like the server would.
class _Captured implements HttpClientAdapter {
  final List<RequestOptions> options = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    this.options.add(options);
    return ResponseBody.fromString(
      '{"id":"a9","referenceNumber":"APT-9"}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
