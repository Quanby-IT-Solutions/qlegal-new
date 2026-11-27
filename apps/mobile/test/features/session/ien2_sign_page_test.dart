import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';
// ignore: depend_on_referenced_packages
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/liveness/data/hosted_check_opener.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/session/data/device_location.dart';
import 'package:mobile/features/session/data/presence_client.dart';
import 'package:mobile/features/session/data/public_egress_probe.dart';
import 'package:mobile/features/session/domain/session_appointment.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_controller.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_route.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../support/fake_webview_platform.dart';

/// `IEN-2` (PAL-134) — the in-person sign page runs the presence check in the app.
///
/// Before this, the only in-person path asked the server for the signing link and opened
/// it in the browser. The server withholds that link until the signer has done a presence
/// check the phone never ran, so a client saw "Stand near your notary and complete the
/// presence check" with no screen to do it on. These tests walk the states the page can
/// show against a scripted server, in the order web's `ien-sign-route-entry.tsx` and
/// `ien-presence-gate.tsx` run them.
const String _statement =
    'I, the principal, will sign this document of my own free will.';

void main() {
  late SharedPreferences prefs;
  late AppL10n l10n;

  setUpAll(() async {
    l10n = await AppL10n.delegate.load(AppLocale.english);
  });

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  late _Server server;
  late _Probe probe;
  late DateTime now;
  late FakeWebViewPlatform web;
  late List<Uri> opened;
  ProviderContainer? container;

  /// Lets the scripted server answer and the controller chain its next step. Not
  /// `pumpAndSettle`: a spinner on screen keeps scheduling frames and would never settle.
  Future<void> settle(WidgetTester tester) async {
    for (int i = 0; i < 20; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
  }

  /// A page test that disposes the container inside the test, because the poll and unlock
  /// timers die with it and the framework checks for pending timers before tear-down.
  void pageTest(String name, Future<void> Function(WidgetTester tester) body) {
    testWidgets(name, (WidgetTester tester) async {
      await body(tester);
      await tester.pumpWidget(const SizedBox());
      container?.dispose();
      container = null;
    });
  }

  Future<void> pumpPage(
    WidgetTester tester, {
    String role = 'principal',
    String documentFileId = 'file-1',
  }) async {
    tester.view.physicalSize = const Size(402, 874);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    final Dio dio = Dio()..httpClientAdapter = server;
    final ProviderContainer c = container = ProviderContainer(
      retry: (int _, Object _) => null,
      overrides: [
        dioProvider.overrideWithValue(dio),
        sharedPreferencesProvider.overrideWithValue(prefs),
        deviceLocationProbeProvider.overrideWithValue(probe),
        publicEgressProbeProvider.overrideWithValue(const _NoEgress()),
        ienSignClockProvider.overrideWithValue(() => now),
        ienSignPollIntervalProvider.overrideWithValue(
          const Duration(seconds: 5),
        ),
        hostedCheckOpenerProvider.overrideWithValue((
          Uri uri, {
          LaunchMode mode = LaunchMode.platformDefault,
        }) async {
          opened.add(uri);
          return true;
        }),
        currentProfileProvider.overrideWith(
          (Ref ref) async => const UserProfile(
            id: 'client-1',
            name: 'Maria Santos',
            email: 'maria@example.ph',
            identityStatus: IdentityStatus.verified,
            dailyLivenessRequired: true,
          ),
        ),
      ],
    );
    // Keeps the daily check alive across the test the way the app does (keepAlive).
    c.listen(dailyLivenessControllerProvider, (_, _) {});

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: c,
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          home: IenSignRoute(
            appointmentId: 'appt-1',
            documentFileId: documentFileId,
            role: role,
          ),
        ),
      ),
    );
    await settle(tester);
  }

  setUp(() {
    now = DateTime.utc(2026, 11, 4, 6, 0);
    server = _Server(scheduledAt: DateTime.utc(2026, 11, 4, 6, 30));
    probe = _Probe();
    web = FakeWebViewPlatform();
    WebViewPlatform.instance = web;
    opened = <Uri>[];
  });

  Future<void> tickStatement(WidgetTester tester) async {
    await tester.ensureVisible(
      find.byKey(const Key('ien-sign-statement-tick')),
    );
    await tester.tap(find.byKey(const Key('ien-sign-statement-tick')));
    await settle(tester);
  }

  group('IEN2-T01 — the schedule lock', () {
    pageTest('before slot minus 15 minutes: shows when, offers nothing', (
      WidgetTester tester,
    ) async {
      // Slot 06:30Z, opens 06:15Z. It is 06:00Z.
      await pumpPage(tester);

      expect(find.byKey(const Key('ien-sign-locked')), findsOneWidget);
      expect(find.text(l10n.ienSignLockedTitle), findsOneWidget);
      // 06:15Z is 14:15 in Manila; the page says so in Manila time.
      expect(find.textContaining('2:15'), findsOneWidget);
      expect(find.byType(Checkbox), findsNothing);
      expect(find.byType(FilledButton), findsNothing);
      expect(find.byKey(const Key('ien-sign-continue')), findsNothing);
      expect(
        server.calls.where((String c) => c.contains('/sessions/presence')),
        isEmpty,
        reason: 'a locked page asks for no presence at all',
      );
    });

    pageTest('the page unlocks by itself when the window opens', (
      WidgetTester tester,
    ) async {
      await pumpPage(tester);
      expect(find.byKey(const Key('ien-sign-locked')), findsOneWidget);

      now = DateTime.utc(2026, 11, 4, 6, 16);
      await tester.pump(const Duration(minutes: 16));
      await settle(tester);

      expect(find.byKey(const Key('ien-sign-locked')), findsNothing);
      expect(find.byKey(const Key('ien-sign-statement')), findsOneWidget);
    });

    pageTest('a signer slot beats the appointment time', (
      WidgetTester tester,
    ) async {
      final SessionAppointment appointment = SessionAppointment.fromJson(
        <String, Object?>{
          'scheduledAt': '2026-11-04T06:30:00.000Z',
          'sessionSignerSlots': <Object?>[
            <String, Object?>{
              'role': 'witness',
              'scheduledAt': '2026-11-04T08:00:00.000Z',
            },
          ],
        },
      );
      expect(
        appointment.signingOpensAt('witness'),
        DateTime.utc(2026, 11, 4, 7, 45),
      );
      expect(
        appointment.signingOpensAt('principal'),
        DateTime.utc(2026, 11, 4, 6, 15),
        reason: 'no slot for the principal, so the appointment time applies',
      );
      expect(
        const SessionAppointment().signingOpensAt('principal'),
        isNull,
        reason: 'a booking with no time cannot be locked behind one',
      );
    });
  });

  group('IEN2-T02 — a witness waits for the principal', () {
    pageTest('waits, then moves on when the principal has signed', (
      WidgetTester tester,
    ) async {
      now = DateTime.utc(2026, 11, 4, 6, 20);
      server.principalSigned = false;
      await pumpPage(tester, role: 'witness');

      expect(find.byKey(const Key('ien-sign-witness-waiting')), findsOneWidget);
      expect(find.text(l10n.ienSignWitnessTitle), findsOneWidget);
      expect(find.byKey(const Key('ien-sign-statement')), findsNothing);

      server.principalSigned = true;
      await tester.pump(const Duration(seconds: 5));
      await settle(tester);

      expect(find.byKey(const Key('ien-sign-witness-waiting')), findsNothing);
      expect(find.byKey(const Key('ien-sign-statement')), findsOneWidget);
    });
  });

  group('IEN2-T03 — the statement gates the rest', () {
    setUp(() => now = DateTime.utc(2026, 11, 4, 6, 20));

    pageTest('shows the server\'s words and enables nothing until ticked', (
      WidgetTester tester,
    ) async {
      await pumpPage(tester);

      expect(find.text(_statement), findsOneWidget);
      final QButtonProbe live = QButtonProbe(tester, 'ien-sign-location-start');
      expect(live.enabled, isFalse);
      expect(
        server.calls.where(
          (String c) =>
              c.contains('vpn-check') ||
              c.contains('location/verify') ||
              c.contains('presence/capture'),
        ),
        isEmpty,
      );
      expect(probe.asks, 0);
    });

    pageTest('ticking it starts the location check', (
      WidgetTester tester,
    ) async {
      await pumpPage(tester);
      await tickStatement(tester);

      expect(probe.asks, 1);
      expect(server.verifyBodies, hasLength(1));
    });

    pageTest('a statement the notary never wrote blocks, in approved words', (
      WidgetTester tester,
    ) async {
      server.statementText = null;
      await pumpPage(tester);

      expect(find.text(l10n.vidSignAcknowledgeMissing), findsWidgets);
      expect(find.byType(Checkbox), findsNothing);
    });

    pageTest('a statement already recorded owes nothing', (
      WidgetTester tester,
    ) async {
      server.acknowledged = true;
      await pumpPage(tester);

      expect(find.text(l10n.ienSignStatementRecorded), findsOneWidget);
      expect(find.byType(Checkbox), findsNothing);
      expect(probe.asks, 1, reason: 'nothing left to tick, so the check runs');
    });
  });

  group('IEN2-T04 — today\'s identity check', () {
    setUp(() => now = DateTime.utc(2026, 11, 4, 6, 20));

    pageTest('missing: starts the daily flow, then continues on return', (
      WidgetTester tester,
    ) async {
      server.livenessVerified = false;
      await pumpPage(tester);
      await tickStatement(tester);

      expect(find.text(l10n.ienSignLivenessMissing), findsOneWidget);
      expect(
        probe.asks,
        0,
        reason: 'no location prompt under the liveness hand-off',
      );

      await tester.ensureVisible(
        find.byKey(const Key('ien-sign-liveness-start')),
      );
      await tester.tap(find.byKey(const Key('ien-sign-liveness-start')));
      await settle(tester);

      expect(
        server.calls,
        contains('POST /api/v1/sessions/liveness/daily/start'),
      );
      expect(opened.single.toString(), 'https://hv.example/flow');

      // The app comes back and DailyLivenessGate settles the attempt, which re-reads this.
      server.livenessVerified = true;
      container!.read(dailyLivenessControllerProvider.notifier).refresh();
      await settle(tester);

      expect(find.text(l10n.ienSignLivenessMissing), findsNothing);
      expect(probe.asks, 1);
    });
  });

  group('IEN2-T05 — the location check', () {
    setUp(() => now = DateTime.utc(2026, 11, 4, 6, 20));

    pageTest('denied: its own message, then a retry that works', (
      WidgetTester tester,
    ) async {
      probe.failure = DeviceFixFailure.permissionDenied;
      await pumpPage(tester);
      await tickStatement(tester);

      expect(find.text(l10n.ienSignLocationDenied), findsOneWidget);
      expect(server.verifyBodies, isEmpty);

      probe.failure = null;
      await tester.ensureVisible(
        find.byKey(const Key('ien-sign-location-start')),
      );
      await tester.tap(find.byKey(const Key('ien-sign-location-start')));
      await settle(tester);

      expect(find.text(l10n.ienSignLocationDenied), findsNothing);
      expect(server.verifyBodies, hasLength(1));
    });

    pageTest('outside the Philippines: its own message and a retry', (
      WidgetTester tester,
    ) async {
      server.verifyAllowed = false;
      server.verifyReason = 'outside_philippines';
      await pumpPage(tester);
      await tickStatement(tester);

      expect(find.text(l10n.vidFixOutsideJurisdiction), findsOneWidget);
      expect(find.text(l10n.ienSignCheckAgain), findsOneWidget);
      expect(
        server.calls.where((String c) => c.contains('presence/capture')),
        isEmpty,
      );
    });

    pageTest('a VPN: its own message, and no position is asked for', (
      WidgetTester tester,
    ) async {
      server.isVpn = true;
      await pumpPage(tester);
      await tickStatement(tester);

      expect(find.text(l10n.vidFixBehindVpn), findsOneWidget);
      expect(probe.asks, 0);
      expect(find.text(l10n.ienSignCheckAgain), findsOneWidget);
    });

    pageTest('location services off: its own message', (
      WidgetTester tester,
    ) async {
      probe.failure = DeviceFixFailure.servicesOff;
      await pumpPage(tester);
      await tickStatement(tester);

      expect(find.text(l10n.vidFixLocationOff), findsOneWidget);
    });
  });

  group('IEN2-T06 — presence capture and the gate', () {
    setUp(() => now = DateTime.utc(2026, 11, 4, 6, 20));

    pageTest('too far: shows the distance, and a retry measures again', (
      WidgetTester tester,
    ) async {
      server.presence = <String, Object?>{
        'gateOpen': false,
        'blockedReason': 'too_far',
        'distanceMeters': 120,
        'radiusMeters': 50,
        'captured': true,
      };
      await pumpPage(tester);
      await tickStatement(tester);

      expect(
        find.text(l10n.ienSignBlockedTooFar(120, 50)),
        findsOneWidget,
        reason:
            'You are 120 m from your notary\'s signing location. Move within 50 m',
      );
      expect(server.captureBodies, hasLength(1));
      expect(find.byKey(const Key('ien-sign-ready')), findsNothing);

      // The signer walks closer and checks again.
      server.presence = <String, Object?>{
        'gateOpen': true,
        'blockedReason': null,
        'distanceMeters': 8,
        'radiusMeters': 50,
        'captured': true,
      };
      await tester.ensureVisible(
        find.byKey(const Key('ien-sign-presence-retry')),
      );
      await tester.tap(find.byKey(const Key('ien-sign-presence-retry')));
      await settle(tester);

      expect(server.captureBodies, hasLength(2));
      expect(find.byKey(const Key('ien-sign-ready')), findsOneWidget);
    });

    pageTest('the capture carries the verified fix, as the contract wants', (
      WidgetTester tester,
    ) async {
      await pumpPage(tester);
      await tickStatement(tester);

      expect(server.captureBodies.single, <String, Object?>{
        'appointmentId': 'appt-1',
        'latitude': 14.5995,
        'longitude': 120.9842,
        'accuracyMeters': 10.0,
      });
    });

    pageTest('waiting on the notary: keeps polling until the gate opens', (
      WidgetTester tester,
    ) async {
      server.presence = <String, Object?>{
        'gateOpen': false,
        'blockedReason': 'counterpart_absent',
        'distanceMeters': null,
        'radiusMeters': 50,
        'captured': true,
      };
      await pumpPage(tester);
      await tickStatement(tester);

      expect(find.text(l10n.ienSignBlockedNotaryAbsent), findsOneWidget);
      expect(
        find.byKey(const Key('ien-sign-presence-retry')),
        findsNothing,
        reason:
            'nothing for the signer to redo while the notary has not set a location',
      );

      server.presence = <String, Object?>{
        'gateOpen': true,
        'blockedReason': null,
        'distanceMeters': 12,
        'radiusMeters': 50,
      };
      await tester.pump(const Duration(seconds: 5));
      await settle(tester);

      expect(
        server.calls.where(
          (String c) => c.startsWith('GET') && c.contains('presence/status'),
        ),
        isNotEmpty,
      );
      expect(find.byKey(const Key('ien-sign-ready')), findsOneWidget);
    });

    pageTest(
      'the gate open: ready, and Continue records, resolves and opens the sheet',
      (WidgetTester tester) async {
        await pumpPage(tester);
        await tickStatement(tester);

        expect(find.byKey(const Key('ien-sign-ready')), findsOneWidget);
        expect(find.text(l10n.ienSignReadyTitle), findsWidgets);

        await tester.ensureVisible(find.byKey(const Key('ien-sign-continue')));
        await tester.tap(find.byKey(const Key('ien-sign-continue')));
        await settle(tester);

        expect(server.attestationPosts.single, <String, Object?>{
          'id': 'appt-1',
          'documentFileId': 'file-1',
          'role': 'principal',
          'acknowledged': true,
        });
        // QSIGN: the web's signing page opens inside the app, in the signing sheet,
        // for this document and capacity. No sign link is asked of the server.
        expect(server.signUrlQueries, isEmpty);
        expect(find.byKey(const Key('ien-sign-provider')), findsOneWidget);
        final Uri page = web.controller.loads.single.uri;
        expect(page.path, '/appointments/appt-1/qsign-sign');
        expect(page.queryParameters, <String, String>{
          'documentFileId': 'file-1',
          'role': 'principal',
        });
        expect(
          opened,
          isEmpty,
          reason: 'no browser opens on the way to the gate',
        );
      },
    );

    pageTest('Continue is not offered before the gate opens', (
      WidgetTester tester,
    ) async {
      await pumpPage(tester);

      final QButtonProbe go = QButtonProbe(tester, 'ien-sign-continue');
      expect(go.enabled, isFalse);
    });
  });

  group('IEN2-T07 — loading and the document', () {
    setUp(() => now = DateTime.utc(2026, 11, 4, 6, 20));

    pageTest('a failed read says so and offers a retry', (
      WidgetTester tester,
    ) async {
      server.failAttestations = true;
      await pumpPage(tester);

      expect(find.byKey(const Key('ien-sign-load-failed')), findsOneWidget);
      expect(find.text(l10n.shellRetryAction), findsOneWidget);
    });

    pageTest('no document on the link: uses the appointment\'s first one', (
      WidgetTester tester,
    ) async {
      await pumpPage(tester, documentFileId: '');

      expect(find.byKey(const Key('ien-sign-statement')), findsOneWidget);
      expect(
        server.calls,
        contains('GET /api/v1/appointments/appt-1/attachments'),
      );
    });

    pageTest('an appointment with no document says so', (
      WidgetTester tester,
    ) async {
      server.noDocuments = true;
      await pumpPage(tester, documentFileId: '');

      expect(find.byKey(const Key('ien-sign-no-document')), findsOneWidget);
    });
  });

  group('IEN2-T08 — the way in', () {
    pageTest('openAppointmentSigning opens the in-app page, not a browser', (
      WidgetTester tester,
    ) async {
      final GoRouter router = GoRouter(
        initialLocation: '/start',
        routes: <RouteBase>[
          GoRoute(
            path: '/start',
            builder: (BuildContext context, GoRouterState state) => Consumer(
              builder: (BuildContext context, WidgetRef ref, Widget? child) =>
                  TextButton(
                    onPressed: () => openAppointmentSigning(
                      context,
                      ref,
                      'appt-9',
                      documentFileId: 'file-3',
                      role: 'witness',
                    ),
                    child: const Text('go'),
                  ),
            ),
          ),
          GoRoute(
            path: AppRoutes.ienSign,
            builder: (BuildContext context, GoRouterState state) => Text(
              'page ${state.pathParameters['id']} '
              '${state.uri.queryParameters['documentFileId']} '
              '${state.uri.queryParameters['role']}',
            ),
          ),
        ],
      );
      await tester.pumpWidget(
        ProviderScope(child: MaterialApp.router(routerConfig: router)),
      );
      await tester.tap(find.text('go'));
      await tester.pumpAndSettle();

      expect(find.text('page appt-9 file-3 witness'), findsOneWidget);
    });

    test('the path matches web\'s, so a link parses the same', () {
      expect(AppRoutes.ienSign, '/appointments/:id/ien-sign');
      expect(
        AppRoutes.ienSignFor('a1', documentFileId: 'd1', role: 'witness'),
        '/appointments/a1/ien-sign?documentFileId=d1&role=witness',
      );
      expect(AppRoutes.ienSignFor('a1'), '/appointments/a1/ien-sign');

      final AppointmentLink? link = appointmentLinkFrom(
        Uri.parse(
          'https://qlegal.example/appointments/a1/ien-sign?documentFileId=d1&role=witness',
        ),
      );
      expect(link?.kind, AppointmentLinkKind.signing);
      expect(link?.documentFileId, 'd1');
      expect(link?.role, 'witness');
      expect(IenSignArgs.roleFrom('WITNESS'), 'witness');
      expect(IenSignArgs.roleFrom('nonsense'), 'principal');
    });
  });

  group('IEN2-T09 — the presence client', () {
    test('capture posts the contract\'s fields and reads the gate', () async {
      final _Server s = _Server(scheduledAt: DateTime.utc(2026, 11, 4, 6, 30));
      s.presence = <String, Object?>{
        'gateOpen': false,
        'blockedReason': 'too_far',
        'distanceMeters': 61.6,
        'radiusMeters': 50,
        'captured': true,
      };
      final HttpPresenceClient client = HttpPresenceClient(
        Dio()..httpClientAdapter = s,
      );

      final PresenceStatus status = await client.capture(
        appointmentId: 'appt-1',
        latitude: 14.5,
        longitude: 121.0,
        accuracyMeters: 22,
      );

      expect(s.captureBodies.single, <String, Object?>{
        'appointmentId': 'appt-1',
        'latitude': 14.5,
        'longitude': 121.0,
        'accuracyMeters': 22.0,
      });
      expect(status.gateOpen, isFalse);
      expect(status.blockedReason, PresenceBlockedReason.tooFar);
      expect(status.distanceMeters, 62);
      expect(status.radiusMeters, 50);
    });

    test('accuracy is left out when the device gave none', () async {
      final _Server s = _Server(scheduledAt: DateTime.utc(2026, 11, 4, 6, 30));
      final HttpPresenceClient client = HttpPresenceClient(
        Dio()..httpClientAdapter = s,
      );

      await client.capture(appointmentId: 'a', latitude: 1, longitude: 2);

      expect(s.captureBodies.single.containsKey('accuracyMeters'), isFalse);
    });

    test(
      'status asks by appointmentId and an unreadable gate stays closed',
      () async {
        final _Server s = _Server(
          scheduledAt: DateTime.utc(2026, 11, 4, 6, 30),
        );
        s.presence = <String, Object?>{'blockedReason': 'something_new'};
        final HttpPresenceClient client = HttpPresenceClient(
          Dio()..httpClientAdapter = s,
        );

        final PresenceStatus status = await client.status('appt-1');

        expect(s.statusQueries.single, <String, Object?>{
          'appointmentId': 'appt-1',
        });
        expect(status.gateOpen, isFalse);
        expect(status.blockedReason, PresenceBlockedReason.other);
      },
    );
  });
}

