import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_ien_anchor.dart';
import 'package:mobile/features/enp/data/enp_ien_links.dart';
import 'package:mobile/features/enp/data/enp_ien_seal.dart';
import 'package:mobile/features/enp/data/enp_ien_session.dart';
import 'package:mobile/features/enp/presentation/enp_ien_link_handoff.dart';
import 'package:mobile/features/enp/presentation/enp_ien_session_screen.dart';
import 'package:mobile/features/liveness/data/daily_liveness_client.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/session/data/device_location.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/data/public_egress_probe.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:qr_flutter/qr_flutter.dart';

/// IEN-7 (PAL-139): the notary sets the location anchor, sends the sign links and hands
/// each signer a QR. A scripted server keeps state, so a capture really changes what the
/// next status read returns.
const _web = 'https://web.example.test';

class _Probe implements DeviceLocationProbe {
  _Probe(this.outcome);
  DeviceFixOutcome outcome;
  int calls = 0;
  @override
  Future<DeviceFixOutcome> fix() async {
    calls++;
    return outcome;
  }

  @override
  Future<bool> openLocationSettings() async => false;
}

class _NoEgress implements PublicEgressProbe {
  @override
  Future<String?> publicIpv4() async => null;
}

class _Server {
  bool liveness = true;
  bool vpn = false;
  String verifyReason = 'in_philippines';
  bool anchorCaptured = false;
  bool anchorFresh = true;
  String? anchorCapturedAt;
  String? principalSignedAt;
  String? linksSentAt;
  bool sendThrowsAfterSending = false;
  String signingMode = 'live';

  /// Pre-signed: whether every party has confirmed the notarial statement.
  bool partiesComplete = false;
  final calls = <RequestOptions>[];

  Map<String, Object?> get anchor => {
    'anchorCaptured': anchorCaptured,
    'anchorFresh': anchorFresh,
    'anchorCapturedAt': anchorCapturedAt,
    'radiusMeters': 250,
    'freshnessTtlMinutes': 15,
    'blockedReason': anchorCaptured ? null : 'anchor_missing',
  };

  Map<String, Object?> get project => {
    'id': 'p1',
    'title': 'Affidavit',
    'status': 'pending_signatures',
    'signingMode': signingMode,
    'doconchainProjectUuid': 'dc-1',
    'appointmentId': 'apt-1',
    'documentFileId': 'file-1',
    'plotCompletedAt': '2026-10-13T08:00:00Z',
    'principalSigningInviteSentAt': linksSentAt,
    'signatories': [
      {
        'name': 'Pia Client',
        'email': 'pia@example.test',
        'role': 'principal',
        'order': 1,
        'signedAt': principalSignedAt,
      },
      {
        'name': 'Noel Notary',
        'email': 'enp@example.test',
        'role': 'notary',
        'order': 2,
        'signedAt': null,
      },
      {
        'name': 'Wes Witness',
        'email': 'wes@example.test',
        'role': 'witness',
        'order': 3,
        'signedAt': null,
      },
    ],
  };

  Map<String, Object?> get review => {
    'id': 'r1',
    'title': 'Affidavit',
    'status': 'approved',
    'notarizationType': 'jurat',
    'sessionSignerRoles': ['enp', 'principal', 'witness'],
    'files': [
      {
        'fileObjectId': 'file-1',
        'displayName': 'Affidavit',
        'sortOrder': 1,
        'quicksignProjectId': 'p1',
        'notarizationType': 'jurat',
      },
    ],
  };

