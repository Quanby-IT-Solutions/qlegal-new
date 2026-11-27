import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/delivery/data/document_verifier.dart';
import 'package:mobile/features/delivery/domain/verification_outcome.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter(this.respond);

  final ({int status, Object body}) Function(RequestOptions) respond;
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
    final ({int status, Object body}) reply = respond(options);
    return ResponseBody.fromString(
      jsonEncode(reply.body),
      reply.status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

Map<String, Object?> _verified({bool voided = false}) => <String, Object?>{
  'status': 'verified',
  'verificationSessionId': 'V-20261128-ABCDE',
  'checkedAt': '2026-11-28T00:00:00.000Z',
  'verificationCode': 'QS-AB12C-DE34F',
  'document': <String, Object?>{
    'title': 'Deed of Sale',
    'documentType': 'Acknowledgment',
    'notarizedAt': '2026-11-20T02:00:00.000Z',
    'sealedAt': '2026-11-20T03:00:00.000Z',
  },
  'parties': <Object?>[],
  'notary': <String, Object?>{'name': 'Atty. Reyes', 'rollNumber': '12345'},
  'enbEntryNumber': '1-2-11-2026',
  'notarialRegistryId': null,
  'scSyncStatus': 'pending',
  'entryVoided': voided,
};

void main() {
  group('qsignVerificationCode', () {
    test('accepts the prefixed form in any case or spacing', () {
      expect(qsignVerificationCode('QS-AB12C-DE34F'), 'QS-AB12C-DE34F');
      expect(qsignVerificationCode(' qs ab12c de34f '), 'QS-AB12C-DE34F');
      expect(qsignVerificationCode('QSAB12CDE34F'), 'QS-AB12C-DE34F');
    });

    test('leaves bare and legacy codes to the legacy route', () {
      expect(qsignVerificationCode('AB12CDE34F'), isNull);
      expect(qsignVerificationCode('DOC-123456'), isNull);
      expect(qsignVerificationCode(''), isNull);
    });
  });

  group('HttpDocumentVerifier', () {
    test('checks a QS code with GET /document-verification/{code}', () async {
      final _Adapter adapter = _Adapter(
        (_) => (status: 200, body: _verified()),
      );
      final Dio dio = Dio()..httpClientAdapter = adapter;

      final VerificationResult result = await HttpDocumentVerifier(
        dio,
      ).verifyByCode('qs-ab12c-de34f');

      expect(adapter.sent.single.method, 'GET');
      expect(
        adapter.sent.single.uri.path,
        endsWith('/document-verification/QS-AB12C-DE34F'),
      );
      expect(adapter.sent.single.uri.queryParameters['via'], 'entry');
      expect(result.outcome, VerificationOutcome.verified);
      expect(result.documentCode, 'QS-AB12C-DE34F');
      expect(result.title, 'Deed of Sale');
      expect(result.notaryName, 'Atty. Reyes');
      expect(result.actNumber, '1-2-11-2026');
      expect(result.executedAt, DateTime.parse('2026-11-20T02:00:00.000Z'));
    });

    test('reads a not_found answer as not verified', () async {
      final _Adapter adapter = _Adapter(
        (_) => (
          status: 200,
          body: <String, Object?>{
            'status': 'not_found',
            'verificationSessionId': 'V-1',
            'checkedAt': '2026-11-28T00:00:00.000Z',
            'scannedCode': 'QS-AB12C-DE34F',
          },
        ),
      );
      final VerificationResult result = await HttpDocumentVerifier(
        Dio()..httpClientAdapter = adapter,
      ).verifyByCode('QS-AB12C-DE34F');
      expect(result.outcome, VerificationOutcome.notVerified);
    });

    test('a voided notarial entry is not verified', () async {
      final _Adapter adapter = _Adapter(
        (_) => (status: 200, body: _verified(voided: true)),
      );
      final VerificationResult result = await HttpDocumentVerifier(
        Dio()..httpClientAdapter = adapter,
      ).verifyByCode('QS-AB12C-DE34F');
      expect(result.outcome, VerificationOutcome.notVerified);
    });

    test('a failed QS check is could-not-check, never a negative', () async {
      final _Adapter adapter = _Adapter(
        (_) => (status: 429, body: <String, Object?>{'message': 'slow down'}),
      );
      final VerificationResult result = await HttpDocumentVerifier(
        Dio()..httpClientAdapter = adapter,
      ).verifyByCode('QS-AB12C-DE34F');
      expect(result.outcome, VerificationOutcome.couldNotCheck);
    });

    test('falls back to the legacy POST for a non-QS code', () async {
      final _Adapter adapter = _Adapter(
        (_) => (
          status: 200,
          body: <String, Object?>{'isValid': true, 'enpName': 'Atty. Cruz'},
        ),
      );
      final VerificationResult result = await HttpDocumentVerifier(
        Dio()..httpClientAdapter = adapter,
      ).verifyByCode('LEGACY123');

      expect(adapter.sent.single.method, 'POST');
      expect(adapter.sent.single.uri.path, endsWith('/verify/document'));
      expect(adapter.sent.single.data, <String, String>{'code': 'LEGACY123'});
      expect(result.outcome, VerificationOutcome.verified);
      expect(result.notaryName, 'Atty. Cruz');
    });
  });
}
