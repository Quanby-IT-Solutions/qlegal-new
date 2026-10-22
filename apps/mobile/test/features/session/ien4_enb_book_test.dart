import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/data/delivery_seams.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/session/data/device_location.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/public_egress_probe.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_controller.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// `IEN-4` (PAL-136) — after an in-person signature the page follows the notarial book
/// and ends on the sealed PDF.
///
/// The page is opened at the book link (`IenSignRoute.book`), which is the same controller
/// and the same book section the signed and attested ends of the sign page use. The server
/// is scripted; each test sets what `GET /sessions/meetings/{id}/enb-signing` and the
/// appointment say and reads the page.
void main() {
  late SharedPreferences prefs;
  late _Server server;
  late _Clipboard clipboard;
  late List<String> written;
  ProviderContainer? container;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
    server = _Server();
    clipboard = _Clipboard();
    written = <String>[];
  });

  Future<void> settle(WidgetTester tester) async {
    for (int i = 0; i < 20; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
  }

  ProviderContainer makeContainer() {
    final Dio dio = Dio()..httpClientAdapter = server;
    final ProviderContainer c = container = ProviderContainer(
      retry: (int _, Object _) => null,
      overrides: [
        dioProvider.overrideWithValue(dio),
        sharedPreferencesProvider.overrideWithValue(prefs),
        deviceLocationProbeProvider.overrideWithValue(_Probe()),
        publicEgressProbeProvider.overrideWithValue(const _NoEgress()),
        clipboardWriterProvider.overrideWithValue(clipboard),
        ienSealedFileWriterProvider.overrideWithValue((
          String name,
          List<int> bytes,
        ) async {
          written.add('$name:${bytes.length}');
          return '/tmp/$name.pdf';
        }),
      ],
    );
    c.listen(dailyLivenessControllerProvider, (_, _) {});
    return c;
  }

  Future<void> pumpBook(WidgetTester tester) async {
    tester.view.physicalSize = const Size(402, 874);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: makeContainer(),
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          home: const IenSignRoute.book(appointmentId: 'appt-1'),
        ),
      ),
    );
    await settle(tester);
  }

  void pageTest(String name, Future<void> Function(WidgetTester tester) body) {
    testWidgets(name, (WidgetTester tester) async {
      await body(tester);
      await tester.pumpWidget(const SizedBox());
      container?.dispose();
      container = null;
    });
  }

  group('IEN4-T01 — live mode has nothing to sign', () {
    pageTest('the page says the book entry is handled and draws no pad', (
      WidgetTester tester,
    ) async {
      server.live = true;
      server.enbStatus = 'active';
      await pumpBook(tester);

      expect(find.byKey(const Key('ien-book-live')), findsOneWidget);
      expect(
        find.text('Nothing to sign for the notarial book'),
        findsOneWidget,
      );
      expect(find.byType(QSignaturePad), findsNothing);
      expect(find.byKey(const Key('ien-book-sheet')), findsNothing);
      expect(server.signPosts, isEmpty);
    });

    pageTest('a book the notary has not opened reads as waiting', (
      WidgetTester tester,
    ) async {
      server.live = false;
      server.enbStatus = 'not_started';
      await pumpBook(tester);
      expect(find.byKey(const Key('ien-book-waiting')), findsOneWidget);
    });
  });

  group('IEN4-T02 — pre-signed: gate, then the pad, then completed', () {
    pageTest('the check runs again before the pad opens', (
      WidgetTester tester,
    ) async {
      server.enbStatus = 'active';
      server.pending = true;
      server.requiresPresence = true;
      await pumpBook(tester);

      // The gate ran (liveness read, location verified, presence captured) and, being
      // open, opened the pad by itself.
      expect(server.captures, 1, reason: 'presence was captured again');
      expect(find.byKey(const Key('ien-book-sheet')), findsOneWidget);
      expect(find.byType(QSignaturePad), findsOneWidget);
    });

    pageTest('a closed gate keeps the pad away and says why', (
      WidgetTester tester,
    ) async {
      server.enbStatus = 'active';
      server.pending = true;
      server.requiresPresence = true;
      server.gateOpen = false;
      await pumpBook(tester);

      expect(find.byKey(const Key('ien-book-gate')), findsOneWidget);
      expect(find.byKey(const Key('ien-book-sheet')), findsNothing);
      expect(find.byKey(const Key('ien-sign-presence')), findsOneWidget);
      expect(server.signPosts, isEmpty);
    });

    pageTest('no second check when the server does not ask for one', (
      WidgetTester tester,
    ) async {
      server.enbStatus = 'active';
      server.pending = true;
      server.requiresPresence = false;
      await pumpBook(tester);
      expect(server.captures, 0);
      expect(find.byKey(const Key('ien-book-sheet')), findsOneWidget);
    });

    testWidgets('the pad signature is sent and the page reads recorded', (
      WidgetTester tester,
    ) async {
      server.enbStatus = 'active';
      server.pending = true;
      await pumpBook(tester);
      final ProviderContainer c = container!;
      final IenSignController controller = c.read(
        ienSignControllerProvider(
          const IenSignArgs(appointmentId: 'appt-1', bookOnly: true),
        ).notifier,
      );

      await tester.runAsync(() async {
        await controller.signBook(
          'req-1',
          QSignature(
            strokes: <List<Offset>>[
              <Offset>[const Offset(10, 10), const Offset(80, 40)],
            ],
            size: const Size(200, 100),
          ),
        );
      });
      await settle(tester);

      final Map<String, Object?> post = server.signPosts.single;
      expect(post['requestId'], 'req-1');
      expect(post['meetingId'], 'appt-1');
      expect(post['signatureAcknowledgment'], EnbAcknowledgment.text);
      expect(
        (post['signatureImageData'] as String?) ?? '',
        startsWith('data:image/png;base64,'),
      );
      expect(find.byKey(const Key('ien-book-sheet')), findsNothing);
      expect(find.byKey(const Key('ien-book-recorded')), findsOneWidget);

      await tester.pumpWidget(const SizedBox());
      c.dispose();
      container = null;
    });

    testWidgets(
      'a sign that landed but whose answer failed reads recorded, not refused',
      (WidgetTester tester) async {
        server.enbStatus = 'active';
        server.pending = true;
        server.signLandsThenFails = true;
        await pumpBook(tester);
        final ProviderContainer c = container!;
        final IenSignArgs args = const IenSignArgs(
          appointmentId: 'appt-1',
          bookOnly: true,
        );
        await tester.runAsync(
          () => c
              .read(ienSignControllerProvider(args).notifier)
              .signBook('req-1', null),
        );
        await settle(tester);

        expect(server.signPosts, hasLength(1));
        expect(c.read(ienSignControllerProvider(args)).bookFailure, isNull);
        expect(find.byKey(const Key('ien-book-sheet')), findsNothing);
        expect(find.byKey(const Key('ien-book-recorded')), findsOneWidget);

        await tester.pumpWidget(const SizedBox());
        c.dispose();
        container = null;
      },
    );

    pageTest('a refusal keeps the pad open with the shell\'s words', (
      WidgetTester tester,
    ) async {
      server.enbStatus = 'active';
      server.pending = true;
      server.signFails = true;
      await pumpBook(tester);
      final IenSignController controller = container!.read(
        ienSignControllerProvider(
          const IenSignArgs(appointmentId: 'appt-1', bookOnly: true),
        ).notifier,
      );
      unawaited(controller.signBook('req-1', null));
      await settle(tester);

      expect(find.byKey(const Key('ien-book-sheet')), findsOneWidget);
      expect(
        container!
            .read(
              ienSignControllerProvider(
                const IenSignArgs(appointmentId: 'appt-1', bookOnly: true),
              ),
            )
            .bookFailure,
        isNotNull,
      );
    });
  });

  group('IEN4-T03 — ended: notarised, the sealed PDF and its password', () {
    pageTest('shows Notarised, the open action and the password', (
      WidgetTester tester,
    ) async {
      server.enbStatus = 'completed';
      server.apptStatus = 'ended';
      server.sealed = true;
      await pumpBook(tester);

      expect(find.byKey(const Key('ien-book-notarised')), findsOneWidget);
      expect(find.text('Notarised'), findsOneWidget);
      expect(find.byKey(const Key('ien-book-open-pdf')), findsOneWidget);
      expect(find.byKey(const Key('ien-book-password')), findsOneWidget);
      expect(find.text('Xk3p-91fa'), findsOneWidget);
    });

    pageTest('ended before the seal exists says it is being prepared', (
      WidgetTester tester,
    ) async {
      server.enbStatus = 'completed';
      server.apptStatus = 'ended';
      server.sealed = false;
      await pumpBook(tester);

      expect(find.byKey(const Key('ien-book-notarised')), findsOneWidget);
      expect(find.byKey(const Key('ien-book-open-pdf')), findsNothing);
      expect(find.byKey(const Key('ien-book-password')), findsNothing);
      expect(
        find.text(
          'Your sealed PDF is being prepared. This page updates by itself.',
        ),
        findsOneWidget,
      );
    });

    pageTest('opening fetches the bytes, saves them and copies the password', (
      WidgetTester tester,
    ) async {
      server.enbStatus = 'completed';
      server.apptStatus = 'ended';
      server.sealed = true;
      await pumpBook(tester);

      final IenSignController controller = container!.read(
        ienSignControllerProvider(
          const IenSignArgs(appointmentId: 'appt-1', bookOnly: true),
        ).notifier,
      );
      ({String path, String? password})? opened;
      unawaited(controller.openSealed().then((v) => opened = v));
      await settle(tester);

      expect(opened, isNotNull);
      final opened2 = opened!;
      expect(opened2.password, 'Xk3p-91fa');
      expect(opened2.path, '/tmp/file-1.pdf');
      // Five, with the fixture: the sealed-PDF fetch wants a document behind the magic,
      // not the magic on its own.
      expect(written, <String>['file-1:5']);
      expect(clipboard.copied, <String>['Xk3p-91fa']);
      expect(server.pdfFetches, 1);
    });
  });

  group('IEN4-T04 — the route and the client', () {
    test('the enb-sign route is registered at web\'s path', () {
      final AppRoute route = RouteRegistry.routes.firstWhere(
        (AppRoute r) => r.name == 'ien_enb_sign',
      );
      expect(route.path, '/appointments/:id/enb-sign');
      expect(route.isFullScreen, isTrue);
    });

    test(
      'the status read carries the meeting id the way the contract has',
      () async {
        final HttpEnbSigningClient client = HttpEnbSigningClient(
          Dio()..httpClientAdapter = server,
        );
        server.enbStatus = 'active';
        server.pending = true;
        server.requiresPresence = true;
        final EnbSigningStatus status = await client.status('appt-1');

        expect(
          HttpEnbSigningClient.statusEndpoint('appt-1'),
          endsWith('/sessions/meetings/appt-1/enb-signing'),
        );
        expect(server.statusQueries.single, <String, Object?>{
          'meetingId': 'appt-1',
        });
        expect(status.phase, EnbPhase.active);
        expect(status.hasWork, isTrue);
        expect(status.requiresPresence, isTrue);
        expect(status.usesProviderSignature, isFalse);
      },
    );

    test(
      'the sign request sends requestId, the statement and the image',
      () async {
        final HttpEnbSigningClient client = HttpEnbSigningClient(
          Dio()..httpClientAdapter = server,
        );
        await client.sign(
          meetingId: 'appt-1',
          requestId: 'req-1',
          acknowledgment: EnbAcknowledgment.text,
          signatureImageData: 'data:image/png;base64,AAAA',
        );
        expect(
          HttpEnbSigningClient.signEndpoint('appt-1'),
          endsWith('/sessions/meetings/appt-1/enb-signing/sign'),
        );
        expect(server.signPosts.single, <String, Object?>{
          'meetingId': 'appt-1',
          'requestId': 'req-1',
          'signatureAcknowledgment': EnbAcknowledgment.text,
          'signatureImageData': 'data:image/png;base64,AAAA',
        });
      },
    );

    test(
      'a live sign request omits the image rather than sending null',
      () async {
        final HttpEnbSigningClient client = HttpEnbSigningClient(
          Dio()..httpClientAdapter = server,
        );
        await client.sign(
          meetingId: 'appt-1',
          requestId: 'req-1',
          acknowledgment: EnbAcknowledgment.text,
        );
        expect(
          server.signPosts.single.containsKey('signatureImageData'),
          isFalse,
        );
      },
    );
  });
}

