import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/presentation/screens/scan_document_code_screen.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/session/data/pending_ien_signing_client.dart';
import 'package:mobile/features/session/domain/pending_ien_signing.dart';
import 'package:mobile/features/session/domain/signing_scan.dart';
import 'package:mobile/features/session/presentation/widgets/ready_to_sign_section.dart';
import 'package:mobile/services/api/api_client.dart';

/// IEN-5 (PAL-137) — a client finds a waiting in-person signing.
///
/// Fields are those of `PendingPrincipalIenQuicksignSchema`
/// (`appointments.schema.ts:978-996`); the endpoint is
/// `GET /appointments/pending-ien-quicksign` (`appointments.contract.ts:148-156`).

final DateTime _now = DateTime.utc(2026, 10, 14, 1); // 9:00 AM in Manila.

Map<String, Object?> _item({
  String appointmentId = 'appt-1',
  String documentFileId = 'file-1',
  String signerRole = 'principal',
  bool signingLinksSent = true,
  bool canSignNow = true,
  String? availableAt,
}) => <String, Object?>{
  'appointmentId': appointmentId,
  'documentFileId': documentFileId,
  'documentTitle': 'Deed of Sale',
  'enpName': 'Atty. Cruz',
  'scheduledAt': '2026-10-14T06:00:00.000Z',
  'signerRole': signerRole,
  'signingLinksSent': signingLinksSent,
  'canSignNow': canSignNow,
  'availableAt': ?availableAt,
  'appointmentStatus': 'confirmed',
};

class _Server implements HttpClientAdapter {
  _Server(this.items);