  Dio dio() => Dio()
    ..interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) {
          calls.add(o);
          Object? data = project;
          final path = o.path;
          if (path.endsWith('/document-review-requests/r1')) {
            data = review;
          } else if (path.endsWith('/appointments/apt-1/ien-attestations')) {
            data = {
              'partyAttestations': [
                {
                  'role': 'principal',
                  'name': 'Pia Client',
                  'attested': partiesComplete,
                },
              ],
              'partyAttestationsComplete': partiesComplete,
            };
          } else if (path.endsWith('/appointments/apt-1')) {
            data = {'id': 'apt-1', 'status': 'scheduled'};
          } else if (path.endsWith('/sessions/presence/enp-anchor/status')) {
            data = anchor;
          } else if (path.endsWith('/sessions/presence/enp-anchor')) {
            if (!liveness) {
              h.reject(
                DioException(
                  requestOptions: o,
                  type: DioExceptionType.badResponse,
                  response: Response(
                    requestOptions: o,
                    statusCode: 403,
                    data: {'message': 'Complete today liveness first'},
                  ),
                ),
              );
              return;
            }
            anchorCaptured = true;
            anchorFresh = true;
            anchorCapturedAt = '2026-10-13T08:30:00Z';
            data = {'captured': true, ...anchor};
          } else if (path.endsWith('/sessions/liveness/daily/status')) {
            data = {'isVerified': liveness};
          } else if (path.endsWith('/sessions/location/vpn-check')) {
            data = {'checked': true, 'isVpn': vpn};
          } else if (path.endsWith('/sessions/location/verify')) {
            data = {
              'reason': verifyReason,
              'allowed': verifyReason == 'in_philippines',
            };
          } else if (path.endsWith('/quicksign/p1/finalize')) {
            linksSentAt = '2026-10-13T08:40:00Z';
            if (sendThrowsAfterSending) {
              h.reject(
                DioException(
                  requestOptions: o,
                  type: DioExceptionType.badResponse,
                  response: Response(
                    requestOptions: o,
                    statusCode: 500,
                    data: {'message': 'Email provider timed out'},
                  ),
                ),
              );
              return;
            }
            data = {
              'appointmentId': 'apt-1',
              'documentFileId': 'file-1',
              'clientSignDocumentUrl':
                  '$_web/appointments/apt-1/ien-sign?documentFileId=file-1&role=principal',
              'signDocumentUrl':
                  '$_web/appointments/apt-1/ien-sign?documentFileId=file-1&role=principal',
              'enpSignDocumentUrl':
                  '$_web/appointments/apt-1/ien-sign?documentFileId=file-1&role=enp',
              'witnessSignerStatuses': [
                {
                  'email': 'wes@example.test',
                  'name': 'Wes Witness',
                  'hasSigned': false,
                  'signedAt': null,
                  'signDocumentUrl':
                      '$_web/appointments/apt-1/ien-sign?documentFileId=file-1&role=witness',
                },
              ],
              'signingLinksSent': true,
            };
          }
          h.resolve(Response(requestOptions: o, data: data));
        },
      ),
    );
}

const _okFix = DeviceFixOutcome.found(
  DeviceFix(latitude: 14.5, longitude: 121, accuracyMeters: 12),
);