class _Clipboard implements ClipboardWriter {
  final List<String> copied = <String>[];
  @override
  Future<void> copy(String text) async => copied.add(text);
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

/// The server, scripted.
class _Server implements HttpClientAdapter {
  bool live = false;
  String enbStatus = 'not_started';
  bool pending = false;
  bool requiresPresence = false;
  bool gateOpen = true;
  bool signFails = false;

  /// The sign is recorded, but the phone never gets the answer: a 400, as a retry after a
  /// client-side timeout receives ("Session is no longer active").
  bool signLandsThenFails = false;
  String apptStatus = 'confirmed';
  bool sealed = false;

  int captures = 0;
  int pdfFetches = 0;
  final List<Map<String, Object?>> signPosts = <Map<String, Object?>>[];
  final List<Map<String, Object?>> statusQueries = <Map<String, Object?>>[];

  @override
  void close({bool force = false}) {}

  Map<String, Object?> _enb() => <String, Object?>{
    'appointmentId': 'appt-1',
    'status': enbStatus,
    'totalRequests': 1,
    'signedCount': pending ? 0 : 1,
    'pendingCount': pending ? 1 : 0,
    'myPending': pending
        ? <Object?>[
            <String, Object?>{
              'id': 'req-1',
              'signerRole': 'principal',
              'signerName': 'Maria Santos',
              'entryNumber': '12',
              'documentTitle': 'Affidavit',
            },
          ]
        : <Object?>[],
    'ienLiveUsesDoconchainPrincipalSignature': live,
    'myPendingRequiresPresence': requiresPresence,
  };

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final String path = Uri.parse(options.path).path;
    Object? body = <String, Object?>{};
    int status = 200;

