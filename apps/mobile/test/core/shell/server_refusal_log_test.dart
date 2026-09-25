/// The server's reason survives into a debug log, even though it never reaches a screen.
///
/// FR-GEN-05 keeps provider sentences off the UI, and `QFailure` enforces that by not
/// carrying one. This is the other half: whoever has to fix the failure can still read what
/// the server actually said. The staging refusal that motivated it was
/// `Could not open signing: <vendor fault>`, shown to the user as "Please check the details
/// you entered" and otherwise written down nowhere.
library;

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/shell/network_policy.dart';

DioException refusal({
  required int status,
  required Object? body,
  String path = '/sessions/meetings/m1/documents/d1/initiate-signing',
}) {
  final RequestOptions request = RequestOptions(path: path, method: 'POST');
  return DioException(
    requestOptions: request,
    response: Response<Object?>(
      requestOptions: request,
      statusCode: status,
      data: body,
    ),
    type: DioExceptionType.badResponse,
  );
}

void main() {
  test('carries the server sentence the UI is not allowed to show', () {
    final String line = describeServerRefusal(
      refusal(
        status: 400,
        body: <String, Object?>{
          'message':
              'Could not open signing: DocOnChain rejected the signer list',
        },
      ),
      FailureMapper.of(FailureKind.validation),
    );

    expect(line, contains('POST'));
    expect(line, contains('initiate-signing'));
    expect(line, contains('400'));
    expect(line, contains('validation'));
    expect(
      line,
      contains('Could not open signing: DocOnChain rejected the signer list'),
    );
  });

  test('falls back through error and detail before stringifying the body', () {
    expect(
      describeServerRefusal(
        refusal(status: 422, body: <String, Object?>{'error': 'bad email'}),
        FailureMapper.of(FailureKind.validation),
      ),
      contains('bad email'),
    );
    expect(
      describeServerRefusal(
        refusal(
          status: 409,
          body: <String, Object?>{'detail': 'already signed'},
        ),
        FailureMapper.of(FailureKind.conflict),
      ),
      contains('already signed'),
    );
  });

  test('a body-less failure still names what went wrong', () {
    final RequestOptions request = RequestOptions(path: '/x', method: 'GET');
    final String line = describeServerRefusal(
      DioException(
        requestOptions: request,
        type: DioExceptionType.receiveTimeout,
      ),
      FailureMapper.of(FailureKind.timeout),
    );

    // The case that produced "The connection is slow at the moment" with nothing behind it.
    expect(line, contains('timeout'));
    expect(line, contains('receiveTimeout'));
  });

  test('bounds a flood so one HTML error page cannot bury the log', () {
    final String line = describeServerRefusal(
      refusal(status: 500, body: <String, Object?>{'message': 'x' * 5000}),
      FailureMapper.of(FailureKind.server),
    );

    expect(line.length, lessThan(600));
    expect(line, endsWith('…'));
  });

  test('collapses newlines so one refusal stays one log line', () {
    final String line = describeServerRefusal(
      refusal(
        status: 400,
        body: <String, Object?>{'message': 'line one\nline two\n\tindented'},
      ),
      FailureMapper.of(FailureKind.validation),
    );

    expect(line, isNot(contains('\n')));
    expect(line, contains('line one line two indented'));
  });
}
