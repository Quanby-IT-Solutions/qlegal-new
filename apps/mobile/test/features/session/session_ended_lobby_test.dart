import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:path_provider_platform_interface/path_provider_platform_interface.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/data/delivery_seams.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// `session end` fix, part 2 — an ended appointment opened from the Documents/Appointments
/// list, traced live 2026-09-23 against appointment `f7bf1f3f`.
///
/// **What was wrong, verified against the code.** `sessions.service.ts`'s `lobbyCheck`
/// checks `apt.status !== "in_session"` *before* it ever reaches `sessionRoom.endedAt`
/// (`~:244-247`), so a session the notary already ended reaches the app as `wrong_status`
/// with `status: "ended"` — not as the dedicated `session_ended` gate. The mobile client
/// read `LobbyCheckResultSchema`'s `wrong_status` member (which the contract types as
/// `{kind, status}`) as `detail` only, which `wrong_status` never carries, so the status
/// was thrown away before `session_lobby_screen.dart`'s `_refusal()` ever saw it — every
/// closed gate collapsed onto `vidLobbyGateBlockedTitle`, "We can't let you into this
/// session", exactly as if the account or the equipment were at fault.
///
/// This file proves the fix at two levels: [SessionLobbyScreen] directly (fast, the props
/// this ticket adds), and [SessionLobbyRoute] end to end (a fake `lobby-check` answer,
/// through the real `LobbyDecision.isEnded` this fix added, to the screen the user sees —
/// with no Join tap required, which is the actual bug: opening the appointment was enough).
void main() {
  group('SessionLobbyScreen — the props this fix adds', () {
    Widget lobby({
      bool isEndedSession = false,
      Widget? completion,
      VoidCallback? onGoToDocuments,
      LobbyGate? gate,
    }) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: SessionLobbyScreen(
        readiness: const SessionReadiness(),
        scheduledAt: DateTime(2026, 1, 1),
        isAvailable: false,
        gate: gate,
        isEndedSession: isEndedSession,
        completion: completion,
        onGoToDocuments: onGoToDocuments,
        onJoin: () {},
        onReschedule: () {},
        onRecheck: () {},
        onConfirmSelfView: () {},
        onConfirmAudio: () {},
        onBack: () {},
        onGetHelp: () {},
      ),
    );

    testWidgets(
      'an ended, unsealed appointment shows the honest state, not the generic refusal',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        bool tapped = false;
        await tester.pumpWidget(
          lobby(isEndedSession: true, onGoToDocuments: () => tapped = true),
        );
        await tester.pump();

        expect(find.text(l10n.vidLobbyEndedTitle), findsOneWidget);
        expect(find.text(l10n.vidLobbyEndedBody), findsOneWidget);
        expect(
          find.text(l10n.vidLobbyGateBlockedTitle),
          findsNothing,
          reason:
              'a session that simply ended is not "we can\'t let you in" — that '
              'sentence is for a real refusal',
        );

        final Finder button = find.text(l10n.vidLobbyGoToDocuments);
        expect(button, findsOneWidget);
        await tester.tap(button);
        expect(tapped, isTrue);
      },
    );

    testWidgets(
      'sealed for this user: the completion widget replaces the ended copy',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        await tester.pumpWidget(
          lobby(
            isEndedSession: true,
            completion: const Text('COMPLETION SCREEN MARKER'),
          ),
        );
        await tester.pump();

        expect(find.text('COMPLETION SCREEN MARKER'), findsOneWidget);
        expect(
          find.text(l10n.vidLobbyEndedTitle),
          findsNothing,
          reason:
              'the sealed document is the way forward, not the plain ended copy',
        );
      },
    );

    testWidgets('a non-ended refusal keeps the unchanged generic copy', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      // `isEndedSession` false is what the route computes for every gate except the two
      // that mean "over" — this is `wrong_status` for a reason that is not `ended`
      // (`confirmed`, say), which the route never treats as ended in the first place.
      await tester.pumpWidget(lobby(gate: LobbyGate.wrongStatus));
      await tester.pump();

      expect(find.text(l10n.vidLobbyGateBlockedTitle), findsOneWidget);
      expect(find.text(l10n.vidLobbyEndedTitle), findsNothing);
      expect(find.text(l10n.vidLobbyGoToDocuments), findsNothing);
    });

    testWidgets('the ended state survives 100 / 150 / 200%', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'session-end/lobby-ended',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => SessionLobbyScreen(
          readiness: const SessionReadiness(),
          scheduledAt: DateTime(2026, 1, 1),
          isAvailable: false,
          isEndedSession: true,
          onGoToDocuments: () {},
          onJoin: () {},
          onReschedule: () {},
          onRecheck: () {},
          onConfirmSelfView: () {},
          onConfirmAudio: () {},
          onBack: () {},
          onGetHelp: () {},
        ),
      );
    });
  });

  group('SessionLobbyRoute — the actual wiring, no Join tap required', () {
    late SharedPreferences prefs;
    late Directory tempRoot;

    setUp(() async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      prefs = await SharedPreferences.getInstance();
      tempRoot = await Directory.systemTemp.createTemp('session-end-lobby');
      PathProviderPlatform.instance = _FakePathProvider(tempRoot);
    });

    tearDown(() async {
      if (tempRoot.existsSync()) await tempRoot.delete(recursive: true);
    });

    Widget harness({
      required _Routes routes,
      required IenSigningReader reader,
      IenSigningClient? signingClient,
    }) {
      final Dio dio = Dio()..httpClientAdapter = routes;
      final GoRouter router = GoRouter(
        initialLocation: '/lobby',
        routes: <RouteBase>[
          GoRoute(
            path: '/lobby',
            builder: (BuildContext context, GoRouterState state) =>
                const SessionLobbyRoute(appointmentId: 'appt-1'),
          ),
          GoRoute(
            path: AppRoutes.documents,
            builder: (BuildContext context, GoRouterState state) =>
                const Scaffold(body: Text('DOCUMENTS LIST')),
          ),
        ],
      );
      return ProviderScope(
        overrides: [
          dioProvider.overrideWithValue(dio),
          mediaDeviceProbeProvider.overrideWithValue(const _ProbesPass()),
          batteryProbeProvider.overrideWithValue(const _BatteryOk()),
          sharedPreferencesProvider.overrideWithValue(prefs),
          ienSigningReaderProvider.overrideWithValue(reader),
          if (signingClient != null)
            ienSigningClientProvider.overrideWithValue(signingClient),
          shareSheetProvider.overrideWithValue(_FakeShareSheet()),
        ],
        child: MaterialApp.router(
          routerConfig: router,
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
        ),
      );
    }

    testWidgets(
      'opening an appointment the notary already ended shows the honest state '
      'immediately',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        await tester.pumpWidget(
          harness(
            routes: _Routes(lobbyKind: 'wrong_status', lobbyStatus: 'ended'),
            // No document on file for this appointment — the "still being prepared"
            // half of the fix.
            reader: const _FakeReader(null),
          ),
        );
        await tester.pumpAndSettle();

        expect(
          find.text(l10n.vidLobbyEndedTitle),
          findsOneWidget,
          reason:
              'reached on load — the bug never required a Join tap to observe',
        );
        expect(find.text(l10n.vidLobbyGateBlockedTitle), findsNothing);
        expect(
          find.text(l10n.vidLobbyJoin),
          findsNothing,
          reason: 'no readiness lobby',
        );

        await tester.tap(find.text(l10n.vidLobbyGoToDocuments));
        await tester.pumpAndSettle();
        expect(find.text('DOCUMENTS LIST'), findsOneWidget);
      },
    );

    testWidgets('sealed for this user opens the completion screen, fetched once', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final _FakeSigningClient signingClient = _FakeSigningClient(
        roster: _sealedRoster,
      );
      // `runAsync`, then real wall-clock time: the prefetch this triggers writes the
      // PDF through the real `dart:io` file APIs (against the faked
      // `PathProviderPlatform`), and that needs genuine OS scheduling the fake test
      // zone cannot provide — the same gotcha `pal20_completion_route_test.dart`
      // documents at length for the live session route's identical fetch-once logic.
      await tester.runAsync(() async {
        await tester.pumpWidget(
          harness(
            routes: _Routes(lobbyKind: 'wrong_status', lobbyStatus: 'ended'),
            reader: const _FakeReader('doc-1'),
            signingClient: signingClient,
          ),
        );
      });
      await tester.pumpAndSettle();
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 100)),
      );
      await tester.pump();
      await tester.pumpAndSettle();

      expect(find.text(l10n.delCompletedTitle), findsOneWidget);
      expect(
        signingClient.pdfCalls,
        1,
        reason:
            'the sealed document is prefetched once the moment the gate is known',
      );

      final QButton download = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.delDownload),
      );
      expect(download.onPressed, isNotNull);
    });

    testWidgets(
      'a wrong_status refusal for a reason other than "ended" is unchanged',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        await tester.pumpWidget(
          harness(
            routes: _Routes(
              lobbyKind: 'wrong_status',
              lobbyStatus: 'confirmed',
            ),
            reader: const _FakeReader(null),
          ),
        );
        await tester.pumpAndSettle();

        // Still the ordinary lobby — the appointment has not started, which is not the
        // same fact as it having ended, and the readiness checks are still meaningful.
        expect(find.text(l10n.vidLobbyJoin), findsOneWidget);
        expect(find.text(l10n.vidLobbyEndedTitle), findsNothing);

        for (final String label in <String>[
          'Yes, I can see myself',
          'Yes, I could hear it',
        ]) {
          final Finder button = find.text(label);
          await tester.ensureVisible(button);
          await tester.pumpAndSettle();
          await tester.tap(button);
          await tester.pumpAndSettle();
        }
        final Finder join = find.text(l10n.vidLobbyJoin);
        await tester.ensureVisible(join);
        await tester.pumpAndSettle();
        await tester.tap(join);
        await tester.pumpAndSettle();

        expect(
          find.text(l10n.vidLobbyGateBlockedTitle),
          findsOneWidget,
          reason:
              'the pre-existing, unrelated-to-this-fix refusal path, untouched',
        );
      },
    );
  });
}

