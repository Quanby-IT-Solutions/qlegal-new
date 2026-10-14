import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
// ignore: depend_on_referenced_packages
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/session/data/device_location.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/public_egress_probe.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_controller.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../support/fake_webview_platform.dart';

/// `IEN-3` (PAL-135) — an in-person signer signs inside the app.
///
/// IEN-2 stopped at an open gate and opened the signing link in the browser, after which
/// the app asked nothing: no `mark-signed`, no look at who had signed. These tests walk
/// what happens from the open gate on, against a scripted server, in the order web's
/// `ien-sign-route-entry.tsx` runs it: live mode opens the provider's page and, on return,
/// marks the signer signed and reads the signer list; pre-signed mode has no provider page.
const String _statement = 'I will sign of my own free will.';
const String _return =
    'https://app.example/quicksign/docusign-return?event=signing_complete';

void main() {
  late SharedPreferences prefs;
  late AppL10n l10n;
  late _Server server;
  late FakeWebViewPlatform web;
  late DateTime now;
  ProviderContainer? container;

  setUpAll(() async {
    l10n = await AppL10n.delegate.load(AppLocale.english);
  });

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
    now = DateTime.utc(2026, 11, 4, 6, 20);
    server = _Server();
    web = FakeWebViewPlatform();
    WebViewPlatform.instance = web;
  });

  Future<void> settle(WidgetTester tester) async {
    for (int i = 0; i < 20; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
  }

  void pageTest(String name, Future<void> Function(WidgetTester tester) body) {
    testWidgets(name, (WidgetTester tester) async {
      await body(tester);
      await tester.pumpWidget(const SizedBox());
      container?.dispose();
      container = null;
    });
  }

  /// Opens the page and walks it to the open gate: statement ticked, check-in done.
  Future<void> pumpToReady(
    WidgetTester tester, {
    String role = 'principal',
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
        deviceLocationProbeProvider.overrideWithValue(_Probe()),
        publicEgressProbeProvider.overrideWithValue(const _NoEgress()),
        ienSignClockProvider.overrideWithValue(() => now),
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
            documentFileId: 'file-1',
            role: role,
          ),
        ),
      ),
    );
    await settle(tester);
    await tester.ensureVisible(
      find.byKey(const Key('ien-sign-statement-tick')),
    );
    await tester.tap(find.byKey(const Key('ien-sign-statement-tick')));
    await settle(tester);
    expect(find.byKey(const Key('ien-sign-ready')), findsOneWidget);
  }

  Future<void> tapContinue(WidgetTester tester) async {
    await tester.ensureVisible(find.byKey(const Key('ien-sign-continue')));
    await tester.tap(find.byKey(const Key('ien-sign-continue')));
    await settle(tester);
  }

  group('IEN3-T01 — live mode signs inside the app', () {
    pageTest('Continue opens the provider page in the app, not the browser', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester);
      await tapContinue(tester);

      expect(find.byKey(const Key('ien-sign-provider')), findsOneWidget);
      expect(
        web.controller.loads.single.uri.toString(),
        'https://sign.example/doc',
      );
      expect(server.markSigned, isEmpty, reason: 'nothing is signed yet');
    });

    pageTest('a completed signature is marked and the roster reads signed', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester);
      await tapContinue(tester);

      web.navigation.goTo(_return);
      await settle(tester);

      expect(server.markSigned.single, <String, Object?>{
        'meetingId': 'appt-1',
        'documentId': 'file-1',
      });
      expect(find.byKey(const Key('ien-sign-signed')), findsOneWidget);
      expect(find.text(l10n.ienSignSignedTitle), findsOneWidget);
      expect(find.byKey(const Key('ien-sign-roster')), findsOneWidget);
      expect(find.text('Maria Santos'), findsOneWidget);
      expect(find.text('Atty. Reyes'), findsOneWidget);
      expect(find.text(l10n.ienSignRosterSigned), findsOneWidget);
      expect(find.text(l10n.vidSignProgress(1, 2)), findsOneWidget);
    });

    pageTest('the roster is read until this signer reads signed', (
      WidgetTester tester,
    ) async {
      server.signedAfterReads = 2;
      await pumpToReady(tester);
      await tapContinue(tester);

      web.navigation.goTo(_return);
      await settle(tester);
      expect(find.byKey(const Key('ien-sign-confirming')), findsOneWidget);
      expect(find.byKey(const Key('ien-sign-signed')), findsNothing);

      await tester.pump(const Duration(seconds: 5));
      await settle(tester);
      await tester.pump(const Duration(seconds: 5));
      await settle(tester);

      expect(find.byKey(const Key('ien-sign-signed')), findsOneWidget);
    });

    pageTest('a provider event that is not a signature never marks signed', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester);
      await tapContinue(tester);

      web.navigation.goTo(
        'https://app.example/quicksign/docusign-return?event=cancel',
      );
      await settle(tester);

      expect(server.markSigned, isEmpty);
      expect(find.byKey(const Key('ien-sign-ready')), findsOneWidget);
      expect(find.text(l10n.vidSignNotRecorded), findsOneWidget);
      final QButtonProbe go = QButtonProbe(tester, 'ien-sign-continue');
      expect(go.enabled, isTrue, reason: 'the sign action is still there');
    });

    pageTest('a declined document returns to the gate and says so', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester);
      await tapContinue(tester);

      web.navigation.goTo(
        'https://app.example/quicksign/docusign-return?event=decline',
      );
      await settle(tester);

      expect(server.markSigned, isEmpty);
      expect(find.text(l10n.vidSignDeclinedByParty), findsOneWidget);
      expect(find.byKey(const Key('ien-sign-signed')), findsNothing);
    });
  });

  group('IEN3-T02 — closing the page asks the server', () {
    pageTest('closed with no signature: asks, and never marks signed on its own', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester);
      await tapContinue(tester);

      await tester.tap(find.byTooltip(l10n.vidSignClose));
      await settle(tester);

      // A closed page is not a signature: a cancelled notary page on a pre-signed session
      // was accepted by the server and completed it (PAL-140 review, 2026-10-14).
      expect(find.byKey(const Key('ien-sign-confirming')), findsOneWidget);
      expect(find.text(l10n.ienSignAskSigned), findsOneWidget);
      expect(server.markSigned, isEmpty);

      await tester.ensureVisible(find.byKey(const Key('ien-sign-not-signed')));
      await tester.tap(find.byKey(const Key('ien-sign-not-signed')));
      await settle(tester);

      expect(find.byKey(const Key('ien-sign-ready')), findsOneWidget);
      expect(find.text(l10n.vidSignNotRecorded), findsOneWidget);
      expect(server.markSigned, isEmpty);

      // The link is single-use, so signing again asks for a fresh one.
      await tapContinue(tester);
      expect(server.signUrlQueries, hasLength(2));
      expect(find.byKey(const Key('ien-sign-provider')), findsOneWidget);
    });

    pageTest('closed, then "Yes, I signed": the server is told once', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester);
      await tapContinue(tester);

      await tester.tap(find.byTooltip(l10n.vidSignClose));
      await settle(tester);
      expect(server.markSigned, isEmpty);

      await tester.ensureVisible(
        find.byKey(const Key('ien-sign-confirm-signed')),
      );
      await tester.tap(find.byKey(const Key('ien-sign-confirm-signed')));
      await settle(tester);

      expect(server.markSigned, hasLength(1));
      expect(find.byKey(const Key('ien-sign-signed')), findsOneWidget);
    });

    pageTest('closed after the provider already told the server: signed', (
      WidgetTester tester,
    ) async {
      server.signedAlready = true;
      await pumpToReady(tester);
      await tapContinue(tester);

      await tester.tap(find.byTooltip(l10n.vidSignClose));
      await settle(tester);

      expect(find.byKey(const Key('ien-sign-signed')), findsOneWidget);
      expect(
        server.markSigned,
        isEmpty,
        reason: 'the server already knew; nothing to tell it',
      );
    });

    pageTest('the vendor finish page is treated as a close, not a signature', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester);
      await tapContinue(tester);

      web.navigation.goTo('https://vendor.example/congratulations');
      await settle(tester);

      expect(find.byKey(const Key('ien-sign-confirming')), findsOneWidget);
      expect(find.text(l10n.ienSignAskSigned), findsOneWidget);
      expect(server.markSigned, isEmpty);
    });

    pageTest('signed, but the server could not be told: never a failed sign', (
      WidgetTester tester,
    ) async {
      server.markSignedFails = true;
      await pumpToReady(tester);
      await tapContinue(tester);

      web.navigation.goTo(_return);
      await settle(tester);

      expect(find.byKey(const Key('ien-sign-confirming')), findsOneWidget);
      expect(find.text(l10n.vidSignMarkFailed), findsOneWidget);

      // The signer checks again; this time the server takes it.
      server.markSignedFails = false;
      await tester.pump(const Duration(seconds: 70));
      await settle(tester);
      await tester.ensureVisible(
        find.byKey(const Key('ien-sign-check-signed')),
      );
      await tester.tap(find.byKey(const Key('ien-sign-check-signed')));
      await settle(tester);

      expect(find.byKey(const Key('ien-sign-signed')), findsOneWidget);
    });
  });

  group('IEN3-T03 — pre-signed mode has no provider page', () {
    pageTest('the signer attests and taps Done', (WidgetTester tester) async {
      server.signingMode = 'pre_signed';
      await pumpToReady(tester);

      expect(find.text(l10n.ienSignPreSignedReadyBody), findsOneWidget);
      expect(find.text(l10n.ienSignContinue), findsNothing);

      await tester.ensureVisible(find.byKey(const Key('ien-sign-continue')));
      await tester.tap(find.text(l10n.ienSignDone));
      await settle(tester);

      expect(server.attestationPosts.single['role'], 'principal');
      expect(server.signUrlQueries, isEmpty, reason: 'no signing link asked');
      expect(web.controller.loads, isEmpty);
      expect(find.byKey(const Key('ien-sign-attested')), findsOneWidget);
      expect(find.text(l10n.ienSignAttestedTitle), findsOneWidget);
    });
  });

  group('IEN8 — the notary opens the same page as the notary', () {
    pageTest('the notary is not told to stand near a notary', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester, role: 'enp');

      expect(find.text(l10n.ienSignPresenceTitleNotary), findsOneWidget);
      expect(find.text(l10n.ienSignReadyBodyNotary), findsOneWidget);
      expect(find.text(l10n.ienSignPresenceTitle), findsNothing);
      expect(find.text(l10n.ienSignReadyBody), findsNothing);
    });

    pageTest('a client still reads the client wording', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester);

      expect(find.text(l10n.ienSignPresenceTitle), findsOneWidget);
      expect(find.text(l10n.ienSignReadyBody), findsOneWidget);
      expect(find.text(l10n.ienSignPresenceTitleNotary), findsNothing);
    });

    pageTest('the sign link is asked for with role=enp', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester, role: 'enp');
      await tapContinue(tester);

      expect(server.signUrlQueries.single['role'], 'enp');
      expect(find.byKey(const Key('ien-sign-provider')), findsOneWidget);
    });

    pageTest(
      'once signed the notary is sent back to the card, not to the book',
      (WidgetTester tester) async {
        server.signedAlready = true;
        await pumpToReady(tester, role: 'enp');
        await tapContinue(tester);
        await tester.tap(find.byTooltip(l10n.vidSignClose));
        await settle(tester);

        expect(find.byKey(const Key('ien-sign-signed')), findsOneWidget);
        expect(find.text(l10n.ienSignSealedBody), findsOneWidget);
        expect(find.text(l10n.ienSignSignedBody), findsNothing);
        expect(server.enbReads, 0, reason: 'the notary does not sign the book');
      },
    );
  });

  group('IEN3-T04 — the client reads the mode and the roster', () {
    test('signingMode comes from the attestation read', () {
      final SignerAttestation pre = SignerAttestation.fromJson(
        <String, Object?>{'signingMode': 'pre_signed'},
      );
      final SignerAttestation unknown = SignerAttestation.fromJson(
        <String, Object?>{'signingMode': 'something_new'},
      );
      expect(pre.isPreSigned, isTrue);
      expect(unknown.isPreSigned, isFalse, reason: 'unreadable reads as live');
      expect(const SignerAttestation.notRequired().isPreSigned, isFalse);
    });

    test(
      'mark-signed and signers use the appointment id as the meeting id',
      () {
        expect(
          HttpIenSigningClient.markSignedEndpoint('appt-1', 'file-1'),
          endsWith('/sessions/meetings/appt-1/documents/file-1/mark-signed'),
        );
        expect(
          HttpIenSigningClient.signersEndpoint('appt-1', 'file-1'),
          endsWith('/sessions/meetings/appt-1/documents/file-1/signers'),
        );
      },
    );

    test(
      'the request carries meetingId and documentId, as the contract has',
      () async {
        final _Server s = _Server();
        final HttpIenSigningClient client = HttpIenSigningClient(
          Dio()..httpClientAdapter = s,
        );
        await client.markSigned(meetingId: 'appt-1', documentId: 'file-1');
        expect(s.markSigned.single, <String, Object?>{
          'meetingId': 'appt-1',
          'documentId': 'file-1',
        });
      },
    );
  });
}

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

