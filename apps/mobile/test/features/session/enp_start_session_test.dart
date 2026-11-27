import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/session/data/http_session_join.dart';

void main() {
  late Dio dio;
  late List<RequestOptions> calls;
  late String status;
  late String viewer;
  late bool canStart;
  late bool failStart;
  setUp(() {
    calls = [];
    status = 'confirmed';
    viewer = 'enp-1';
    canStart = true;
    failStart = false;
    dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) {
            calls.add(o);
            Object data;
            if (o.path.endsWith('/profile/me')) {
              data = {'id': viewer};
            } else if (o.path.endsWith('/status')) {
              if (failStart) {
                h.reject(
                  DioException(
                    requestOptions: o,
                    response: Response(
                      requestOptions: o,
                      statusCode: 403,
                      data: {'message': 'Cannot start yet'},
                    ),
                  ),
                );
                return;
              }
              expect(o.method, 'PUT');
              expect(o.data, {'status': 'in_session'});
              status = 'in_session';
              data = {'id': 'a1', 'status': status};
            } else if (o.path.endsWith('/lobby-check')) {
              data = {'kind': 'ok', 'participantRole': 'enp'};
            } else {
              data = {
                'id': 'a1',
                'enpId': 'enp-1',
                'status': status,
                'canStart': canStart,
              };
            }
            h.resolve(Response(requestOptions: o, data: data));
          },
        ),
      );
  });
  test(
    'assigned ENP starts confirmed appointment before lobby admission',
    () async {
      final client = HttpSessionJoinClient(dio);
      final decision = await client.startEnpSession('a1');
      expect(decision.gate, LobbyGate.admitted);
      expect(client.hasAdmitted('a1'), isTrue);
      final update = calls.indexWhere((o) => o.path.endsWith('/status'));
      final gate = calls.indexWhere((o) => o.path.endsWith('/lobby-check'));
      expect(update, greaterThanOrEqualTo(0));
      expect(gate, greaterThan(update));
    },
  );
  test(
    'already running sessions are rejoined without starting again',
    () async {
      status = 'in_session';
      await HttpSessionJoinClient(dio).startEnpSession('a1');
      expect(calls.where((o) => o.method == 'PUT'), isEmpty);
    },
  );
  test('a client cannot use the ENP start action', () async {
    viewer = 'client-1';
    await expectLater(
      HttpSessionJoinClient(dio).startEnpSession('a1'),
      throwsA(isA<Object>()),
    );
    expect(calls.where((o) => o.method != 'GET'), isEmpty);
  });
  test('server start window is respected', () async {
    canStart = false;
    await expectLater(
      HttpSessionJoinClient(dio).startEnpSession('a1'),
      throwsA(isA<Object>()),
    );
    expect(calls.where((o) => o.method != 'GET'), isEmpty);
  });
  test('failed start never requests lobby admission or a token', () async {
    failStart = true;
    final client = HttpSessionJoinClient(dio);
    await expectLater(
      client.startEnpSession('a1'),
      throwsA(isA<DioException>()),
    );
    expect(client.hasAdmitted('a1'), isFalse);
    expect(calls.where((o) => o.method == 'POST'), isEmpty);
  });
}
