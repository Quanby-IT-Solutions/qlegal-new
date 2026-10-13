import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/data/models/user_model.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/domain/session_entry.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/features/notifications/domain/record_alerts.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/domain/session_appointment.dart';
import 'package:mobile/features/session/domain/session_path.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// IEN-1 — an in-person appointment never opens the video lobby.
///
/// The rule is `signerUsesIenSigningPath` on the contract
/// (`packages/contracts/src/modules/v1/appointments/session-mode.ts:29-35`); the hybrid
/// viewer's appearance is `clientAppearanceMode` on `AppointmentSchema`, applied only to
/// the booking client (`viewerIsHybridIenBookingClient`, web `meeting-access.ts`).

class _Appointment implements HttpClientAdapter {
  _Appointment(this.mode, {this.appearance});

  final String? mode;
  final String? appearance;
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
            'enpId': 'enp-9',
            'clientId': 'client-1',
            'status': 'confirmed',
            'sessionMode': ?mode,
            'clientAppearanceMode': ?appearance,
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
  group('IEN1 — the decision', () {
    test('remote is the video lobby', () {
      expect(sessionPathFor(SessionMode.remote), SessionPath.videoLobby);
    });
    test('in person is the sign page whatever the appearance', () {
      expect(sessionPathFor(SessionMode.inPerson), SessionPath.inPerson);
      expect(
        sessionPathFor(
          SessionMode.inPerson,
          appearance: SignerAppearance.remote,
        ),
        SessionPath.inPerson,
      );
    });
    test('hybrid follows the viewer appearance', () {
      expect(
        sessionPathFor(
          SessionMode.hybrid,
          appearance: SignerAppearance.inPerson,
        ),
        SessionPath.inPerson,
      );
      expect(
        sessionPathFor(SessionMode.hybrid, appearance: SignerAppearance.remote),
        SessionPath.videoLobby,
      );
      expect(sessionPathFor(SessionMode.hybrid), SessionPath.videoLobby);
    });
    test('an unstated mode is unknown, never a guess', () {
      expect(sessionPathFor(null), SessionPath.unknown);
    });

    test(
      'the appointment applies the appearance only to the booking client',
      () {
        final SessionAppointment hybrid =
            SessionAppointment.fromJson(<String, Object?>{
              'sessionMode': 'hybrid',
              'clientAppearanceMode': 'in_person',
              'clientId': 'client-1',
              'enpId': 'enp-9',
            });
        expect(hybrid.pathFor('client-1'), SessionPath.inPerson);
        expect(hybrid.pathFor('guest-3'), SessionPath.videoLobby);
        expect(hybrid.pathFor(null), SessionPath.videoLobby);
        expect(hybrid.signerRoleOf('client-1'), 'principal');
        expect(hybrid.signerRoleOf('enp-9'), 'enp');
        expect(hybrid.signerRoleOf('guest-3'), 'witness');
      },
    );

    test('a documents row takes the same decision (session_entry)', () {
      DocumentSummary row(String appearance) => DocumentSummary(
        id: 'a',
        title: 't',
        status: PlainStatus.sessionLive,
        sessionMode: SessionMode.hybrid,
        clientAppearance: SignerAppearance.fromWire(appearance),
        clientId: 'client-1',
      );
      expect(
        row('in_person').sessionEntryFor('client-1').entry,
        SessionEntry.inPersonSigning,
      );
      expect(
        row('remote').sessionEntryFor('client-1').entry,
        SessionEntry.videoLobby,
      );
      expect(
        row('in_person').sessionEntryFor('someone-else').entry,
        SessionEntry.videoLobby,
      );
    });
  });