Future<_Probe> _pump(
  WidgetTester tester,
  _Server server, {
  DeviceFixOutcome fix = _okFix,
  List<String>? shared,
}) async {
  tester.view.physicalSize = const Size(402, 874);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  final dio = server.dio();
  final probe = _Probe(fix);
  await tester.pumpWidget(
    ProviderScope(
      retry: (int _, Object _) => null,
      overrides: [
        enpIenSessionClientProvider.overrideWithValue(EnpIenSessionClient(dio)),
        enpAppointmentsClientProvider.overrideWithValue(
          EnpAppointmentsClient(dio),
        ),
        enpAnchorClientProvider.overrideWithValue(EnpAnchorClient(dio)),
        enpIenSealClientProvider.overrideWithValue(EnpIenSealClient(dio)),
        dailyLivenessClientProvider.overrideWithValue(
          HttpDailyLivenessClient(dio),
        ),
        sessionJoinClientProvider.overrideWithValue(HttpSessionJoinClient(dio)),
        deviceLocationProbeProvider.overrideWithValue(probe),
        publicEgressProbeProvider.overrideWithValue(_NoEgress()),
        ienLinkSharerProvider.overrideWithValue((url) async {
          shared?.add(url);
        }),
      ],
      child: MaterialApp(
        theme: AppTheme.light(),
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        home: const EnpIenSessionScreen(
          sessionEnpEmail: 'enp@example.test',
          reviewRequestId: 'r1',
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  await _openDoc(tester);
  addTearDown(() async {
    await tester.pumpWidget(const SizedBox());
  });
  return probe;
}

/// The hub lists the documents; the steps live on the document's own page.
Future<void> _openDoc(WidgetTester tester) async {
  final f = find.textContaining('Continue:');
  if (f.evaluate().isEmpty) return;
  await tester.tap(f);
  await tester.pumpAndSettle();
}

Finder _text(String s) => find.text(s);
Finder _button(String label) => find.ancestor(
  of: find.text(label),
  matching: find.bySubtype<ButtonStyleButton>(),
);

Future<void> _tap(WidgetTester tester, String label) async {
  await tester.ensureVisible(_button(label));
  await tester.pumpAndSettle();
  await tester.tap(_button(label));
  await tester.pumpAndSettle();
}

bool _enabled(WidgetTester tester, String label) =>
    tester.widget<ButtonStyleButton>(_button(label)).onPressed != null;

String _qrData(WidgetTester tester) =>
    tester.widget<IenQrCode>(find.byKey(const ValueKey('ienQr'))).data;

void main() {
  group(
    'request shapes (contract: session-presence.*, quicksign.schema.ts)',
    () {
      test(
        'status is a GET with the appointment id, fields read as sent',
        () async {
          final server = _Server()
            ..anchorCaptured = true
            ..anchorCapturedAt = '2026-10-13T08:30:00Z';
          final status = await EnpAnchorClient(server.dio()).status('apt-1');
          final call = server.calls.single;
          expect(call.method, 'GET');
          expect(call.path, endsWith('/sessions/presence/enp-anchor/status'));
          expect(call.queryParameters, {'appointmentId': 'apt-1'});
          expect(status.ready, isTrue);
          expect(status.radiusMeters, 250);
          expect(status.freshnessTtlMinutes, 15);
        },
      );

      test('capture posts the four contract fields', () async {
        final server = _Server();
        await EnpAnchorClient(server.dio()).capture(
          appointmentId: 'apt-1',
          latitude: 14.5,
          longitude: 121,
          accuracyMeters: 12,
        );
        final call = server.calls.single;
        expect(call.method, 'POST');
        expect(call.path, endsWith('/sessions/presence/enp-anchor'));
        expect(call.data, {
          'appointmentId': 'apt-1',
          'latitude': 14.5,
          'longitude': 121,
          'accuracyMeters': 12,
        });
      });

      test(
        'send is a finalize that is in_person and not prepareOnly',
        () async {
          final server = _Server();
          final result = await EnpIenSessionClient(
            server.dio(),
          ).sendLinks('p1', title: ' Affidavit ', notarizationType: 'jurat');
          final call = server.calls.single;
          expect(call.path, endsWith('/quicksign/p1/finalize'));
          expect(call.data, {
            'title': 'Affidavit',
            'notarizationType': 'jurat',
            'sessionMode': 'in_person',
            'prepareOnly': false,
          });
          expect(result.linksSent, isTrue);
          expect(result.documentFileId, 'file-1');
        },
      );
    },
  );

  group('link shape', () {
    test('matches the web card: origin, appointment, documentFileId, role', () {
      expect(
        ienRoleSignUrl(
          origin: '$_web/',
          appointmentId: 'apt-1',
          documentFileId: 'file-1',
          role: IenLinkRole.witness,
        ),
        '$_web/appointments/apt-1/ien-sign?documentFileId=file-1&role=witness',
      );
    });
  });

  group('the anchor step', () {
    testWidgets('no liveness today: capture is off and the check is offered', (
      tester,
    ) async {
      final server = _Server()..liveness = false;
      final probe = await _pump(tester, server);
      expect(_text('Complete today\'s liveness check first.'), findsOneWidget);
      expect(_text('Start today\'s check'), findsOneWidget);
      expect(_enabled(tester, 'Capture my location'), isFalse);
      // Send is the footer action only once the location is fresh.
      expect(_button('Send sign links'), findsNothing);
      expect(probe.calls, 0);
    });

    testWidgets('the intro shows the server radius and ttl, not a constant', (
      tester,
    ) async {
      final server = _Server();
      await _pump(tester, server);
      expect(
        _text(
          'Stand where the signing happens. Signers must be within 250 m of this point.',
        ),
        findsOneWidget,
      );
      expect(_text('No location set yet.'), findsOneWidget);
    });

    testWidgets('capture: vpn check, verify, then the anchor, with accuracy', (
      tester,
    ) async {
      final server = _Server();
      await _pump(tester, server);
      await _tap(tester, 'Capture my location');
      final paths = server.calls
          .map((c) => '${c.method} ${c.path.split('/v1').last}')
          .where((p) => p.contains('/sessions/'))
          .toList();
      // The two opening reads run side by side, so their order is not a rule.
      expect(paths.take(2).toSet(), {
        'GET /sessions/liveness/daily/status',
        'GET /sessions/presence/enp-anchor/status',
      });
      // The session hub reads the same two statuses for its checklist, so the capture's own
      // calls are what follows the first vpn check.
      expect(paths.skipWhile((p) => !p.startsWith('POST')), [
        'POST /sessions/location/vpn-check',
        'POST /sessions/location/verify',
        'POST /sessions/presence/enp-anchor',
        'GET /sessions/presence/enp-anchor/status',
      ]);
      final verify = server.calls.singleWhere(
        (c) => c.path.endsWith('/sessions/location/verify'),
      );
      expect((verify.data as Map)['appointmentId'], 'apt-1');
      expect(_text('Accuracy: within 12 m.'), findsOneWidget);
      expect(_text('Valid for 15 minutes after it is set.'), findsOneWidget);
      expect(_text('Capture again'), findsOneWidget);
      expect(_enabled(tester, 'Send sign links'), isTrue);
    });

    testWidgets('a VPN stops the capture before any position is asked', (
      tester,
    ) async {
      final server = _Server()..vpn = true;
      final probe = await _pump(tester, server);
      await _tap(tester, 'Capture my location');
      expect(
        _text('A VPN or proxy is on. Turn it off and try again.'),
        findsOneWidget,
      );
      expect(probe.calls, 0);
      // Send is the footer action only once the location is fresh.
      expect(_button('Send sign links'), findsNothing);
    });

    testWidgets('location blocked: permission, outside and a loose fix', (
      tester,
    ) async {
      final server = _Server();
      final probe = await _pump(
        tester,
        server,
        fix: const DeviceFixOutcome.failed(DeviceFixFailure.permissionDenied),
      );
      await _tap(tester, 'Capture my location');
      expect(
        _text('Allow location access for this app, then try again.'),
        findsOneWidget,
      );
      probe.outcome = _okFix;
      server.verifyReason = 'outside_philippines';
      await _tap(tester, 'Capture my location');
      expect(
        _text('This location is not allowed. You must be in the Philippines.'),
        findsOneWidget,
      );
      server.verifyReason = 'gps_accuracy_low';
      await _tap(tester, 'Capture my location');
      expect(
        _text(
          'The GPS fix is too loose. Move outside or near a window and try again.',
        ),
        findsOneWidget,
      );
      expect(
        server.calls.where(
          (c) => c.path.endsWith('/enp-anchor') && c.method == 'POST',
        ),
        isEmpty,
      );
    });

    testWidgets('a server refusal shows its own message', (tester) async {
      final server = _Server();
      await _pump(tester, server);
      server.liveness = false; // status already read as done; the write refuses
      await _tap(tester, 'Capture my location');
      expect(_text('Complete today liveness first'), findsOneWidget);
    });

    testWidgets('stale after the ttl: shown with the server ttl, send is off', (
      tester,
    ) async {
      final server = _Server()
        ..anchorCaptured = true
        ..anchorFresh = false
        ..anchorCapturedAt = '2026-10-13T07:00:00Z';
      await _pump(tester, server);
      expect(
        _text('This location is older than 15 minutes. Capture it again.'),
        findsOneWidget,
      );
      // Send is the footer action only once the location is fresh.
      expect(_button('Send sign links'), findsNothing);
      expect(_enabled(tester, 'Capture again'), isTrue);
    });

    testWidgets('re-capture turns a stale anchor fresh and unlocks send', (
      tester,
    ) async {
      final server = _Server()
        ..anchorCaptured = true
        ..anchorFresh = false
        ..anchorCapturedAt = '2026-10-13T07:00:00Z';
      await _pump(tester, server);
      await _tap(tester, 'Capture again');
      expect(
        _text('This location is older than 15 minutes. Capture it again.'),
        findsNothing,
      );
      expect(_enabled(tester, 'Send sign links'), isTrue);
    });

    testWidgets('capture shows its progress while the server works', (
      tester,
    ) async {
      final server = _Server();
      final dio = server.dio();
      final gate = Completer<void>();
      dio.interceptors.insert(
        0,
        InterceptorsWrapper(
          onRequest: (o, h) async {
            if (o.path.endsWith('/sessions/location/verify')) {
              await gate.future;
            }
            h.next(o);
          },
        ),
      );
      tester.view.physicalSize = const Size(402, 874);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        ProviderScope(
          retry: (int _, Object _) => null,
          overrides: [
            enpIenSessionClientProvider.overrideWithValue(
              EnpIenSessionClient(dio),
            ),
            enpAppointmentsClientProvider.overrideWithValue(
              EnpAppointmentsClient(dio),
            ),
            enpAnchorClientProvider.overrideWithValue(EnpAnchorClient(dio)),
            dailyLivenessClientProvider.overrideWithValue(
              HttpDailyLivenessClient(dio),
            ),
            sessionJoinClientProvider.overrideWithValue(
              HttpSessionJoinClient(dio),
            ),
            deviceLocationProbeProvider.overrideWithValue(_Probe(_okFix)),
            publicEgressProbeProvider.overrideWithValue(_NoEgress()),
          ],
          child: MaterialApp(
            theme: AppTheme.light(),
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppL10n.supportedLocales,
            home: const EnpIenSessionScreen(
              sessionEnpEmail: 'enp@example.test',
              reviewRequestId: 'r1',
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await _openDoc(tester);
      await tester.ensureVisible(_button('Capture my location'));
      await tester.tap(_button('Capture my location'));
      await tester.pump();
      await tester.pump();
      expect(_text('Checking and saving your location'), findsOneWidget);
      gate.complete();
      await tester.pumpAndSettle();
      expect(_text('Checking and saving your location'), findsNothing);
      await tester.pumpWidget(const SizedBox());
    });
  });

  group('send', () {
    testWidgets('without an anchor it says why and stays off', (tester) async {
      await _pump(tester, _Server());
      expect(_text('Set the signing location first.'), findsOneWidget);
      // Send is the footer action only once the location is fresh.
      expect(_button('Send sign links'), findsNothing);
    });

    testWidgets('with a fresh anchor it sends, then the QR handoff opens', (
      tester,
    ) async {
      final server = _Server()
        ..anchorCaptured = true
        ..anchorCapturedAt = '2026-10-13T08:30:00Z';
      await _pump(tester, server);
      expect(_enabled(tester, 'Send sign links'), isTrue);
      await _tap(tester, 'Send sign links');
      final call = server.calls.singleWhere(
        (c) => c.path.endsWith('/quicksign/p1/finalize'),
      );
      expect(call.data, {
        'title': 'Affidavit',
        'notarizationType': 'jurat',
        'sessionMode': 'in_person',
        'prepareOnly': false,
      });
      expect(_text('Hand over the sign link'), findsOneWidget);
      expect(find.byKey(const ValueKey('ienQr')), findsOneWidget);
      // The anchor controls are gone once the links are out.
      expect(_text('Capture again'), findsNothing);
    });

    testWidgets('a send that books and still throws is treated as sent', (
      tester,
    ) async {
      final server = _Server()
        ..anchorCaptured = true
        ..anchorCapturedAt = '2026-10-13T08:30:00Z'
        ..sendThrowsAfterSending = true;
      await _pump(tester, server);
      await _tap(tester, 'Send sign links');
      expect(_text('Email provider timed out'), findsNothing);
      expect(find.byKey(const ValueKey('ienQr')), findsOneWidget);
    });
  });

  group('pre-signed: anchor and QR before the seal (PAL-140 review)', () {
    // A pre-signed document arrives signed, so the client's signedAt is set before they
    // check in. Without the anchor the server refuses every check-in (anchor_missing), and
    // without the QR the client has no way in from the app (2026-10-14, merged-notarioph).
    _Server preSigned() => _Server()
      ..signingMode = 'pre_signed'
      ..principalSignedAt = '2026-10-13T08:00:00Z'
      ..linksSentAt = '2026-10-13T08:00:00Z';

    testWidgets('until the client confirms: the anchor step and the client QR', (
      tester,
    ) async {
      final server = preSigned();
      await _pump(tester, server);
      expect(_button('Capture my location'), findsOneWidget);
      // The QR is on the full-screen handoff, one tap from the step.
      await _tap(tester, 'Hand over the sign links');
      // No send result here, so the origin is the API's own (the web host on staging).
      expect(
        _qrData(tester),
        endsWith(
          '/appointments/apt-1/ien-sign?documentFileId=file-1&role=principal',
        ),
        reason: 'a pre-signed signedAt is not a check-in, so the QR stays up',
      );
      expect(
        server.calls.where((c) => c.path.endsWith('/quicksign/p1/finalize')),
        isEmpty,
        reason: 'the server counts pre-signed links as sent at prepare',
      );
    });

    testWidgets('once every party has confirmed: only the seal remains', (
      tester,
    ) async {
      final server = preSigned()..partiesComplete = true;
      await _pump(tester, server);
      expect(_button('Capture my location'), findsNothing);
      expect(find.byKey(const ValueKey('ienQr')), findsNothing);
      expect(_text('Apply seal'), findsOneWidget);
    });
  });

  group('the handoff', () {
    Future<_Server> sent(WidgetTester tester, {List<String>? shared}) async {
      final server = _Server()
        ..anchorCaptured = true
        ..anchorCapturedAt = '2026-10-13T08:30:00Z';
      await _pump(tester, server, shared: shared);
      await _tap(tester, 'Send sign links');
      return server;
    }

    testWidgets('opens on the first client QR with the exact link', (
      tester,
    ) async {
      await sent(tester);
      expect(_text('Signer 1 of 2'), findsOneWidget);
      expect(_text('Pia Client'), findsWidgets);
      expect(
        _qrData(tester),
        '$_web/appointments/apt-1/ien-sign?documentFileId=file-1&role=principal',
      );
      // The link sits below the QR, as a backup.
      final qrBottom = tester
          .getBottomLeft(find.byKey(const ValueKey('ienQr')))
          .dy;
      final linkTop = tester.getTopLeft(find.byType(SelectableText)).dy;
      expect(linkTop, greaterThan(qrBottom));
      expect(_text('Backup link'), findsOneWidget);
    });

    testWidgets('the QR fills the readable width, black on white', (
      tester,
    ) async {
      await sent(tester);
      final qr = tester.widget<QrImageView>(
        find.descendant(
          of: find.byKey(const ValueKey('ienQr')),
          matching: find.byType(QrImageView),
        ),
      );
      expect(qr.backgroundColor, AppPalette.white);
      expect(qr.eyeStyle.color, AppSemanticColors.scanInk);
      expect(qr.dataModuleStyle.color, AppSemanticColors.scanInk);
      // 402 wide phone, card and screen padding leave well over 250 px.
      expect(
        tester.getSize(find.byKey(const ValueKey('ienQr'))).width,
        greaterThan(250),
      );
      expect(
        qr.size,
        tester.getSize(find.byKey(const ValueKey('ienQr'))).width,
      );
    });

    testWidgets('has a semantics label naming the signer and role', (
      tester,
    ) async {
      final handle = tester.ensureSemantics();
      await sent(tester);
      expect(
        find.bySemanticsLabel(
          'QR code for Pia Client, Client. Scan it in the app to open their signing page.',
        ),
        findsWidgets,
      );
      handle.dispose();
    });

    testWidgets('next and previous walk every signer with their own link', (
      tester,
    ) async {
      await sent(tester);
      expect(_enabled(tester, 'Previous signer'), isFalse);
      await _tap(tester, 'Next signer');
      // The session notary has no QR; the next is the witness, on the server's link.
      expect(_text('Signer 2 of 2'), findsOneWidget);
      expect(_text('Wes Witness'), findsWidgets);
      expect(_text('Unlocks after every client has signed.'), findsOneWidget);
      expect(find.byKey(const ValueKey('ienQr')), findsNothing);
      await _tap(tester, 'Previous signer');
      expect(_text('Signer 1 of 2'), findsOneWidget);
    });
  });

  group('the signer list', () {
    IenProject project({String? principalSigned}) => IenProject.fromJson(
      (_Server()..principalSignedAt = principalSigned).project,
    );

    test(
      'clients, then extra notaries, then witnesses; own notary left out',
      () {
        final links = ienSignerLinks(
          IenProject.fromJson({
            ...project().let,
            'signatories': [
              ...(project().let['signatories'] as List),
              {
                'name': 'Nora Notary',
                'email': 'nora@example.test',
                'role': 'notary',
                'order': 4,
              },
            ],
          }),
          sessionEnpEmail: 'enp@example.test',
        );
        expect(links.map((l) => l.name), [
          'Pia Client',
          'Nora Notary',
          'Wes Witness',
        ]);
        expect(links.map((l) => l.role), [
          IenLinkRole.principal,
          IenLinkRole.enp,
          IenLinkRole.witness,
        ]);
      },
    );

    test('a witness unlocks once every client has signed', () {
      final locked = ienSignerLinks(
        project(),
        sessionEnpEmail: 'enp@example.test',
      );
      expect(locked.last.locked, isTrue);
      final open = ienSignerLinks(
        project(principalSigned: '2026-10-13T09:00:00Z'),
        sessionEnpEmail: 'enp@example.test',
      );
      expect(open.first.signed, isTrue);
      expect(open.last.locked, isFalse);
      expect(
        open.last.url,
        endsWith(
          '/appointments/apt-1/ien-sign?documentFileId=file-1&role=witness',
        ),
      );
    });
  });

  group('copy and share', () {
    testWidgets('copy puts exactly the QR data on the clipboard', (
      tester,
    ) async {
      String? copied;
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        (call) async {
          if (call.method == 'Clipboard.setData') {
            copied = (call.arguments as Map)['text'] as String?;
          }
          return null;
        },
      );
      addTearDown(
        () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
          SystemChannels.platform,
          null,
        ),
      );
      final shared = <String>[];
      final server = _Server()
        ..anchorCaptured = true
        ..anchorCapturedAt = '2026-10-13T08:30:00Z';
      await _pump(tester, server, shared: shared);
      await _tap(tester, 'Send sign links');
      await tester.ensureVisible(_button('Copy link'));
      await tester.tap(_button('Copy link'));
      // The earlier "sent" snack bar is hidden first, then this one animates in.
      await tester.pump(const Duration(milliseconds: 500));
      await tester.pump(const Duration(milliseconds: 500));
      expect(copied, _qrData(tester));
      expect(_text('Link copied.'), findsOneWidget);
      await _tap(tester, 'Share link');
      expect(shared, [_qrData(tester)]);
    });
  });
}

extension on IenProject {
  /// The raw json again, for building variants.
  Map<String, Object?> get let => {
    'id': id,
    'title': title,
    'status': status,
    'signingMode': signingMode,
    'doconchainProjectUuid': doconchainProjectUuid,
    'appointmentId': appointmentId,
    'documentFileId': documentFileId,
    'plotCompletedAt': plotCompletedAt,
    'principalSigningInviteSentAt': principalSigningInviteSentAt,
    'signatories': [
      for (final s in signatories)
        {
          'name': s.name,
          'email': s.email,
          'role': s.role,
          'order': s.order,
          'signedAt': s.signedAt,
        },
    ],
  };
}
