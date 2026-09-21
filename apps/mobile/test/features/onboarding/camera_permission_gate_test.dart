import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/id_capture_sdk.dart';
import 'package:mobile/features/onboarding/domain/camera_permission.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/identity_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// ONB-7 AC 3 and AC 4 — the camera gate in front of screen 8 (SEC-10).
///
/// **Their screens were built and never mounted.** `camera_permission_screens_test.dart`
/// proves both render correctly in isolation, and that is exactly what made the gap
/// invisible: a widget test proves a screen works, never that anything can reach it. What
/// is asserted here is reachability and ordering — that the explanation comes *before* the
/// system prompt, and that a refusal recovers instead of dead-ending.
class _FakeCameraPermission implements CameraPermission {
  _FakeCameraPermission(this._status, {this.grantOnRequest = true});

  CameraPermissionStatus _status;
  final bool grantOnRequest;

  /// How many times the **system** dialog was raised. The ordering criterion is a claim
  /// about this number at first render, so it is counted rather than inferred.
  int requests = 0;
  int settingsOpened = 0;

  @override
  Future<CameraPermissionStatus> status() async => _status;

  @override
  Future<CameraPermissionStatus> request() async {
    requests++;
    _status = grantOnRequest
        ? CameraPermissionStatus.granted
        : CameraPermissionStatus.denied;
    return _status;
  }

  @override
  Future<bool> openSettings() async {
    settingsOpened++;
    return true;
  }
}

/// Stands in for the KYC seam so the gate is tested and the network is not.
///
/// Overridden explicitly rather than left to the real `HttpIdCaptureSdk`: with a bare
/// `Dio()` its probe fails and falls back to "available", so every test would pass for a
/// reason unrelated to what it asserts.
class _FakeIdCaptureSdk implements IdCaptureSdk {
  _FakeIdCaptureSdk({required this.configured, this.failWith});

  final bool configured;

  /// When set, `startAttempt` throws it — the only way to reach the route's failure state
  /// without a server, and therefore the only way to see the page it draws there.
  final QFailure? failWith;

  /// Counted so AC 5's claim — that the answer is known before a shutter is drawn — is
  /// asserted rather than inferred from what happens to be on screen.
  int probes = 0;

  bool _probed = false;

  /// **Mirrors the real default, and that is the whole point of this fake.**
  ///
  /// `HttpIdCaptureSdk` reads `_providerConfigured ?? true` — it assumes the provider works
  /// until the server says otherwise. A fake that answered [configured] straight away would
  /// pretend to know something the real client has not asked for yet, and every assertion
  /// about the unavailable state would pass against the old behaviour too.
  @override
  bool get isAvailable => _probed ? configured : true;

  @override
  Future<bool> probeAvailability() async {
    probes++;
    _probed = true;
    return configured;
  }

  @override
  Future<IdCaptureSession> startAttempt(IdCaptureSide side) async {
    final QFailure? failure = failWith;
    if (failure != null) throw failure;
    throw UnimplementedError('the gate is what is under test, not the attempt');
  }

  @override
  Future<IdCaptureOutcome> capture(IdCaptureSession session) async =>
      throw UnimplementedError(
        'the gate is what is under test, not the attempt',
      );
}