class _Probe implements DeviceLocationProbe {
  @override
  Future<DeviceFixOutcome> fix() async => const DeviceFixOutcome.found(
    DeviceFix(latitude: 14.5995, longitude: 120.9842, accuracyMeters: 10),
  );

  @override
  Future<bool> openLocationSettings() async => true;
}

/// The server, scripted. The gate is open from the first read.
class _Server implements HttpClientAdapter {
  String signingMode = 'live';
  bool acknowledged = false;
  bool markSignedFails = false;

  /// The signer list already reads signed before anything is marked.
  bool signedAlready = false;

  /// How many roster reads pass before this signer reads signed, once marked.
  int signedAfterReads = 0;

  bool _marked = false;
  int _reads = 0;

  final List<Map<String, Object?>> markSigned = <Map<String, Object?>>[];
  final List<Map<String, Object?>> attestationPosts = <Map<String, Object?>>[];
  final List<Map<String, Object?>> signUrlQueries = <Map<String, Object?>>[];

  /// Reads of the notarial book's status (IEN-8: the notary's sign page makes none).
  int enbReads = 0;

  @override
  void close({bool force = false}) {}

  Map<String, Object?> _attestation() => <String, Object?>{
    'attestations': <Object?>[],
    'requiredRoles': <Object?>['principal'],
    'attestationRequired': true,
    'signingMode': signingMode,
    'viewerRole': 'principal',
    'viewerAcknowledgmentText': _statement,
    'viewerAcknowledged': acknowledged,
  };