/// Reads whether a [QButton] by key can be pressed, through the widget the user taps.
class QButtonProbe {
  QButtonProbe(WidgetTester tester, String key) {
    final Finder button = find.descendant(
      of: find.byKey(Key(key)),
      matching: find.byWidgetPredicate((Widget w) => w is ButtonStyleButton),
    );
    enabled =
        button.evaluate().isNotEmpty &&
        (tester.widget<ButtonStyleButton>(button.first).onPressed != null);
  }

  late final bool enabled;
}

class _NoEgress implements PublicEgressProbe {
  const _NoEgress();
  @override
  Future<String?> publicIpv4() async => null;
}

/// A phone in Manila, to ten metres, unless told otherwise.
class _Probe implements DeviceLocationProbe {
  DeviceFixFailure? failure;
  int asks = 0;

  @override
  Future<DeviceFixOutcome> fix() async {
    asks++;
    final DeviceFixFailure? f = failure;
    if (f != null) return DeviceFixOutcome.failed(f);
    return const DeviceFixOutcome.found(
      DeviceFix(latitude: 14.5995, longitude: 120.9842, accuracyMeters: 10),
    );
  }

  @override
  Future<bool> openLocationSettings() async => true;
}

/// The server, scripted route by route. Every request is recorded as `METHOD /path`.
class _Server implements HttpClientAdapter {
  _Server({required this.scheduledAt});

