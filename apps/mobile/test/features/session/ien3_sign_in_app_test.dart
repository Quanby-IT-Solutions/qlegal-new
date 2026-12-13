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
import 'package:mobile/features/session/data/qsign_pages.dart';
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
/// These tests walk what happens from the open gate on, against a scripted server: live
/// mode opens the web's QSIGN signing page in the app, which records the signature on the
/// server itself; when it moves off itself the app reads the signer list. Nothing is
/// ever marked signed from the app. Pre-signed mode has no signing page.
const String _statement = 'I will sign of my own free will.';
const String _finished = 'https://app.example/appointments/appt-1/meeting';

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
        qsignPagesProvider.overrideWithValue(
          QsignPages(Uri.parse('https://app.example')),
        ),
        qsignSessionCookieProvider.overrideWithValue((Uri _) => null),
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

  group('IEN3-T01 — live mode signs on the QSIGN page inside the app', () {
    pageTest('Continue opens the QSIGN page in the app, not the browser', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester);
      await tapContinue(tester);

      expect(find.byKey(const Key('ien-sign-provider')), findsOneWidget);
      final Uri page = web.controller.loads.single.uri;
      expect(page.host, 'app.example');
      expect(page.path, '/appointments/appt-1/qsign-sign');
      expect(page.queryParameters, <String, String>{
        'documentFileId': 'file-1',
        'role': 'principal',
      });
      expect(server.markSigned, isEmpty, reason: 'nothing is signed yet');
    });

    pageTest('the page finishing reads the roster, which says signed', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester);
      await tapContinue(tester);

      // The page records the signature itself, then moves to its fallback.
      server.pageSigned = true;
      web.navigation.goTo(_finished);
      await settle(tester);

      expect(server.markSigned, isEmpty, reason: 'the app never marks signed');
      expect(find.byKey(const Key('ien-sign-signed')), findsOneWidget);
      expect(find.text(l10n.ienSignSignedTitle), findsOneWidget);
      expect(find.byKey(const Key('ien-sign-roster')), findsOneWidget);
      expect(find.text('Maria Santos'), findsOneWidget);
      expect(find.text('Atty. Reyes'), findsOneWidget);
      expect(find.text(l10n.ienSignRosterSigned), findsOneWidget);
      expect(find.text(l10n.vidSignProgress(1, 2)), findsOneWidget);
    });

    pageTest('a roster that has not caught up is asked again on "Yes"', (
      WidgetTester tester,
    ) async {
      server.signedAfterReads = 3;
      await pumpToReady(tester);
      await tapContinue(tester);

      server.pageSigned = true;
      web.navigation.goTo(_finished);
      await settle(tester);
      expect(find.byKey(const Key('ien-sign-confirming')), findsOneWidget);
      expect(find.byKey(const Key('ien-sign-signed')), findsNothing);

      await tester.ensureVisible(
        find.byKey(const Key('ien-sign-confirm-signed')),
      );
      await tester.tap(find.byKey(const Key('ien-sign-confirm-signed')));
      await settle(tester);
      await tester.pump(const Duration(seconds: 5));
      await settle(tester);
      await tester.pump(const Duration(seconds: 5));
      await settle(tester);

      expect(find.byKey(const Key('ien-sign-signed')), findsOneWidget);
      expect(server.markSigned, isEmpty);
    });

    pageTest('a declined document returns to the gate and says so', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester);
      await tapContinue(tester);

      server.declined = true;
      web.navigation.goTo(_finished);
      await settle(tester);

      expect(find.text(l10n.vidSignDeclinedByParty), findsOneWidget);
      expect(find.byKey(const Key('ien-sign-signed')), findsNothing);
    });

    pageTest('another site is not followed and ends nothing', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester);
      await tapContinue(tester);

      web.navigation.goTo('https://vendor.example/congratulations');
      await settle(tester);

      expect(find.byKey(const Key('ien-sign-provider')), findsOneWidget);
      expect(find.byKey(const Key('ien-sign-confirming')), findsNothing);
    });
  });

  group('IEN3-T02 — closing the page asks the server', () {
    pageTest(
      'closed with no signature: asks, and never marks signed on its own',
      (WidgetTester tester) async {
        await pumpToReady(tester);
        await tapContinue(tester);

        await tester.tap(find.byTooltip(l10n.vidSignClose));
        await settle(tester);

        // A closed page is not a signature (PAL-140 review, 2026-10-14).
        expect(find.byKey(const Key('ien-sign-confirming')), findsOneWidget);
        expect(find.text(l10n.ienSignAskSigned), findsOneWidget);

        await tester.ensureVisible(
          find.byKey(const Key('ien-sign-not-signed')),
        );
        await tester.tap(find.byKey(const Key('ien-sign-not-signed')));
        await settle(tester);

        expect(find.byKey(const Key('ien-sign-ready')), findsOneWidget);
        expect(find.text(l10n.vidSignNotRecorded), findsOneWidget);
        expect(server.markSigned, isEmpty);

        // Signing again opens the page again.
        await tapContinue(tester);
        expect(web.controller.loads, hasLength(2));
        expect(find.byKey(const Key('ien-sign-provider')), findsOneWidget);
      },
    );

    pageTest('closed, then "Yes, I signed": the roster decides', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester);
      await tapContinue(tester);

      await tester.tap(find.byTooltip(l10n.vidSignClose));
      await settle(tester);
      expect(find.text(l10n.ienSignAskSigned), findsOneWidget);

      server.pageSigned = true;
      await tester.ensureVisible(
        find.byKey(const Key('ien-sign-confirm-signed')),
      );
      await tester.tap(find.byKey(const Key('ien-sign-confirm-signed')));
      await settle(tester);

      expect(server.markSigned, isEmpty);
      expect(find.byKey(const Key('ien-sign-signed')), findsOneWidget);
    });

    pageTest('closed after the page already recorded it: signed', (
      WidgetTester tester,
    ) async {
      server.signedAlready = true;
      await pumpToReady(tester);
      await tapContinue(tester);

      await tester.tap(find.byTooltip(l10n.vidSignClose));
      await settle(tester);

      expect(find.byKey(const Key('ien-sign-signed')), findsOneWidget);
      expect(server.markSigned, isEmpty);
    });
  });

  group('IEN3-T03 — pre-signed mode has no provider page', () {
    pageTest('the signer attests and taps Done', (WidgetTester tester) async {
      server
        ..signingMode = 'pre_signed'
        ..isViewer = true;
      await pumpToReady(tester);

      expect(find.text(l10n.ienSignPreSignedReadyBody), findsOneWidget);
      expect(find.text(l10n.ienSignContinue), findsNothing);

      await tester.ensureVisible(find.byKey(const Key('ien-sign-continue')));
      await tester.tap(find.text(l10n.ienSignDone));
      await settle(tester);

      expect(server.attestationPosts.single['role'], 'principal');
      expect(web.controller.loads, isEmpty);
      expect(find.byKey(const Key('ien-sign-attested')), findsOneWidget);
      expect(find.text(l10n.ienSignAttestedTitle), findsOneWidget);
    });

    /// Attest-only: no provider page, the statement is filed, the page reads attested.
    Future<void> expectAttestOnly(WidgetTester tester) async {
      expect(find.text(l10n.ienSignPreSignedReadyBody), findsOneWidget);
      await tester.ensureVisible(find.byKey(const Key('ien-sign-continue')));
      await tester.tap(find.text(l10n.ienSignDone));
      await settle(tester);
      expect(web.controller.loads, isEmpty);
      expect(find.byKey(const Key('ien-sign-attested')), findsOneWidget);
    }

    /// The signing page: the statement is filed, then the QSIGN page opens.
    Future<void> expectSigningPage(WidgetTester tester, String role) async {
      expect(find.text(l10n.ienSignPreSignedReadyBody), findsNothing);
      await tapContinue(tester);
      expect(server.attestationPosts, hasLength(1));
      expect(web.controller.loads.single.uri.queryParameters['role'], role);
      expect(find.byKey(const Key('ien-sign-attested')), findsNothing);
    }

    pageTest('an unsigned principal gets the signing page', (
      WidgetTester tester,
    ) async {
      server.signingMode = 'pre_signed';
      await pumpToReady(tester);
      await expectSigningPage(tester, 'principal');
    });

    pageTest('a principal already marked signed only attests', (
      WidgetTester tester,
    ) async {
      server
        ..signingMode = 'pre_signed'
        ..signedAlready = true;
      await pumpToReady(tester);
      await expectAttestOnly(tester);
    });

    pageTest('an unsigned witness gets the signing page', (
      WidgetTester tester,
    ) async {
      server
        ..signingMode = 'pre_signed'
        ..myRole = 'witness'
        ..principalSignedUpload = true;
      await pumpToReady(tester, role: 'witness');
      await expectSigningPage(tester, 'witness');
    });

    pageTest('a viewer witness only attests', (WidgetTester tester) async {
      server
        ..signingMode = 'pre_signed'
        ..myRole = 'witness'
        ..isViewer = true
        ..principalSignedUpload = true;
      await pumpToReady(tester, role: 'witness');
      await expectAttestOnly(tester);
      expect(server.attestationPosts.single['role'], 'witness');
    });

    pageTest('the unassigned uploader only attests, as principal', (
      WidgetTester tester,
    ) async {
      server
        ..signingMode = 'pre_signed'
        ..assigned = false;
      await pumpToReady(tester);
      await expectAttestOnly(tester);
      expect(server.attestationPosts.single['role'], 'principal');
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

    pageTest('the signing page opens as the notary', (
      WidgetTester tester,
    ) async {
      await pumpToReady(tester, role: 'enp');
      await tapContinue(tester);

      expect(web.controller.loads.single.uri.queryParameters['role'], 'enp');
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

    test('signers use the appointment id as the meeting id', () {
      expect(
        HttpIenSigningClient.signersEndpoint('appt-1', 'file-1'),
        endsWith('/sessions/meetings/appt-1/documents/file-1/signers'),
      );
    });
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

  /// The signer's capacity, roster flags, and whether they are on the roster at all.
  String myRole = 'principal';
  bool isViewer = false;
  bool assigned = true;

  /// A second, already-signed principal row, so a witness is not held back.
  bool principalSignedUpload = false;

  /// The signer list already reads signed before the page is opened.
  bool signedAlready = false;

  /// The QSIGN page recorded the signature on the server.
  bool pageSigned = false;

  /// A party refused the document.
  bool declined = false;

  /// How many roster reads pass before this signer reads signed, once the page signed.
  int signedAfterReads = 0;

  int _reads = 0;

  /// Any `mark-signed` the app sends. QSIGN records its own act: this stays empty.
  final List<Map<String, Object?>> markSigned = <Map<String, Object?>>[];
  final List<Map<String, Object?>> attestationPosts = <Map<String, Object?>>[];

  /// Reads of the notarial book's status (IEN-8: the notary's sign page makes none).
  int enbReads = 0;

  @override
  void close({bool force = false}) {}

  Map<String, Object?> _attestation() => <String, Object?>{
    'attestations': <Object?>[],
    'requiredRoles': <Object?>['principal'],
    'attestationRequired': true,
    'signingMode': signingMode,
    'viewerRole': myRole,
    'viewerAcknowledgmentText': _statement,
    'viewerAcknowledged': acknowledged,
  };

  bool get _signed =>
      signedAlready || (pageSigned && _reads > signedAfterReads);

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final String path = Uri.parse(options.path).path;
    Object? body = <String, Object?>{};
    const int status = 200;

    if (path.endsWith('/appointments/appt-1')) {
      body = <String, Object?>{
        'id': 'appt-1',
        'status': 'confirmed',
        'scheduledAt': DateTime.utc(2026, 11, 4, 6, 30).toIso8601String(),
        'sessionMode': 'in_person',
        'notarizationType': 'acknowledgment',
        'clientId': 'client-1',
      };
    } else if (path.endsWith('/appointments/appt-1/ien-attestations')) {
      body = _attestation();
    } else if (path.endsWith('/appointments/appt-1/ien-attestation')) {
      attestationPosts.add(Map<String, Object?>.from(options.data as Map));
      acknowledged = true;
      body = _attestation();
    } else if (path.endsWith('/documents/file-1/mark-signed')) {
      markSigned.add(<String, Object?>{'path': path});
    } else if (path.endsWith('/documents/file-1/signers')) {
      _reads++;
      body = <String, Object?>{
        'signers': <Object?>[
          if (principalSignedUpload)
            <String, Object?>{
              'userId': 'other-1',
              'email': 'other@example.ph',
              'role': 'principal',
              'status': 'signed',
              'isViewer': true,
            },
          if (assigned)
            <String, Object?>{
              'userId': 'client-1',
              'email': 'maria@example.ph',
              'displayName': 'Maria Santos',
              'role': myRole,
              'sequence': 1,
              'status': _signed || isViewer ? 'signed' : 'current',
              'isViewer': isViewer,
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
        if (declined) 'doconchainDeclined': true,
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