  final List<Map<String, Object?>> items;
  final List<RequestOptions> seen = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    seen.add(options);
    return ResponseBody.fromString(
      jsonEncode(<String, Object?>{'items': items}),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

Widget _app(Widget home) => MaterialApp(
  theme: AppTheme.light(),
  locale: AppLocale.english,
  localizationsDelegates: AppL10n.localizationsDelegates,
  supportedLocales: AppL10n.supportedLocales,
  home: Scaffold(body: home),
);

void _phone(WidgetTester tester) {
  tester.view.physicalSize = const Size(402, 874);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
}

void main() {
  group('IEN5-T01 — the pending list', () {
    test('the request is a GET on the contract path, no body', () async {
      final _Server server = _Server(<Map<String, Object?>>[_item()]);
      final ProviderContainer c = ProviderContainer(
        retry: (int _, Object _) => null,
        overrides: [
          dioProvider.overrideWithValue(Dio()..httpClientAdapter = server),
        ],
      );
      addTearDown(c.dispose);

      final List<PendingIenSigning> items = await c.read(
        pendingIenSigningsProvider.future,
      );

      expect(server.seen, hasLength(1));
      expect(server.seen.single.method, 'GET');
      expect(
        server.seen.single.path,
        endsWith('/appointments/pending-ien-quicksign'),
      );
      expect(server.seen.single.data, isNull);
      expect(items.single.appointmentId, 'appt-1');
      expect(items.single.documentFileId, 'file-1');
      expect(items.single.role, PendingSignerRole.principal);
    });

    test('a row without a document or a known role is dropped', () {
      expect(PendingIenSigning.fromJson(_item(documentFileId: '')), isNull);
      expect(PendingIenSigning.fromJson(_item(signerRole: 'notary')), isNull);
      expect(
        PendingIenSigning.fromJson(_item(signerRole: 'witness')),
        isNotNull,
      );
    });

    test('the state follows the server, in the order web decides it', () {
      PendingSigningState of(Map<String, Object?> json) =>
          PendingIenSigning.fromJson(json)!.stateAt(_now);

      expect(of(_item()), PendingSigningState.signNow);
      expect(
        of(_item(signingLinksSent: false, canSignNow: true)),
        PendingSigningState.waitingForNotary,
      );
      expect(
        of(_item(canSignNow: false, availableAt: '2026-10-14T05:00:00.000Z')),
        PendingSigningState.opensAt,
      );
      expect(
        of(_item(canSignNow: false)),
        PendingSigningState.waitingForTurn,
        reason: 'no start time pending: another signer goes first',
      );
      expect(
        of(_item(canSignNow: false, availableAt: '2026-10-13T05:00:00.000Z')),
        PendingSigningState.waitingForTurn,
        reason: 'a start time already past is not "opens at"',
      );
    });

    testWidgets('none draws nothing', (WidgetTester tester) async {
      _phone(tester);
      await tester.pumpWidget(
        _app(
          ReadyToSignSection(
            items: const <PendingIenSigning>[],
            onSign: (_) {},
            now: _now,
          ),
        ),
      );
      expect(find.text('Ready to sign'), findsNothing);
    });

    testWidgets('sign now opens the sign page for that document and role', (
      WidgetTester tester,
    ) async {
      _phone(tester);
      PendingIenSigning? opened;
      await tester.pumpWidget(
        _app(
          ReadyToSignSection(
            items: <PendingIenSigning>[
              PendingIenSigning.fromJson(_item(signerRole: 'witness'))!,
            ],
            onSign: (PendingIenSigning i) => opened = i,
            now: _now,
          ),
        ),
      );

      expect(find.text('Ready to sign'), findsOneWidget);
      expect(find.text('Deed of Sale'), findsOneWidget);
      expect(find.textContaining('Atty. Cruz'), findsOneWidget);
      await tester.tap(find.text('Sign now'));
      expect(opened?.documentFileId, 'file-1');
      expect(opened?.role, PendingSignerRole.witness);
      expect(
        AppRoutes.ienSignFor(
          opened!.appointmentId,
          documentFileId: opened!.documentFileId,
          role: opened!.role.wireName,
        ),
        '/appointments/appt-1/ien-sign?documentFileId=file-1&role=witness',
      );
    });

    testWidgets('opens at shows the time and no button', (
      WidgetTester tester,
    ) async {
      _phone(tester);
      await tester.pumpWidget(
        _app(
          ReadyToSignSection(
            items: <PendingIenSigning>[
              PendingIenSigning.fromJson(
                _item(
                  canSignNow: false,
                  availableAt: '2026-10-14T05:00:00.000Z',
                ),
              )!,
            ],
            onSign: (_) {},
            now: _now,
          ),
        ),
      );
      // 05:00Z is 1:00 PM in Manila.
      expect(find.textContaining('Opens at'), findsOneWidget);
      expect(find.textContaining('1:00'), findsOneWidget);
      expect(find.text('Sign now'), findsNothing);
    });

    testWidgets('a link not sent yet says so', (WidgetTester tester) async {
      _phone(tester);
      await tester.pumpWidget(
        _app(
          ReadyToSignSection(
            items: <PendingIenSigning>[
              PendingIenSigning.fromJson(
                _item(signingLinksSent: false, canSignNow: false),
              )!,
            ],
            onSign: (_) {},
            now: _now,
          ),
        ),
      );
      expect(
        find.text('Your notary has not sent the signing link yet.'),
        findsOneWidget,
      );
      expect(find.text('Sign now'), findsNothing);
    });
  });

  group('IEN5-T02 — row wording', () {
    DocumentSummary row(SessionMode mode, PlainStatus status) =>
        DocumentSummary(
          id: 'appt-1',
          title: 'Deed of Sale',
          status: status,
          sessionMode: mode,
          enpName: 'Atty. Cruz',
          scheduledAt: DateTime.utc(2026, 10, 14, 6),
        );

    Future<void> pump(
      WidgetTester tester,
      DocumentSummary doc, {
      List<PendingIenSigning> pending = const <PendingIenSigning>[],
      VoidCallback? onScan,
      void Function(PendingIenSigning)? onSign,
    }) async {
      _phone(tester);
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          home: AnalyticsScope(
            service: AnalyticsService(
              sink: RecordingAnalyticsSink(),
              consent: AnalyticsConsent.unknown,
              releaseTag: const ReleaseTag(
                version: '1.0.0',
                build: '1',
                environment: 'test',
              ),
            ),
            child: Scaffold(
              body: DocumentListScreen(
                list: DocumentList(documents: <DocumentSummary>[doc]),
                now: _now,
                onOpen: (_) {},
                onGetHelp: (_) {},
                pendingSignings: pending,
                onScanNotaryCode: onScan,
                onSignPending: onSign,
              ),
            ),
          ),
        ),
      );
      await tester.pump();
    }

    testWidgets('live in person: In person, no Join now, no video wording', (
      WidgetTester tester,
    ) async {
      await pump(tester, row(SessionMode.inPerson, PlainStatus.sessionLive));
      expect(find.text('In person'), findsOneWidget);
      expect(find.text('Join now'), findsNothing);
      expect(find.textContaining('Tap to join'), findsNothing);
      expect(
        find.text('Your notary is ready for you. Tap to sign.'),
        findsOneWidget,
      );
      expect(
        find.textContaining('Atty. Cruz · '),
        findsOneWidget,
        reason: 'the time stays on the row',
      );
    });

    testWidgets('booked in person: In person with the notary and time', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        row(SessionMode.inPerson, PlainStatus.waitingForNotary),
      );
      expect(find.text('In person'), findsOneWidget);
      expect(find.text('Waiting for notary'), findsNothing);
      expect(find.text('Meet your notary in person.'), findsOneWidget);
      expect(find.textContaining('Atty. Cruz · '), findsOneWidget);
    });

