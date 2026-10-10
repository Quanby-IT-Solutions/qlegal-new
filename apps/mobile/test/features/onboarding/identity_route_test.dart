import 'package:flutter/material.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/services/storage/theme_storage_service.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/id_capture_sdk.dart';
import 'package:mobile/features/onboarding/domain/camera_permission.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/identity_route.dart';

/// A camera that is already allowed, so this file can test reachability rather than the
/// gate. The gate itself is `camera_permission_gate_test.dart`.
class _GrantedCameraPermission implements CameraPermission {
  const _GrantedCameraPermission();

  @override
  Future<CameraPermissionStatus> status() async =>
      CameraPermissionStatus.granted;

  @override
  Future<CameraPermissionStatus> request() async =>
      CameraPermissionStatus.granted;

  @override
  Future<bool> openSettings() async => false;
}

/// A provider that is configured, so this file can test reachability rather than AC 5's
/// unavailable state.
///
/// Screen 8 now asks the server whether identity checks can run before it draws either
/// shape of itself. Left to the real client this would be a live `Dio()` with no server
/// behind it, and the route would sit on its loading state for ever — which is what made
/// this test fail rather than any change to reachability. AC 5's own behaviour is
/// `camera_permission_gate_test.dart`'s ONB7-T12.
class _AvailableIdCaptureSdk implements IdCaptureSdk {
  const _AvailableIdCaptureSdk();

  @override
  bool get isAvailable => true;

  @override
  Future<bool> probeAvailability() async => true;

  @override
  Future<IdCaptureSession> startAttempt(IdCaptureSide side) async =>
      throw UnimplementedError('reachability only; the attempt is ONB8-T06');

  @override
  Future<IdCaptureOutcome> capture(IdCaptureSession session) async =>
      throw UnimplementedError('reachability only; the attempt is ONB8-T06');
}

/// ONB-11 — screens 7–9 get addresses so a resume can land on them (FR-ON-RES-01).
///
/// Their behaviour is proven by ONB-7..9's own tests. What is proven here is the thing
/// those tickets could not: that each screen is *reachable*, and that mounting it does not
/// reach for a provider that is not there.
void main() {
  Future<void> pumpAt(WidgetTester tester, String location) async {
    // ONB-9 reads FND-3's feedback service, which reads the accessibility preferences.
    SharedPreferences.setMockInitialValues(<String, Object>{});
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final GoRouter router = GoRouter(
      initialLocation: location,
      routes: <RouteBase>[
        GoRoute(
          path: AppRoutes.identityIntro,
          builder: (BuildContext context, GoRouterState state) =>
              const IdentityIntroRoute(),
        ),
        GoRoute(
          path: AppRoutes.idCapture,
          builder: (BuildContext context, GoRouterState state) =>
              const IdCaptureRoute(),
        ),
        GoRoute(
          path: AppRoutes.liveness,
          builder: (BuildContext context, GoRouterState state) =>
              const LivenessRoute(),
        ),
        GoRoute(
          // Screen 5: what is under screen 7 now that sign-up skips "Verify your
          // email" (CON-DEV-10).
          path: AppRoutes.yourEmail,
          builder: (BuildContext context, GoRouterState state) =>
              const Scaffold(body: Text('screen 5')),
        ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          // WIR-10 — the ID-capture seam is an HTTP client now. Not a live one: this test
          // asserts the screen's *unavailable* state, which never reaches the network.
          dioProvider.overrideWithValue(Dio()),
          sharedPreferencesProvider.overrideWithValue(prefs),
          // Screen 8 now sits behind ONB-7's camera gate, so reaching it at all means
          // answering the permission first. Granted here because this file's subject is
          // *reachability*; the gate's own behaviour is `camera_permission_gate_test.dart`.
          cameraPermissionProvider.overrideWithValue(
            const _GrantedCameraPermission(),
          ),
          // AC 5's gate. Screen 8 asks the server whether the provider is configured before
          // drawing anything, so a test about *reachability* has to answer it — see
          // `_AvailableIdCaptureSdk`.
          idCaptureSdkProvider.overrideWithValue(
            const _AvailableIdCaptureSdk(),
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
    await tester.pump();
    await tester.pump();
    // A third frame, because screen 8 now resolves two answers before it draws: the camera
    // permission and whether the provider is configured. Two pumps covered one of them.
    await tester.pump();
  }

  group('ONB11-T06 — screens 7–9 are reachable (FR-ON-RES-01)', () {
    testWidgets('screen 7 mounts at its route', (WidgetTester tester) async {
      await pumpAt(tester, AppRoutes.identityIntro);
      expect(find.text('Verify your identity.'), findsOneWidget);
    });

    testWidgets('screen 7 names the documents the approved board names', (
      WidgetTester tester,
    ) async {
      await pumpAt(tester, AppRoutes.identityIntro);

      // The screen names nothing when it is handed nothing, which is what open item #6
      // required while the list was unresolved. The board resolved it, so the *route* is
      // where the answer has to arrive — and a route that quietly stopped supplying it
      // would leave the screen looking correct and saying nothing.
      for (final String document in <String>[
        "Driver's License",
        'Passport',
        'PhilSys ID (National ID)',
      ]) {
        expect(find.text(document), findsOneWidget, reason: document);
      }
      expect(find.textContaining("We'll show the full list"), findsNothing);
    });

    testWidgets('screen 8 mounts once the camera is allowed', (
      WidgetTester tester,
    ) async {
      await pumpAt(tester, AppRoutes.idCapture);

      // The Notario title; upstream's screen says "Take a photo of your ID".
      expect(find.text('Capture your ID'), findsOneWidget);
      // **This assertion used to be `find.text('Take photo')`, and it could never fail.**
      // The shutter is an `Icon` carrying its label in semantics only, so no `Text` widget
      // ever holds that string — the test read as proof that no shutter was drawn while
      // proving nothing, and it stayed green through WIR-10 wiring a real SDK underneath
      // it. `id_capture_screen_test.dart` had the correct finder the whole time.
      //
      // The claim it was reaching for belongs to the screen, not the route, and lives in
      // ONB8-T06 where the unavailable provider is passed in directly. What the route owes
      // is reachability: with the camera allowed and the SDK present, screen 8 draws its
      // shutter.
      expect(find.bySemanticsLabel('Take photo'), findsWidgets);
    });

    testWidgets('screen 9 mounts with the assisted alternative on screen', (
      WidgetTester tester,
    ) async {
      await pumpAt(tester, AppRoutes.liveness);
      expect(
        find.text('I need human assistance'),
        findsOneWidget,
        reason:
            'SF-35: an accommodation offered from the first frame, not after three '
            'failures',
      );
    });

    testWidgets('back from screen 7 returns to screen 5', (
      WidgetTester tester,
    ) async {
      await pumpAt(tester, AppRoutes.identityIntro);

      await tester.ensureVisible(find.bySemanticsLabel('Back'));
      await tester.pumpAndSettle();
      await tester.tap(find.bySemanticsLabel('Back'));
      await tester.pumpAndSettle();

      expect(find.text('screen 5'), findsOneWidget);
    });
  });
}