class _FakePathProvider extends PathProviderPlatform {
  _FakePathProvider(this.root);
  final Directory root;

  @override
  Future<String?> getApplicationDocumentsPath() async => root.path;
}

class _FakeShareSheet implements ShareSheet {
  @override
  Future<bool> shareFile(String path, {required String title}) async => true;

  @override
  Future<bool> shareText(String text) async => true;
}

class _ProbesPass implements MediaDeviceProbe {
  const _ProbesPass();
  @override
  Future<CheckResult> camera() async =>
      const CheckResult.passed(ReadinessCheck.camera);
  @override
  Future<CheckResult> microphone() async =>
      const CheckResult.passed(ReadinessCheck.microphone);
  @override
  Future<bool> openSettings() async => true;
}

class _BatteryOk implements BatteryProbe {
  const _BatteryOk();
  @override
  Future<CheckResult> level() async =>
      const CheckResult.passed(ReadinessCheck.battery);
}

/// The lobby-check answer this test drives, plus the liveness/location endpoints the
/// lobby's own readiness checks call regardless (same shape as `wn191_lobby_route_test.dart`).
class _Routes implements HttpClientAdapter {
  _Routes({required this.lobbyKind, this.lobbyStatus});

  final String lobbyKind;
  final String? lobbyStatus;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final String body = switch (options.path) {
      final String p when p.endsWith('/sessions/liveness/status') =>
        '{"isVerified":true,"verifiedAt":"2026-09-02T00:00:00Z","transactionId":"t"}',
      final String p when p.endsWith('/sessions/lobby-check') =>
        lobbyStatus == null
            ? '{"kind":"$lobbyKind"}'
            : '{"kind":"$lobbyKind","status":"$lobbyStatus"}',
      _ => '{}',
    };
    return ResponseBody.fromString(
      body,
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _FakeReader implements IenSigningReader {
  const _FakeReader(this.documentFileId);
  final String? documentFileId;

  @override
  Future<AppointmentSigning> read(String appointmentId) async =>
      AppointmentSigning(
        isActive: true,
        notarisationType: 'acknowledgment',
        sessionMode: 'remote',
        documentFileId: documentFileId,
      );
}

final MeetingDocumentSigners _sealedRoster = MeetingDocumentSigners(
  signers: const <DocumentSigner>[
    DocumentSigner(
      userId: 'u-notary',
      email: 'notary@example.com',
      displayName: 'Atty. Reyes',
      role: 'notary',
      sequence: 1,
      turn: SignerTurn.signed,
    ),
    DocumentSigner(
      userId: 'u-me',
      email: 'me@example.com',
      displayName: 'Ana Cruz',
      role: 'principal',
      sequence: 2,
      turn: SignerTurn.signed,
    ),
  ],
  signedCount: 2,
  totalCount: 2,
  completed: true,
  declined: false,
  notarizedPdfReady: true,
);

class _FakeSigningClient implements IenSigningClient {
  _FakeSigningClient({required this.roster});
  MeetingDocumentSigners roster;
  int pdfCalls = 0;

  @override
  Future<MeetingDocumentSigners> signers({
    required String meetingId,
    required String documentId,
    bool awaitProviderSync = false,
  }) async => roster;

  @override
  Future<List<int>> notarizedPdf({
    required String meetingId,
    required String documentId,
  }) async {
    pdfCalls++;
    return const <int>[1, 2, 3];
  }

  @override
  Future<String> openSigningLink({
    required String meetingId,
    required String documentId,
    required String email,
  }) async => throw UnsupportedError('not part of this fix');

  @override
  Future<void> markSigned({
    required String meetingId,
    required String documentId,
  }) async {}

  @override
  Future<SigningStep> appointmentSignUrl({
    required String appointmentId,
    required String documentFileId,
    String role = 'principal',
  }) async => throw UnsupportedError('not part of this fix');
}