    testWidgets('a remote row keeps Join now', (WidgetTester tester) async {
      await pump(tester, row(SessionMode.remote, PlainStatus.sessionLive));
      expect(find.text('Join now'), findsOneWidget);
      expect(find.text('In person'), findsNothing);
      expect(find.text('Scan your notary\'s code'), findsNothing);
    });

    testWidgets('a hybrid row is in person only for a viewer who chose it', (
      WidgetTester tester,
    ) async {
      const DocumentSummary hybrid = DocumentSummary(
        id: 'appt-1',
        title: 'Deed of Sale',
        status: PlainStatus.sessionLive,
        sessionMode: SessionMode.hybrid,
      );
      await pump(tester, hybrid);
      expect(
        find.text('In person'),
        findsNothing,
        reason: 'viewer unknown: video',
      );
    });

    testWidgets('the in-person row has the scan control, one tap', (
      WidgetTester tester,
    ) async {
      int scans = 0;
      await pump(
        tester,
        row(SessionMode.inPerson, PlainStatus.sessionLive),
        onScan: () => scans++,
      );
      await tester.tap(find.text('Scan your notary\'s code'));
      expect(scans, 1);
    });

    testWidgets('a pending signing on the row: Sign now opens it', (
      WidgetTester tester,
    ) async {
      PendingIenSigning? opened;
      await pump(
        tester,
        row(SessionMode.inPerson, PlainStatus.sessionLive),
        pending: <PendingIenSigning>[PendingIenSigning.fromJson(_item())!],
        onSign: (PendingIenSigning i) => opened = i,
      );
      await tester.tap(find.text('Sign now'));
      expect(opened?.documentFileId, 'file-1');
    });