  final DateTime scheduledAt;

  bool livenessVerified = true;
  bool isVpn = false;
  bool verifyAllowed = true;
  String verifyReason = 'in_philippines';
  bool acknowledged = false;
  String? statementText = _statement;
  bool principalSigned = true;
  bool failAttestations = false;
  bool noDocuments = false;
  Map<String, Object?> presence = <String, Object?>{
    'gateOpen': true,
    'blockedReason': null,
    'distanceMeters': 5,
    'radiusMeters': 50,
    'captured': true,
  };

  final List<String> calls = <String>[];
  final List<Map<String, Object?>> verifyBodies = <Map<String, Object?>>[];
  final List<Map<String, Object?>> captureBodies = <Map<String, Object?>>[];
  final List<Map<String, Object?>> statusQueries = <Map<String, Object?>>[];
  final List<Map<String, Object?>> attestationPosts = <Map<String, Object?>>[];
  final List<Map<String, Object?>> signUrlQueries = <Map<String, Object?>>[];

  @override
  void close({bool force = false}) {}

  Map<String, Object?> _attestation() => <String, Object?>{
    'attestations': <Object?>[],
    'requiredRoles': <Object?>['principal'],
    'attestationRequired': true,
    'signingMode': 'live',
    'viewerRole': 'principal',
    'viewerAcknowledgmentText': statementText,
    'viewerAcknowledged': acknowledged,
  };

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final String path = Uri.parse(options.path).path;
    calls.add('${options.method} $path');
    Object? body = <String, Object?>{};
    int status = 200;

