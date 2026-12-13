import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/session/data/ien_attestation_client.dart';

/// Answers each request by path, and records what was asked.
class _Server implements HttpClientAdapter {
  _Server(this.routes);

  final Map<String, Object?> routes;
  final List<RequestOptions> asked = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    asked.add(options);
    final String key = routes.keys.firstWhere(
      (String suffix) => options.uri.path.endsWith(suffix),
      orElse: () => '',
    );
    return ResponseBody.fromString(
      jsonEncode(routes[key]),
      key.isEmpty ? 404 : 200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

/// MQA-5 F2 — a backend without the viewer fields still tells the client what it owes.
///
/// `dev`, `staging` and production answer `GET .../ien-attestations` with the list alone
/// (`attestationRequired`, `attestations`, `requiredRoles`). Read as before, that was no
/// role and nothing outstanding: the phone offered Sign now and the server refused it with
/// "Acknowledge the notarial certification before signing this document" (walked on
/// stg-qlegal-docusign, 2026-10-27).
void main() {
  const String me = 'user-client';
  const String statement = 'By proceeding, I certify that I have reviewed it.';

  Map<String, Object?> listWithout({
    List<Map<String, Object?>> rows = const <Map<String, Object?>>[],
    bool required_ = true,
  }) => <String, Object?>{
    'attestationRequired': required_,
    'signingMode': 'live',
    'attestations': rows,
    'requiredRoles': <String>['enp', 'principal'],
  };

  const Map<String, Object?> signers = <String, Object?>{
    'signers': <Map<String, Object?>>[
      <String, Object?>{'userId': me, 'role': 'principal'},
      <String, Object?>{'userId': 'user-enp', 'role': 'notary'},
    ],
  };

  (HttpIenAttestationClient, _Server) clientWith(Map<String, Object?> list) {
    final _Server server = _Server(<String, Object?>{
      '/ien-attestations': list,
      '/profile/me': <String, Object?>{'id': me, 'email': 'c@example.com'},
      '/signers': signers,
      '/ien-attestation-preview': <String, Object?>{'content': statement},
      '/ien-attestation': list,
    });
    final Dio dio = Dio(BaseOptions(baseUrl: 'https://api.test'))
      ..httpClientAdapter = server;
    return (HttpIenAttestationClient(dio), server);
  }

  test(
    'the client owes the principal statement, in the server\'s words',
    () async {
      final (HttpIenAttestationClient client, _Server server) = clientWith(
        listWithout(),
      );
      final SignerAttestation owed = await client.read(
        appointmentId: 'apt-1',
        documentFileId: 'doc-1',
      );
      expect(owed.isOutstanding, isTrue);
      expect(owed.role, 'principal');
      expect(owed.text, statement);
      final RequestOptions preview = server.asked.last;
      expect(preview.uri.path, endsWith('/ien-attestation-preview'));
      expect(preview.queryParameters['role'], 'principal');
    },
  );

  test(
    'a recorded row in the client\'s own capacity is not asked for twice',
    () async {
      final (HttpIenAttestationClient client, _Server server) = clientWith(
        listWithout(
          rows: <Map<String, Object?>>[
            <String, Object?>{'userId': me, 'role': 'principal'},
          ],
        ),
      );
      final SignerAttestation done = await client.read(
        appointmentId: 'apt-1',
        documentFileId: 'doc-1',
      );
      expect(done.isOutstanding, isFalse);
      expect(done.acknowledged, isTrue);
      expect(
        server.asked.where(
          (RequestOptions r) => r.uri.path.endsWith('/ien-attestation-preview'),
        ),
        isEmpty,
      );
    },
  );

  test('someone else\'s row does not count for the client', () async {
    final (HttpIenAttestationClient client, _) = clientWith(
      listWithout(
        rows: <Map<String, Object?>>[
          <String, Object?>{'userId': 'user-enp', 'role': 'enp'},
        ],
      ),
    );
    final SignerAttestation owed = await client.read(
      appointmentId: 'apt-1',
      documentFileId: 'doc-1',
    );
    expect(owed.isOutstanding, isTrue);
  });

  test('a session that needs no statement asks nothing more', () async {
    final (HttpIenAttestationClient client, _Server server) = clientWith(
      listWithout(required_: false),
    );
    final SignerAttestation none = await client.read(
      appointmentId: 'apt-1',
      documentFileId: 'doc-1',
    );
    expect(none.isOutstanding, isFalse);
    expect(server.asked, hasLength(1));
  });

  test('a backend with the viewer fields is read exactly as before', () async {
    final (
      HttpIenAttestationClient client,
      _Server server,
    ) = clientWith(<String, Object?>{
      'attestationRequired': true,
      'viewerRole': 'principal',
      'viewerAcknowledgmentText': statement,
      'viewerAcknowledged': false,
    });
    final SignerAttestation owed = await client.read(
      appointmentId: 'apt-1',
      documentFileId: 'doc-1',
    );
    expect(owed.isOutstanding, isTrue);
    expect(server.asked, hasLength(1));
  });

  group('the pre-signed uploader who is not on the roster', () {
    (HttpIenAttestationClient, _Server) uploader({
      String clientId = me,
      String signingMode = 'pre_signed',
    }) {
      final _Server server = _Server(<String, Object?>{
        '/ien-attestations': <String, Object?>{
          ...listWithout(),
          'signingMode': signingMode,
        },
        '/profile/me': <String, Object?>{'id': me},
        '/signers': <String, Object?>{'signers': <Object?>[]},
        '/appointments/apt-1': <String, Object?>{'clientId': clientId},
        '/ien-attestation-preview': <String, Object?>{'content': statement},
      });
      final Dio dio = Dio(BaseOptions(baseUrl: 'https://api.test'))
        ..httpClientAdapter = server;
      return (HttpIenAttestationClient(dio), server);
    }

    Future<SignerAttestation> read(HttpIenAttestationClient client) =>
        client.read(appointmentId: 'apt-1', documentFileId: 'doc-1');

    test('owes the principal statement', () async {
      final (HttpIenAttestationClient client, _) = uploader();
      final SignerAttestation owed = await read(client);
      expect(owed.role, 'principal');
      expect(owed.isOutstanding, isTrue);
      expect(owed.text, statement);
    });

    test('is the booking client only', () async {
      final (HttpIenAttestationClient client, _) = uploader(
        clientId: 'someone-else',
      );
      expect((await read(client)).role, isNull);
    });

    test('does not apply to a live document', () async {
      final (HttpIenAttestationClient client, _Server server) = uploader(
        signingMode: 'live',
      );
      expect((await read(client)).role, isNull);
      expect(
        server.asked.where(
          (RequestOptions r) => r.uri.path.endsWith('/appointments/apt-1'),
        ),
        isEmpty,
      );
    });
  });

  test('recording on such a backend leaves the statement given', () async {
    final (HttpIenAttestationClient client, _) = clientWith(listWithout());
    final SignerAttestation given = await client.record(
      appointmentId: 'apt-1',
      documentFileId: 'doc-1',
      role: 'principal',
    );
    expect(given.isOutstanding, isFalse);
    expect(given.role, 'principal');
  });
}