    testWidgets('a pending signing that opens later says when', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        row(SessionMode.inPerson, PlainStatus.waitingForNotary),
        pending: <PendingIenSigning>[
          PendingIenSigning.fromJson(
            _item(canSignNow: false, availableAt: '2026-10-14T05:00:00.000Z'),
          )!,
        ],
      );
      expect(find.textContaining('Opens at'), findsOneWidget);
      expect(find.text('Sign now'), findsNothing);
    });
  });

  group('IEN5-T03 — the scan table', () {
    final Uri api = Uri.parse('https://merged-notarioph.quanbyit.com/api');

    SigningScanResult read(String? payload) =>
        signingScanFrom(payload, apiBase: api);

    test('accepts an in-person link with its document and role', () {
      final SigningScanResult r = read(
        'https://merged-notarioph.quanbyit.com/appointments/appt-1/ien-sign?documentFileId=file-1&role=principal',
      );
      expect(r, isA<SigningScanAccepted>());
      final SigningScan scan = (r as SigningScanAccepted).scan;
      expect(scan.kind, SigningScanKind.inPerson);
      expect(scan.appointmentId, 'appt-1');
      expect(scan.documentFileId, 'file-1');
      expect(scan.role, 'principal');
    });

    test(
      'accepts a link with no query, a book-signing link, a sibling host',
      () {
        expect(
          read(
            'https://merged-notarioph.quanbyit.com/appointments/a1/ien-sign',
          ),
          isA<SigningScanAccepted>(),
        );
        final SigningScanResult book = read(
          'https://merged-notarioph.quanbyit.com/appointments/a1/enb-sign',
        );
        expect((book as SigningScanAccepted).scan.kind, SigningScanKind.book);
        expect(
          read('https://quanbyit.com/appointments/a1/ien-sign'),
          isA<SigningScanAccepted>(),
        );
      },
    );

    test('refuses a signing-shaped link from another host', () {
      expect(
        read('https://evil.example.com/appointments/a1/ien-sign'),
        isA<SigningScanRefused>(),
      );
      expect(
        read('https://quanbyit.com.evil.io/appointments/a1/ien-sign'),
        isA<SigningScanRefused>(),
      );
      expect(
        read('https://merged-notarioph.quanbyit.com/appointments//ien-sign'),
        isNot(isA<SigningScanAccepted>()),
      );
    });

    test('reads anything else as not a signing code', () {
      for (final String? p in <String?>[
        null,
        '',
        'ABC123',
        'https://merged-notarioph.quanbyit.com/verify/document/ABC123',
        'https://merged-notarioph.quanbyit.com/appointments/a1/lobby',
        'https://merged-notarioph.quanbyit.com/join/enp/abcdefgh1234',
        'ftp://merged-notarioph.quanbyit.com/appointments/a1/ien-sign',
        'x' * 500,
      ]) {
        expect(read(p), isA<SigningScanNone>(), reason: '$p');
      }
    });

    test('a local dev host must match exactly', () {
      final Uri dev = Uri.parse('http://10.0.2.2:3200/api');
      expect(
        signingScanFrom(
          'http://10.0.2.2:3001/appointments/a1/ien-sign',
          apiBase: dev,
        ),
        isA<SigningScanAccepted>(),
      );
      expect(
        signingScanFrom(
          'http://10.9.9.9/appointments/a1/ien-sign',
          apiBase: dev,
        ),
        isA<SigningScanRefused>(),
      );
    });

    test('a two-level registry domain does not open the whole registry', () {
      expect(ownsHost('evil.com.ph', 'api.qlegal.com.ph'), isFalse);
      expect(ownsHost('app.qlegal.com.ph', 'api.qlegal.com.ph'), isTrue);
    });
  });

  group('IEN5-T04 — the scanner routes it', () {
    Future<void> pumpScanner(
      WidgetTester tester,
      StreamController<BarcodeCapture> feed,
      List<SigningScan> got,
    ) async {
      _phone(tester);
      await tester.pumpWidget(
        _app(
          ScanDocumentCodeScreen(
            onCode: (_) {},
            onTypeInstead: () {},
            onBack: () {},
            onEnpClientInvite: (_) {},
            onSigningScan: got.add,
            signingApiBase: Uri.parse(
              'https://merged-notarioph.quanbyit.com/api',
            ),
            previewBuilder: (_) => const SizedBox.expand(),
            captures: feed.stream,
          ),
        ),
      );
    }

    BarcodeCapture code(String raw) =>
        BarcodeCapture(barcodes: <Barcode>[Barcode(rawValue: raw)]);

    testWidgets('a notary code reaches the handler once, with its fields', (
      WidgetTester tester,
    ) async {
      final StreamController<BarcodeCapture> feed =
          StreamController<BarcodeCapture>();
      addTearDown(feed.close);
      final List<SigningScan> got = <SigningScan>[];
      await pumpScanner(tester, feed, got);

      const String link =
          'https://merged-notarioph.quanbyit.com/appointments/appt-1/ien-sign?documentFileId=file-1&role=witness';
      feed.add(code(link));
      feed.add(code(link));
      await tester.pump();

      expect(got, hasLength(1));
      expect(got.single.appointmentId, 'appt-1');
      expect(
        AppRoutes.signingScanLocation(got.single),
        '/appointments/appt-1/ien-sign?documentFileId=file-1&role=witness',
      );
    });

    testWidgets(
      'a foreign signing link is refused with a message, not read as a document',
      (WidgetTester tester) async {
        final StreamController<BarcodeCapture> feed =
            StreamController<BarcodeCapture>();
        addTearDown(feed.close);
        final List<SigningScan> got = <SigningScan>[];
        await pumpScanner(tester, feed, got);

        feed.add(code('https://evil.example.com/appointments/a1/ien-sign'));
        await tester.pump();

        expect(got, isEmpty);
        expect(
          find.text(
            'That is not a signing code from your notary. Ask them to show it again.',
          ),
          findsOneWidget,
        );
      },
    );

    testWidgets('a scanned book code lands on the in-app notarial book route', (
      WidgetTester tester,
    ) async {
      String? id;
      final GoRouter router = GoRouter(
        initialLocation: '/start',
        routes: <RouteBase>[
          GoRoute(path: '/start', builder: (_, _) => const Text('start')),
          GoRoute(
            path: AppRoutes.ienSign,
            builder: (BuildContext _, GoRouterState s) {
              return const Text('sign page');
            },
          ),
          GoRoute(
            path: AppRoutes.ienEnbSign,
            builder: (BuildContext _, GoRouterState s) {
              id = s.pathParameters['id'];
              return const Text('book page');
            },
          ),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(MaterialApp.router(routerConfig: router));

      final SigningScanResult r = signingScanFrom(
        'https://merged-notarioph.quanbyit.com/appointments/appt-9/enb-sign?documentFileId=f9&role=principal',
        apiBase: Uri.parse('https://merged-notarioph.quanbyit.com/api'),
      );
      unawaited(
        router.pushReplacement(
          AppRoutes.signingScanLocation((r as SigningScanAccepted).scan),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('book page'), findsOneWidget);
      expect(id, 'appt-9');
    });
  });
}
