import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/data/models/user_model.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// MQA-10, iOS 2026-11-03: the notary opened a sealed session from its review card and
/// was asked for the camera and then the location before the notarized document showed.
/// The lobby asked the server whether the session was over only after its device checks.

class _Server implements HttpClientAdapter {
  _Server({required this.ended});

  final bool ended;
  final List<String> called = <String>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    called.add(options.path);
    final String body = options.path.endsWith('/appointments/appt-1')
        ? jsonEncode(<String, Object?>{
            'id': 'appt-1',
            'enpId': 'enp-1',
            'clientId': 'client-1',
            'status': ended ? 'ended' : 'confirmed',
            'sessionMode': 'remote',
          })
        : options.path.endsWith('/sessions/lobby-check') && ended
        ? jsonEncode(<String, Object?>{
            'kind': 'wrong_status',
            'status': 'ended',
          })
        : '{}';
    return ResponseBody.fromString(
      body,
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _CountingMedia implements MediaDeviceProbe {
  int cameras = 0;
  @override
  Future<CheckResult> camera() async {
    cameras++;
    return const CheckResult.passed(ReadinessCheck.camera);
  }

  @override
  Future<CheckResult> microphone() async =>
      const CheckResult.passed(ReadinessCheck.microphone);
  @override
  Future<bool> openSettings() async => true;
}

class _Online implements ConnectivityProbe {
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

class _BatteryOk implements BatteryProbe {
  const _BatteryOk();
  @override
  Future<CheckResult> level() async =>
      const CheckResult.passed(ReadinessCheck.battery);
}

void main() {
  late SharedPreferences prefs;
  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  Future<({_Server server, _CountingMedia media})> open(
    WidgetTester tester, {
    required bool ended,
  }) async {
    tester.view.physicalSize = const Size(402, 874);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final _Server server = _Server(ended: ended);
    final _CountingMedia media = _CountingMedia();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          dioProvider.overrideWithValue(Dio()..httpClientAdapter = server),
          currentUserProvider.overrideWithValue(
            const UserModel(id: 'enp-1', name: 'E', email: 'e@x.ph'),
          ),
          mediaDeviceProbeProvider.overrideWithValue(media),
          connectivityProbeProvider.overrideWithValue(_Online()),
          batteryProbeProvider.overrideWithValue(const _BatteryOk()),
          sharedPreferencesProvider.overrideWithValue(prefs),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: const SessionLobbyRoute(appointmentId: 'appt-1'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return (server: server, media: media);
  }

  testWidgets('an ended session asks for no camera and no location', (
    WidgetTester tester,
  ) async {
    final r = await open(tester, ended: true);
    expect(r.media.cameras, 0, reason: 'no camera prompt');
    expect(
      r.server.called.where((String p) => p.contains('/sessions/location')),
      isEmpty,
      reason: 'no location check',
    );
    expect(
      r.server.called.where((String p) => p.endsWith('/sessions/lobby-check')),
      hasLength(1),
    );
  });

  testWidgets('a session still to come runs its checks, asking the gate once', (
    WidgetTester tester,
  ) async {
    final r = await open(tester, ended: false);
    expect(r.media.cameras, 1);
    expect(
      r.server.called.where((String p) => p.endsWith('/sessions/lobby-check')),
      hasLength(1),
    );
  });
}
