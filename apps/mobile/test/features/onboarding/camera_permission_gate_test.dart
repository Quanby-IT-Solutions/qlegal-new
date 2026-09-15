import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/domain/camera_permission.dart';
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

void main() {
  Future<void> pumpCapture(
    WidgetTester tester,
    _FakeCameraPermission permission,
  ) async {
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
        reason: 'the capture screen must not be reachable before the camera is answered',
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

    testWidgets('declining at the OS dialog moves to the recovery, not a dead end', (
      WidgetTester tester,
    ) async {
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
        reason: 'a refused camera must never reach a shutter that cannot work',
      );
    });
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
}