  group('IEN1 — the notification and the lobby door', () {
    late SharedPreferences prefs;
    setUp(() async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      prefs = await SharedPreferences.getInstance();
    });

    Future<({_Appointment routes, _CountingMedia media, String? at})> tapAlert(
      WidgetTester tester, {
      required String event,
      required Map<String, Object?> data,
      required _Appointment routes,
    }) async {
      tester.view.physicalSize = const Size(402, 874);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final PushPayload? alert = recordAlertFor(
        event,
        data,
        audience: AlertAudience.client,
        l10n: l10n,
        at: DateTime.utc(2026, 10, 13),
      );
      expect(alert, isNotNull);
      expect(alert!.category, NotificationCategory.session);
      final String path = alert.destination()!;

      final _CountingMedia media = _CountingMedia();
      final GoRouter router = GoRouter(
        initialLocation: path,
        routes: <RouteBase>[
          GoRoute(
            path: AppRoutes.sessionLobby,
            builder: (BuildContext c, GoRouterState s) => SessionLobbyRoute(
              appointmentId: s.uri.queryParameters['appointmentId'],
            ),
          ),
          GoRoute(
            path: AppRoutes.ienSign,
            builder: (BuildContext c, GoRouterState s) => Text(
              'IEN-SIGN ${s.pathParameters['id']} ${s.uri.queryParameters['role']}',
            ),
          ),
        ],
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            dioProvider.overrideWithValue(Dio()..httpClientAdapter = routes),
            currentUserProvider.overrideWithValue(
              const UserModel(id: 'client-1', name: 'C', email: 'c@x.ph'),
            ),
            mediaDeviceProbeProvider.overrideWithValue(media),
            connectivityProbeProvider.overrideWithValue(_Online()),
            batteryProbeProvider.overrideWithValue(const _BatteryOk()),
            sharedPreferencesProvider.overrideWithValue(prefs),
          ],
          child: MaterialApp.router(
            routerConfig: router,
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
          ),
        ),
      );
      await tester.pumpAndSettle();
      return (routes: routes, media: media, at: path);
    }

    const Map<String, Object?> booked = <String, Object?>{
      'appointmentId': 'appt-1',
      'status': 'confirmed',
    };

    for (final ({String event, Map<String, Object?> data}) c
        in <({String event, Map<String, Object?> data})>[
          (event: RecordAlertEvents.appointmentUpdated, data: booked),
          (
            event: RecordAlertEvents.signerReady,
            data: <String, Object?>{'appointmentId': 'appt-1'},
          ),
        ]) {
      testWidgets('${c.event}: in person opens the sign page, no checks', (
        WidgetTester tester,
      ) async {
        final r = await tapAlert(
          tester,
          event: c.event,
          data: c.data,
          routes: _Appointment('in_person'),
        );
        expect(find.text('IEN-SIGN appt-1 principal'), findsOneWidget);
        expect(r.media.cameras, 0, reason: 'no camera prompt');
        expect(
          r.routes.called.where(
            (String p) => p.contains('/sessions/') || p.contains('liveness'),
          ),
          isEmpty,
          reason: 'no lobby check, liveness or location call',
        );
      });

      testWidgets(
        '${c.event}: hybrid, in-person appearance opens the sign page',
        (WidgetTester tester) async {
          await tapAlert(
            tester,
            event: c.event,
            data: c.data,
            routes: _Appointment('hybrid', appearance: 'in_person'),
          );
          expect(find.text('IEN-SIGN appt-1 principal'), findsOneWidget);
        },
      );

      testWidgets('${c.event}: hybrid remote stays on the video lobby', (
        WidgetTester tester,
      ) async {
        final r = await tapAlert(
          tester,
          event: c.event,
          data: c.data,
          routes: _Appointment('hybrid', appearance: 'remote'),
        );
        expect(find.textContaining('IEN-SIGN'), findsNothing);
        expect(r.media.cameras, 1, reason: 'the lobby ran its checks');
      });

      testWidgets('${c.event}: remote stays on the video lobby', (
        WidgetTester tester,
      ) async {
        final r = await tapAlert(
          tester,
          event: c.event,
          data: c.data,
          routes: _Appointment('remote'),
        );
        expect(find.textContaining('IEN-SIGN'), findsNothing);
        expect(r.media.cameras, 1);
      });

      testWidgets('${c.event}: an unreadable mode keeps the lobby', (
        WidgetTester tester,
      ) async {
        final r = await tapAlert(
          tester,
          event: c.event,
          data: c.data,
          routes: _Appointment(null),
        );
        expect(find.textContaining('IEN-SIGN'), findsNothing);
        expect(r.media.cameras, 1);
      });
    }
  });
}
