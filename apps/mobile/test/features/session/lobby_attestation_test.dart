import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/lobby_attestation_client.dart';
import 'package:mobile/features/session/presentation/widgets/session_lobby_acknowledgment.dart';

/// Two principals and a witness on one signable document, plus a plain attachment.
Dio _dio(List<RequestOptions> calls, {List<Object?> filed = const []}) => Dio()
  ..interceptors.add(
    InterceptorsWrapper(
      onRequest: (RequestOptions o, RequestInterceptorHandler h) {
        calls.add(o);
        h.resolve(
          Response<Object?>(
            requestOptions: o,
            data: o.path.endsWith('/attachments')
                ? [
                    {'fileObjectId': 'd1', 'quicksignProjectId': 'p'},
                    {'fileObjectId': 'd2'},
                  ]
                : o.path.endsWith('/signers')
                ? {
                    'signers': [
                      {'userId': 'a', 'role': 'principal'},
                      {'userId': 'b', 'role': 'principal'},
                      {'userId': 'w', 'role': 'witness'},
                    ],
                  }
                : o.path.endsWith('/ien-attestations')
                ? {'attestations': filed}
                : {'content': 'I certify the affiants appeared.'},
          ),
        );
      },
    ),
  );

void main() {
  late List<RequestOptions> calls;
  setUp(() => calls = <RequestOptions>[]);

  test('the preview asks for the multiple-signer wording', () async {
    final LobbyAcknowledgment? found = await LobbyAttestationClient(
      () => _dio(calls),
    ).load('a1', role: 'enp', viewerId: 'e');

    expect(found!.isRecorded, isFalse);
    expect(
      calls
          .singleWhere((o) => o.path.endsWith('/ien-attestation-preview'))
          .queryParameters,
      containsPair('signerCount', 'multiple'),
    );
  });

  test('recording sends the count, once per signable document', () async {
    await LobbyAttestationClient(
      () => _dio(calls),
    ).record('a1', role: 'enp', viewerId: 'e', editedText: ' My words ');

    final RequestOptions post = calls.singleWhere((o) => o.method == 'POST');
    expect(post.data, containsPair('documentFileId', 'd1'));
    expect(post.data, containsPair('signerCount', 'multiple'));
    expect(post.data, containsPair('acknowledgmentText', 'My words'));
  });

  test('a statement already filed is not filed over', () async {
    final LobbyAttestationClient client = LobbyAttestationClient(
      () => _dio(
        calls,
        filed: <Object?>[
          {'userId': 'e', 'role': 'enp', 'acknowledgmentText': 'Filed.'},
        ],
      ),
    );

    final LobbyAcknowledgment? found = await client.load(
      'a1',
      role: 'enp',
      viewerId: 'e',
    );
    await client.record('a1', role: 'enp', viewerId: 'e');

    expect(found!.isRecorded, isTrue);
    expect(found.text, 'Filed.');
    expect(calls.where((o) => o.method == 'POST'), isEmpty);
  });

  testWidgets('the row opens the statement and ticks', (
    WidgetTester tester,
  ) async {
    bool? ticked;
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: Scaffold(
          body: SessionLobbyAcknowledgment(
            statement: 'I certify the affiants appeared.',
            acknowledged: false,
            onChanged: (bool value) => ticked = value,
          ),
        ),
      ),
    );
    await tester.tap(find.text('Show full statement'));
    await tester.pump();
    expect(find.text('Hide full statement'), findsOneWidget);
    await tester.tap(find.byKey(const Key('lobby-attestation-check')));
    expect(ticked, isTrue);
  });
}
