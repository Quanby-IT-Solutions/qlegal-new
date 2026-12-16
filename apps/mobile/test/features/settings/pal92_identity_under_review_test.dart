import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/screens/home_route.dart';
import 'package:mobile/features/notifications/domain/record_alerts.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/onboarding/data/id_capture_sdk.dart';
import 'package:mobile/features/onboarding/domain/camera_permission.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/identity_route.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/identity_review.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_profile_summary.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../core/shell/in_memory_secure_store.dart';

UserProfile _profile(IdentityStatus status) => UserProfile(
  id: 'u1',
  name: 'Maria Santos',
  email: 'maria@example.ph',
  identityStatus: status,
);

/// PAL-92 — an identity check a person is reviewing (`identityStatus: pending`).
///
/// HyperVerge sends a check it cannot decide to a reviewer, and until they decide the
/// server refuses a new attempt with a `409`. The app read `pending` as "not verified" and
/// offered the one action the server refuses, in three places; and the alert that the
/// decision had landed changed nothing on screen until a pull to refresh.
void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  /// What `/profile/me` answers, one per read, the last repeating; and how often it was
  /// asked. An invalidation that does not reach the server leaves [reads] unchanged.
  late List<UserProfile> answers;
  late int reads;

  /// When set, a read waits for it, so the in-flight state can be seen.
  Completer<void>? hold;

  /// The server's "check HyperVerge now" route, faked: counts asks.
  late _Client client;
  Override profileOverride() =>
      currentProfileProvider.overrideWith((Ref ref) async {
        reads++;
        if (hold != null) await hold!.future;
        return answers.length == 1 ? answers.first : answers.removeAt(0);
      });

  setUp(() {
    answers = <UserProfile>[_profile(IdentityStatus.pending)];
    reads = 0;
    hold = null;
    client = _Client();
  });

  Widget app(Widget home) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: home,
  );

  group('PAL92-T01 — the Settings card (AC1, AC5)', () {
    Future<List<String>> pumpCard(
      WidgetTester tester, {
      required bool isVerified,
      bool isUnderReview = false,
    }) async {
      final List<String> taps = <String>[];
      await tester.pumpWidget(
        app(
          Scaffold(
            body: SettingsProfileSummary(
              name: 'Maria Santos',
              email: 'maria@example.ph',
              isVerified: isVerified,
              isUnderReview: isUnderReview,
              onVerify: () => taps.add('verify'),
              onCheckAgain: () => taps.add('check'),
            ),
          ),
        ),
      );
      return taps;
    }

    testWidgets('under review: says so and offers Check again, never Verify', (
      WidgetTester tester,
    ) async {
      final List<String> taps = await pumpCard(
        tester,
        isVerified: false,
        isUnderReview: true,
      );
      expect(find.text(l10n.setProfileUnderReview), findsOneWidget);
      expect(find.text(l10n.setProfileVerify), findsNothing);
      expect(find.byTooltip(l10n.identityReviewCheckAgain), findsOneWidget);
      await tester.tap(find.byKey(const Key('settings-identity-check-again')));
      expect(taps, <String>['check']);
    });

    testWidgets('never verified: unchanged, Verify my identity', (
      WidgetTester tester,
    ) async {
      final List<String> taps = await pumpCard(tester, isVerified: false);
      expect(find.text(l10n.setProfileUnverified), findsOneWidget);
      expect(
        find.byKey(const Key('settings-identity-check-again')),
        findsNothing,
      );
      await tester.tap(find.text(l10n.setProfileVerify));
      expect(taps, <String>['verify']);
    });

    testWidgets('verified: unchanged, no action', (WidgetTester tester) async {
      await pumpCard(tester, isVerified: true);
      expect(find.text(l10n.setProfileVerified), findsOneWidget);
      expect(find.byType(TextButton), findsNothing);
    });
  });

  group('PAL92-T02 — Settings re-reads while under review (AC2)', () {
    Future<void> pumpSettings(WidgetTester tester) async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      // Opened from Home, which has already read the profile: it is `keepAlive`.
      final ProviderContainer container = ProviderContainer(
        // The MFA tile's read fails here, and Riverpod would retry it on a timer.
        retry: (int _, Object _) => null,
        overrides: [
          profileOverride(),
          profileClientProvider.overrideWithValue(client),
          sharedPreferencesProvider.overrideWithValue(prefs),
          dioProvider.overrideWithValue(Dio()..httpClientAdapter = _NoServer()),
        ],
      );
      addTearDown(container.dispose);
      final ProviderSubscription<AsyncValue<UserProfile?>> keep = container
          .listen(currentProfileProvider, (_, _) {});
      addTearDown(keep.close);
      await container.read(currentProfileProvider.future);
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: app(
            SettingsRoute(
              onOpenProfile: () {},
              onAppearance: () {},
              onLanguage: () {},
              onNotifications: () {},
              onLegal: () {},
              onContact: () {},
              onVerifyIdentity: () {},
              onBack: () {},
            ),
          ),
        ),
      );
      await tester.pump();
      await tester.pump();
      // Lets the MFA tile's request (answered at once by `_NoServer`) finish.
      await tester.pump(const Duration(milliseconds: 50));
    }

    testWidgets('on open, and the card says so', (WidgetTester tester) async {
      await pumpSettings(tester);
      expect(reads, 2, reason: 'the cached read, then one more on open');
      expect(find.text(l10n.setProfileUnderReview), findsOneWidget);
      expect(find.text(l10n.setProfileVerify), findsNothing);
    });

    testWidgets('not for a status that is not expected to change', (
      WidgetTester tester,
    ) async {
      answers = <UserProfile>[_profile(IdentityStatus.unverified)];
      await pumpSettings(tester);
      expect(reads, 1);
    });

    testWidgets('on returning to the foreground, and an approval shows', (
      WidgetTester tester,
    ) async {
      answers = <UserProfile>[
        _profile(IdentityStatus.pending),
        _profile(IdentityStatus.pending),
        _profile(IdentityStatus.verified),
      ];
      await pumpSettings(tester);
      expect(reads, 2);

      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pump();
      await tester.pump();

      expect(reads, 3);
      expect(find.text(l10n.setProfileVerified), findsOneWidget);
    });

    testWidgets('the reload control re-reads, spinning while it does', (
      WidgetTester tester,
    ) async {
      await pumpSettings(tester);
      final int before = reads;
      hold = Completer<void>();
      await tester.tap(find.byKey(const Key('settings-identity-check-again')));
      await tester.pump();
      expect(find.byTooltip(l10n.identityReviewChecking), findsOneWidget);
      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      hold!.complete();
      await tester.pump();
      await tester.pump();
      expect(reads, before + 1);
      expect(find.byTooltip(l10n.identityReviewCheckAgain), findsOneWidget);
      expect(find.text(l10n.setProfileUnderReview), findsOneWidget);
    });
  });

  group('PAL92-T03 — the request gate (AC1, AC2)', () {
    Future<void> pumpGate(WidgetTester tester) async {
      final InMemorySecureStore vault = InMemorySecureStore();
      vault.values[DraftStore.keyFor(
        RequestDraftController.draftId,
      )] = jsonEncode(
        const RequestDraft(
          purpose: AppointmentPurpose.notarization,
        ).toDraftValues(),
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            profileOverride(),
            profileClientProvider.overrideWithValue(client),
            draftSecureStorageProvider.overrideWithValue(vault),
          ],
          child: app(const RequestWizardRoute()),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('says the ID is being checked, with Check again only', (
      WidgetTester tester,
    ) async {
      await pumpGate(tester);
      expect(find.text(l10n.identityReviewTitle), findsOneWidget);
      expect(find.text(l10n.identityReviewBody), findsOneWidget);
      expect(find.text(l10n.verifyNeededAction), findsNothing);
      expect(find.text(l10n.verifyNeededTitle), findsNothing);
    });

    testWidgets('Check again: still pending is said, an approval opens the '
        'wizard', (WidgetTester tester) async {
      answers = <UserProfile>[
        _profile(IdentityStatus.pending),
        _profile(IdentityStatus.pending),
        _profile(IdentityStatus.verified),
      ];
      await pumpGate(tester);
      final Finder check = find.byKey(
        const Key('request-identity-check-again'),
      );

      await tester.tap(check);
      await tester.pumpAndSettle();
      expect(find.text(l10n.identityReviewStill), findsOneWidget);
      // The snackbar sits over the pinned action until it times out.
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();

      await tester.tap(check);
      await tester.pumpAndSettle();
      expect(find.text(l10n.identityReviewTitle), findsNothing);
      expect(reads, 3);
    });

    testWidgets('never verified: unchanged', (WidgetTester tester) async {
      answers = <UserProfile>[_profile(IdentityStatus.unverified)];
      await pumpGate(tester);
      expect(find.text(l10n.verifyNeededTitle), findsOneWidget);
      expect(find.text(l10n.verifyNeededAction), findsOneWidget);
      expect(find.text(l10n.identityReviewCheckAgain), findsNothing);
    });
  });

  group('PAL92-T04 — Home\'s verification sheet (AC1)', () {
    Future<void> pumpHome(WidgetTester tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            profileOverride(),
            profileClientProvider.overrideWithValue(client),
            dioProvider.overrideWithValue(
              Dio()..httpClientAdapter = _NoServer(),
            ),
            draftSecureStorageProvider.overrideWithValue(InMemorySecureStore()),
          ],
          // The shell's Scaffold, which the app always puts around Home.
          child: app(
            const Scaffold(
              body: HomeRoute(summary: HomeSummary(firstName: 'Maria')),
              floatingActionButton: _PlusButton(),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('under review: the sheet says so and offers Check again', (
      WidgetTester tester,
    ) async {
      await pumpHome(tester);
      await tester.tap(find.byKey(const Key('test-plus')));
      await tester.pumpAndSettle();

      expect(find.text(l10n.identityReviewTitle), findsOneWidget);
      expect(find.text(l10n.verifyNeededAction), findsNothing);

      await tester.tap(find.text(l10n.identityReviewCheckAgain));
      await tester.pumpAndSettle();
      expect(reads, 2);
      expect(find.text(l10n.identityReviewStill), findsOneWidget);
    });

    testWidgets('never verified: unchanged', (WidgetTester tester) async {
      answers = <UserProfile>[_profile(IdentityStatus.unverified)];
      await pumpHome(tester);
      await tester.tap(find.byKey(const Key('test-plus')));
      await tester.pumpAndSettle();
      expect(find.text(l10n.verifyNeededTitle), findsOneWidget);
      expect(find.text(l10n.verifyNeededAction), findsOneWidget);
    });
  });

  group('PAL92-T05 — the identity alert refreshes the profile (AC3)', () {
    test('identity:updated re-reads the profile', () async {
      final Provider<void Function(String)> probe =
          Provider<void Function(String)>(
            (Ref ref) =>
                (String event) => refreshAfterRecordEvent(ref, event),
          );
      final ProviderContainer container = ProviderContainer(
        overrides: [profileOverride()],
      );
      addTearDown(container.dispose);
      final ProviderSubscription<AsyncValue<UserProfile?>> sub = container
          .listen(currentProfileProvider, (_, _) {});
      addTearDown(sub.close);
      await container.read(currentProfileProvider.future);
      expect(reads, 1);

      container.read(probe)(RecordAlertEvents.identityUpdated);
      await container.read(currentProfileProvider.future);
      expect(reads, 2);
    });
  });

  group('PAL92-T07 — Check again asks the server to check HyperVerge (AC2)', () {
    // Found on the merged backend, 2026-10-07: the reviewer approved migs24x and the app
    // kept saying "being checked", because re-reading the profile only shows what the
    // server knows, and the server learns of a manual decision by a webhook that was not
    // arriving. The web asks `refresh-status` every 15 s while pending; after this change
    // the same tap turned the device to "Identity verified" within seconds.
    Future<void> pumpSettings(WidgetTester tester) async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      final ProviderContainer container = ProviderContainer(
        retry: (int _, Object _) => null,
        overrides: [
          profileOverride(),
          profileClientProvider.overrideWithValue(client),
          sharedPreferencesProvider.overrideWithValue(prefs),
          dioProvider.overrideWithValue(Dio()..httpClientAdapter = _NoServer()),
        ],
      );
      addTearDown(container.dispose);
      final ProviderSubscription<AsyncValue<UserProfile?>> keep = container
          .listen(currentProfileProvider, (_, _) {});
      addTearDown(keep.close);
      await container.read(currentProfileProvider.future);
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: app(
            SettingsRoute(
              onOpenProfile: () {},
              onAppearance: () {},
              onLanguage: () {},
              onNotifications: () {},
              onLegal: () {},
              onContact: () {},
              onVerifyIdentity: () {},
              onBack: () {},
            ),
          ),
        ),
      );
      await tester.pump();
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
    }

    testWidgets('opening Settings while under review asks, then re-reads', (
      WidgetTester tester,
    ) async {
      await pumpSettings(tester);
      expect(client.asks, 1);
      expect(reads, 2);
    });

    // MQA-12 (PAL-187): Settings is pushed and `QPage._opaque` is not a Scaffold, so a
    // message raised on it (the daily-selfie result, "Email code turned on") was drawn on
    // the tab shell underneath. `app()` hosts it without a Scaffold, as the router does.
    testWidgets(
      'MQA12-T03 — a message raised on Settings is drawn on Settings',
      (WidgetTester tester) async {
        await pumpSettings(tester);
        ScaffoldMessenger.of(
          tester.element(find.byType(SettingsScreen)),
        ).showSnackBar(const SnackBar(content: Text('Daily check passed')));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 750));

        expect(
          find.text('Daily check passed').hitTestable(),
          findsOneWidget,
          reason:
              'the message is drawn on no Scaffold, so the user never sees it',
        );
      },
    );

    testWidgets('a status that is not under review is not asked about', (
      WidgetTester tester,
    ) async {
      answers = <UserProfile>[_profile(IdentityStatus.unverified)];
      await pumpSettings(tester);
      expect(client.asks, 0);
    });

    testWidgets('a decision the server applies in the background still shows', (
      WidgetTester tester,
    ) async {
      // The server answers "updated" and promotes the profile a moment later, so the first
      // re-read can still say pending.
      client.updated = true;
      answers = <UserProfile>[
        _profile(IdentityStatus.pending),
        _profile(IdentityStatus.pending),
        _profile(IdentityStatus.pending),
        _profile(IdentityStatus.verified),
      ];
      await pumpSettings(tester);
      expect(find.text(l10n.setProfileUnderReview), findsOneWidget);

      await tester.pump(identityRecheckInterval);
      await tester.pump();
      await tester.pump(identityRecheckInterval);
      await tester.pump();

      expect(find.text(l10n.setProfileVerified), findsOneWidget);
      expect(reads, 4);
    });

    testWidgets('Check again on the request gate asks before re-reading', (
      WidgetTester tester,
    ) async {
      final InMemorySecureStore vault = InMemorySecureStore();
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            profileOverride(),
            profileClientProvider.overrideWithValue(client),
            draftSecureStorageProvider.overrideWithValue(vault),
          ],
          child: app(const RequestWizardRoute()),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('request-identity-check-again')));
      await tester.pumpAndSettle();
      expect(client.asks, 1);
      expect(reads, 2);
    });

    test(
      'the client posts to the route the web uses and reads "updated"',
      () async {
        final _Recording adapter = _Recording('{"result":"updated"}');
        final HttpProfileClient http = HttpProfileClient(
          Dio()..httpClientAdapter = adapter,
        );
        expect(await http.refreshIdentityStatus(), isTrue);
        expect(adapter.method, 'POST');
        expect(adapter.path, endsWith('/onboarding/hyperverge/refresh-status'));

        adapter.body = '{"result":"throttled"}';
        expect(await http.refreshIdentityStatus(), isFalse);
      },
    );
  });

  group('PAL92-T06 — the identity check screen (AC4)', () {
    Future<void> pumpCapture(WidgetTester tester, IdCaptureSdk sdk) async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      final GoRouter router = GoRouter(
        initialLocation: AppRoutes.idCapture,
        routes: <RouteBase>[
          GoRoute(
            path: AppRoutes.idCapture,
            builder: (BuildContext context, GoRouterState state) =>
                const IdCaptureRoute(),
          ),
          GoRoute(
            path: AppRoutes.onboardingSuccess,
            builder: (BuildContext context, GoRouterState state) => Text(
              'success:${state.uri.queryParameters['outcome'] ?? 'verified'}',
            ),
          ),
        ],
      );
      addTearDown(router.dispose);
      await tester.binding.setSurfaceSize(const Size(402, 874));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            sharedPreferencesProvider.overrideWithValue(prefs),
            cameraPermissionProvider.overrideWithValue(const _Granted()),
            idCaptureSdkProvider.overrideWithValue(sdk),
          ],
          child: AnalyticsScope(
            service: AnalyticsService(
              sink: const NoOpAnalyticsSink(),
              consent: AnalyticsConsent.unknown,
              releaseTag: const ReleaseTag(
                version: '1.0.0',
                build: '1',
                environment: 'test',
              ),
            ),
            child: MaterialApp.router(
              theme: AppTheme.light(),
              locale: AppLocale.english,
              localizationsDelegates: AppL10n.localizationsDelegates,
              supportedLocales: AppLocale.supported,
              routerConfig: router,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.bySemanticsLabel('Take photo').first);
      await tester.pumpAndSettle();
      await tester.tap(find.bySemanticsLabel('Take photo').first);
      await tester.pumpAndSettle();
    }

    testWidgets('a 409 on start lands on the review screen, not "already '
        'went through"', (WidgetTester tester) async {
      await pumpCapture(
        tester,
        _Sdk(start: () => throw FailureMapper.of(FailureKind.conflict)),
      );
      expect(
        find.text('success:${AppRoutes.pendingReviewOutcome}'),
        findsOneWidget,
      );
      expect(find.text(l10n.shellErrorConflictTitle), findsNothing);
    });

    testWidgets('a check sent to a person lands on the review screen, not '
        '"successfully verified"', (WidgetTester tester) async {
      await pumpCapture(
        tester,
        _Sdk(outcome: const IdCaptureOutcome.needsReview()),
      );
      expect(
        find.text('success:${AppRoutes.pendingReviewOutcome}'),
        findsOneWidget,
      );
    });

    testWidgets('an approval still lands on the verified screen', (
      WidgetTester tester,
    ) async {
      await pumpCapture(
        tester,
        _Sdk(outcome: const IdCaptureOutcome.accepted()),
      );
      expect(find.text('success:verified'), findsOneWidget);
    });
  });
}