void main() {
  Future<void> pumpCapture(
    WidgetTester tester,
    _FakeCameraPermission permission, {
    _FakeIdCaptureSdk? sdk,
    double topInset = 0,
  }) async {
    // The status bar and the Dynamic Island, which a widget test otherwise has none of.
    //
    // **Set on the view, not through `MaterialApp.builder`.** MaterialApp installs its own
    // MediaQuery from the view, so a builder-injected one is replaced rather than honoured
    // — which is why the first version of ONB7-T14 failed against the fixed code as well as
    // the broken code, and proved nothing about either.
    tester.view.devicePixelRatio = 1.0;
    tester.view.padding = FakeViewPadding(top: topInset);
    addTearDown(tester.view.reset);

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
          path: AppRoutes.identityIntro,
          builder: (BuildContext context, GoRouterState state) =>
              const Scaffold(body: Text('screen 7')),
        ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          dioProvider.overrideWithValue(Dio()),
          sharedPreferencesProvider.overrideWithValue(prefs),
          cameraPermissionProvider.overrideWithValue(permission),
          idCaptureSdkProvider.overrideWithValue(
            sdk ?? _FakeIdCaptureSdk(configured: true),
          ),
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
    // The permission is read asynchronously in initState, so the first frame is the
    // loading state and the second is the answer.
    await tester.pumpAndSettle();
  }

  group('ONB7-T08 — the explanation precedes the prompt (AC 3)', () {
    testWidgets('an unanswered camera shows the explanation, not the shutter', (
      WidgetTester tester,
    ) async {
      final _FakeCameraPermission permission = _FakeCameraPermission(
        CameraPermissionStatus.notRequested,
      );
      await pumpCapture(tester, permission);

      expect(find.text("Next, we'll need your camera"), findsOneWidget);
      // **`bySemanticsLabel`, never `find.text`.** The shutter is an `Icon` carrying its
      // label in semantics alone, so `find.text('Take photo')` matches nothing whether the
      // button is drawn or not — an assertion that cannot fail.
      expect(
        find.bySemanticsLabel('Take photo'),
        findsNothing,
        reason:
            'the capture screen must not be reachable before the camera is answered',
      );
    });

    testWidgets('no system dialog is raised until the user asks for it', (
      WidgetTester tester,
    ) async {
      final _FakeCameraPermission permission = _FakeCameraPermission(
        CameraPermissionStatus.notRequested,
      );
      await pumpCapture(tester, permission);

      expect(
        permission.requests,
        0,
        reason:
            'SEC-10: the OS prompt is one-shot on iOS, and spending it before the '
            'explanation is what this criterion exists to prevent',
      );

      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(permission.requests, 1);
      // Granting lands on the capture screen — with its shutter, not inside the provider's
      // camera flow. The user asked for permission, not for the camera to open.
      expect(find.bySemanticsLabel('Take photo'), findsWidgets);
    });
  });

  group('ONB7-T09 — a refusal recovers and never dead-ends (AC 4, SF-26)', () {
    testWidgets('a denied camera shows the recovery, with Settings', (
      WidgetTester tester,
    ) async {
      final _FakeCameraPermission permission = _FakeCameraPermission(
        CameraPermissionStatus.denied,
      );
      await pumpCapture(tester, permission);

      expect(find.text("We can't verify without the camera"), findsOneWidget);
      expect(find.text('Open Settings'), findsOneWidget);
      expect(find.bySemanticsLabel('Take photo'), findsNothing);

      await tester.tap(find.text('Open Settings'));
      await tester.pumpAndSettle();
      expect(permission.settingsOpened, 1);
    });

    testWidgets('a permanently denied camera recovers the same way', (
      WidgetTester tester,
    ) async {
      await pumpCapture(
        tester,
        _FakeCameraPermission(CameraPermissionStatus.permanentlyDenied),
      );

      expect(find.text("We can't verify without the camera"), findsOneWidget);
      expect(find.text('Open Settings'), findsOneWidget);
    });

    testWidgets(
      'declining at the OS dialog moves to the recovery, not a dead end',
      (WidgetTester tester) async {
        final _FakeCameraPermission permission = _FakeCameraPermission(
          CameraPermissionStatus.notRequested,
          grantOnRequest: false,
        );
        await pumpCapture(tester, permission);

        await tester.tap(find.text('Continue'));
        await tester.pumpAndSettle();

        expect(find.text("We can't verify without the camera"), findsOneWidget);
        expect(
          find.bySemanticsLabel('Take photo'),
          findsNothing,
          reason:
              'a refused camera must never reach a shutter that cannot work',
        );
      },
    );
  });

  group('ONB7-T10 — a granted camera is the only way through', () {
    testWidgets('the capture screen renders with its shutter', (
      WidgetTester tester,
    ) async {
      await pumpCapture(
        tester,
        _FakeCameraPermission(CameraPermissionStatus.granted),
      );

      expect(find.text('Take a photo of your ID'), findsOneWidget);
      expect(find.bySemanticsLabel('Take photo'), findsWidgets);
    });
  });

  /// **The gate above is what made this findable.** Both camera screens declared
  /// `index: 7, count: 10` to analytics from the day they were written, and neither drew
  /// the indicator every other onboarding screen draws — invisible for as long as nothing
  /// could reach them. SF-20 wants the step and the total shown; SF-30 wants them
  /// announced, and `QStepProgressBar` is the only thing on these screens that speaks to
  /// a screen reader about progress at all.
  ///
  /// Asserted on the widget's own fields rather than on painted pixels: the bar renders as
  /// a gradient with no text when `showStepLabel` is false, so there is nothing to match by
  /// label, and a `findsOneWidget` alone would pass on a bar wired to the wrong step.
  group('ONB7-T11 — the camera screens keep their place in the run of ten', () {
    testWidgets('the explanation carries screen 7 of 10', (
      WidgetTester tester,
    ) async {
      await pumpCapture(
        tester,
        _FakeCameraPermission(CameraPermissionStatus.notRequested),
      );

      expect(find.text("Next, we'll need your camera"), findsOneWidget);
      final QStepProgressBar bar = tester.widget<QStepProgressBar>(
        find.byType(QStepProgressBar),
      );
      expect(bar.currentStep, 7);
      expect(bar.totalSteps, 10);
      expect(
        bar.stepLabel,
        isNotEmpty,
        reason: 'SF-30: the value is what VoiceOver reads for the indicator',
      );
    });

    testWidgets('the recovery carries screen 7 of 10', (
      WidgetTester tester,
    ) async {
      await pumpCapture(
        tester,
        _FakeCameraPermission(CameraPermissionStatus.denied),
      );

      expect(find.text("We can't verify without the camera"), findsOneWidget);
      final QStepProgressBar bar = tester.widget<QStepProgressBar>(
        find.byType(QStepProgressBar),
      );
      expect(bar.currentStep, 7);
      expect(bar.totalSteps, 10);
      expect(bar.stepLabel, isNotEmpty);
    });
  });

  /// AC 5 — the honest unavailable state renders *when ID capture is reached*.
  ///
  /// **The timing is the criterion.** The state itself was built and tested long ago; what
  /// failed was when it appeared. `isAvailable` read "yes unless the server has told us
  /// otherwise", and only a failed `startAttempt` could tell it — so an unconfigured
  /// deployment drew a shutter, and the card arrived after a tap that could never work.
  /// Asserting the card alone would pass on the old behaviour too, one tap later, which is
  /// why the probe count is asserted beside it.
  group(
    'ONB7-T12 — an unconfigured provider is known before anything is drawn (AC 5)',
    () {
      testWidgets('the honest state renders instead of a shutter', (
        WidgetTester tester,
      ) async {
        final _FakeIdCaptureSdk sdk = _FakeIdCaptureSdk(configured: false);
        await pumpCapture(
          tester,
          _FakeCameraPermission(CameraPermissionStatus.granted),
          sdk: sdk,
        );

        expect(find.text("We can't open the ID check yet"), findsOneWidget);
        expect(
          find.bySemanticsLabel('Take photo'),
          findsNothing,
          reason: 'a shutter that cannot take a photo is worse than none',
        );
      });

      testWidgets('the server was asked, and before any attempt', (
        WidgetTester tester,
      ) async {
        final _FakeIdCaptureSdk sdk = _FakeIdCaptureSdk(configured: false);
        await pumpCapture(
          tester,
          _FakeCameraPermission(CameraPermissionStatus.granted),
          sdk: sdk,
        );

        expect(
          sdk.probes,
          1,
          reason:
              'the old behaviour learned this from a failed startAttempt, which is one '
              'wasted transaction and one dead tap later',
        );
      });

      testWidgets('a configured provider still reaches the shutter', (
        WidgetTester tester,
      ) async {
        await pumpCapture(
          tester,
          _FakeCameraPermission(CameraPermissionStatus.granted),
          sdk: _FakeIdCaptureSdk(configured: true),
        );

        expect(find.text('Take a photo of your ID'), findsOneWidget);
        expect(find.bySemanticsLabel('Take photo'), findsWidgets);
      });
    },
  );

  /// The failure page drew itself under the status bar and behind the Dynamic Island.
  ///
  /// **A card was being used as a page.** `QErrorView` draws no chrome deliberately — it is
  /// also embedded mid-screen, where a `Scaffold` would be wrong — so a route returning it
  /// bare painted from y=0 and put its heading through the clock. Observed on a simulator
  /// at 10:22, with the title overlapping both the time and the island.
  ///
  /// The same was true of `_CameraBlocked` beside it. `request_wizard_route.dart` already
  /// had the right shape; four routes did not.
  group('ONB7-T14 — the failure page clears the status bar', () {
    const double notch = 47;

    testWidgets('the error page starts below the top inset', (
      WidgetTester tester,
    ) async {
      await pumpCapture(
        tester,
        _FakeCameraPermission(CameraPermissionStatus.granted),
        sdk: _FakeIdCaptureSdk(
          configured: true,
          failWith: FailureMapper.of(FailureKind.server),
        ),
        topInset: notch,
      );

      // Reaching the failure state is a tap: the route only draws the error page once an
      // attempt has failed.
      await tester.tap(find.bySemanticsLabel('Take photo').first);
      await tester.pumpAndSettle();

      expect(find.byType(QErrorView), findsOneWidget);
      expect(
        tester.getRect(find.byType(QErrorView)).top,
        greaterThanOrEqualTo(notch),
        reason:
            'drawn from y=0 the heading prints through the clock and behind the island, '
            'which is what a user photographed',
      );
    });
  });
}