  bool get _signed => signedAlready || (_marked && _reads > signedAfterReads);

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final String path = Uri.parse(options.path).path;
    Object? body = <String, Object?>{};
    int status = 200;

    if (path.endsWith('/appointments/appt-1')) {
      body = <String, Object?>{
        'id': 'appt-1',
        'status': 'confirmed',
        'scheduledAt': DateTime.utc(2026, 11, 4, 6, 30).toIso8601String(),
        'sessionMode': 'in_person',
        'notarizationType': 'acknowledgment',
      };
    } else if (path.endsWith('/appointments/appt-1/ien-attestations')) {
      body = _attestation();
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
    } else if (path.endsWith('/documents/file-1/mark-signed')) {
      if (markSignedFails) {
        status = 500;
      } else {
        markSigned.add(Map<String, Object?>.from(options.data as Map));
        _marked = true;
        body = <String, Object?>{'ok': true};
      }
    } else if (path.endsWith('/documents/file-1/signers')) {
      _reads++;
      body = <String, Object?>{
        'signers': <Object?>[
          <String, Object?>{
            'userId': 'client-1',
            'email': 'maria@example.ph',
            'displayName': 'Maria Santos',
            'role': 'principal',
            'sequence': 1,
            'status': _signed ? 'signed' : 'current',
          },
          <String, Object?>{
            'userId': 'notary-1',
            'email': 'notary@example.ph',
            'displayName': 'Atty. Reyes',
            'role': 'notary',
            'sequence': 2,
            'status': 'waiting',
          },
        ],
        'signedCount': _signed ? 1 : 0,
        'totalCount': 2,
      };
    } else if (path.endsWith('/enb-signing')) {
      enbReads++;
    } else if (path.endsWith('/sessions/liveness/daily/status')) {
      body = <String, Object?>{'isVerified': true};
    } else if (path.endsWith('/sessions/location/vpn-check')) {
      body = <String, Object?>{'checked': true, 'isVpn': false};
    } else if (path.endsWith('/sessions/location/verify')) {
      body = <String, Object?>{'allowed': true, 'reason': 'in_philippines'};
    } else if (path.endsWith('/sessions/presence/capture') ||
        path.endsWith('/sessions/presence/status')) {
      body = <String, Object?>{
        'gateOpen': true,
        'blockedReason': null,
        'distanceMeters': 5,
        'radiusMeters': 50,
        'captured': true,
      };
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