class _Granted implements CameraPermission {
  const _Granted();

  @override
  Future<CameraPermissionStatus> status() async =>
      CameraPermissionStatus.granted;

  @override
  Future<CameraPermissionStatus> request() async =>
      CameraPermissionStatus.granted;

  @override
  Future<bool> openSettings() async => false;
}

class _Sdk implements IdCaptureSdk {
  _Sdk({this.start, this.outcome = const IdCaptureOutcome.cancelled()});

  final Never Function()? start;
  final IdCaptureOutcome outcome;

  @override
  bool get isAvailable => true;

  @override
  Future<bool> probeAvailability() async => true;

  @override
  Future<IdCaptureSession> startAttempt(IdCaptureSide side) async {
    start?.call();
    return const IdCaptureSession(
      transactionId: 't1',
      workflowId: 'onboarding',
      sdkVersion: '1',
      sdkToken: 'tok',
      appId: 'app',
    );
  }

  @override
  Future<IdCaptureOutcome> capture(IdCaptureSession session) async => outcome;
}

/// No server: every request is answered at once with a 404, so nothing is left pending.
class _NoServer implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString('{}', 404);

  @override
  void close({bool force = false}) {}
}

class _Client implements ProfileClient {
  int asks = 0;
  bool updated = false;

  @override
  Future<bool> refreshIdentityStatus() async {
    asks++;
    return updated;
  }

  @override
  Future<UserProfile> me() => throw UnimplementedError();

  @override
  Future<UserProfile> updateName(String name) => throw UnimplementedError();

  @override
  Future<UserProfile> updatePhone(String phoneE164) =>
      throw UnimplementedError();

  @override
  Future<void> ensureClientProfile() => throw UnimplementedError();

  @override
  Future<void> updateNameParts({
    required String firstName,
    required String middleName,
    required String lastName,
  }) => throw UnimplementedError();
}

/// Records the one request it is sent and answers [body].
class _Recording implements HttpClientAdapter {
  _Recording(this.body);

  String body;
  String? method;
  String? path;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    method = options.method;
    path = options.uri.path;
    return ResponseBody.fromString(
      body,
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

/// The bottom bar's + (`QAppShell`), which is how a request starts since the client home
/// redesign took the hero card off Home.
class _PlusButton extends ConsumerWidget {
  const _PlusButton();

  @override
  Widget build(BuildContext context, WidgetRef ref) => FloatingActionButton(
    key: const Key('test-plus'),
    onPressed: () => startRequest(
      context,
      ref,
      isVerified:
          ref.read(currentProfileProvider).value?.identityStatus.isVerified ??
          false,
    ),
    child: const Icon(Icons.add),
  );
}