    if (path.endsWith('/appointments/appt-1')) {
      body = <String, Object?>{
        'id': 'appt-1',
        'status': 'confirmed',
        'scheduledAt': scheduledAt.toIso8601String(),
        'sessionMode': 'in_person',
        'notarizationType': 'acknowledgment',
      };
    } else if (path.endsWith('/appointments/appt-1/attachments')) {
      body = noDocuments
          ? <Object?>[]
          : <Object?>[
              <String, Object?>{
                'fileObjectId': 'file-1',
                'documentName': 'Deed',
              },
            ];
    } else if (path.endsWith('/appointments/appt-1/ien-attestations')) {
      if (failAttestations) {
        status = 500;
      } else {
        body = _attestation();
      }
    } else if (path.endsWith('/appointments/appt-1/ien-attestation')) {
      attestationPosts.add(Map<String, Object?>.from(options.data as Map));
      acknowledged = true;
      body = _attestation();
    } else if (path.endsWith('/appointments/appt-1/ien-sign-url')) {
      signUrlQueries.add(Map<String, Object?>.from(options.queryParameters));
      body = <String, Object?>{
        'signDocumentUrl': 'https://sign.example/doc',
        'attestationRequired': true,
        'attestationComplete': true,
      };
    } else if (path.endsWith('/documents/file-1/signers')) {
      body = <String, Object?>{
        'signers': <Object?>[
          <String, Object?>{
            'userId': 'u1',
            'email': 'p@example.ph',
            'displayName': 'Principal',
            'role': 'principal',
            'sequence': 1,
            'status': principalSigned ? 'signed' : 'current',
          },
        ],
        'signedCount': principalSigned ? 1 : 0,
        'totalCount': 2,
      };
    } else if (path.endsWith('/sessions/liveness/daily/status')) {
      body = <String, Object?>{'isVerified': livenessVerified};
    } else if (path.endsWith('/sessions/liveness/daily/start')) {
      body = <String, Object?>{
        'transactionId': 'tx-1',
        'redirectUrl': 'https://hv.example/flow',
      };
    } else if (path.endsWith('/sessions/location/vpn-check')) {
      body = <String, Object?>{'checked': true, 'isVpn': isVpn};
    } else if (path.endsWith('/sessions/location/verify')) {
      verifyBodies.add(Map<String, Object?>.from(options.data as Map));
      body = <String, Object?>{
        'allowed': verifyAllowed,
        'reason': verifyReason,
      };
    } else if (path.endsWith('/sessions/presence/capture')) {
      captureBodies.add(Map<String, Object?>.from(options.data as Map));
      body = presence;
    } else if (path.endsWith('/sessions/presence/status')) {
      statusQueries.add(Map<String, Object?>.from(options.queryParameters));
      body = presence;
    }

    return ResponseBody.fromString(
      jsonEncode(body),
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