    if (path.endsWith('/enb-signing/sign')) {
      signPosts.add(Map<String, Object?>.from(options.data as Map));
      if (signFails) {
        status = 500;
      } else if (signLandsThenFails) {
        pending = false;
        status = 400;
        body = <String, Object?>{'message': 'Session is no longer active'};
      } else {
        pending = false;
        body = <String, Object?>{'ok': true, 'status': _enb()};
      }
    } else if (path.endsWith('/enb-signing')) {
      statusQueries.add(Map<String, Object?>.from(options.queryParameters));
      body = _enb();
    } else if (path.endsWith('/notarized-pdf')) {
      pdfFetches++;
      // `%PDF-` — five bytes, because the sealed-PDF fetch checks the magic *and* that
      // there is a document behind it: a body that is only the magic is the zero-byte
      // "notarized document" the check exists to refuse. This fixture had four.
      return ResponseBody.fromBytes(
        <int>[37, 80, 68, 70, 45],
        200,
        headers: <String, List<String>>{
          Headers.contentTypeHeader: <String>['application/pdf'],
        },
      );
    } else if (path.endsWith('/appointments/appt-1')) {
      body = <String, Object?>{
        'id': 'appt-1',
        'status': apptStatus,
        'sessionMode': 'in_person',
        'notarizationType': 'acknowledgment',
      };
    } else if (path.endsWith('/appointments/appt-1/attachments')) {
      body = <Object?>[
        <String, Object?>{
          'fileObjectId': 'file-1',
          'documentName': 'Affidavit',
        },
      ];
    } else if (path.endsWith('/documents/file-1/signers')) {
      body = <String, Object?>{
        'signers': <Object?>[],
        'signedCount': 2,
        'totalCount': 2,
        'completed': true,
        'notarizedPdfReady': sealed,
        'documentPassword': sealed ? 'Xk3p-91fa' : null,
      };
    } else if (path.endsWith('/sessions/liveness/daily/status')) {
      body = <String, Object?>{'isVerified': true};
    } else if (path.endsWith('/sessions/location/vpn-check')) {
      body = <String, Object?>{'checked': true, 'isVpn': false};
    } else if (path.endsWith('/sessions/location/verify')) {
      body = <String, Object?>{'allowed': true, 'reason': 'in_philippines'};
    } else if (path.endsWith('/sessions/presence/capture')) {
      captures++;
      body = _presence();
    } else if (path.endsWith('/sessions/presence/status')) {
      body = _presence();
    }

    return ResponseBody.fromString(
      jsonEncode(body),
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }

  Map<String, Object?> _presence() => <String, Object?>{
    'gateOpen': gateOpen,
    'blockedReason': gateOpen ? null : 'too_far',
    'distanceMeters': gateOpen ? 5 : 120,
    'radiusMeters': 250,
    'captured': true,
  };
}
