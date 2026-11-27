import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/app.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/config/installed_build.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/security/certificate_pinning.dart';
import 'package:mobile/core/shell/health_probe.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/email_confirmation_interceptor.dart';
import 'package:mobile/core/auth/mfa_challenge.dart';
import 'package:mobile/core/auth/session_expiry.dart';
import 'package:mobile/core/auth/terms_acceptance_interceptor.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart'
    show currentProfileProvider;
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/notifications/data/message_alerts.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/secure_storage_service.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// **The notification layer is deliberately not started here (SEC-10).**
///
/// `AwesomeNotifications().initialize` asks iOS for notification authorization as part of
/// registering its channels, so calling it before `runApp` put a system permission dialog
/// over a blank app on the very first launch. ONB-1's third acceptance criterion and
/// SEC-10 both forbid that, and FR-ON-01 calls it out as "critically" so.
///
/// Removing the request from our own wrapper was not enough — the prompt came from the
/// plugin's own initialisation — so the whole call is deferred. Nothing in onboarding
/// sends a notification, and **NOT-1** ("Push and in-app notifications with *contextual*
/// permission") starts the layer at the point the user has been told what it is for.
/// The plugin itself was removed: merely registering `awesome_notifications` prompts,
/// because its constructor syncs the app badge and setting an iOS badge requires
/// notification authorization. No Dart-side configuration avoids that, so **NOT-1**
/// ("Push and in-app notifications with *contextual* permission") reintroduces a
/// notification plugin when it needs one — see `WN-026`.
///
/// Verified on a freshly installed simulator, which is the only place this is visible: a
/// device that has already answered the dialog never shows it again.
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // **What this build was actually configured with** (`WN-167`).
  //
  // `flutter run` on its own compiles the defaults in `AppConfig`: no Google client, and the
  // template API host. Nothing says so — `isGoogleSignInConfigured` is false, so the control
  // simply is not drawn, which is correct behaviour and indistinguishable from a bug. That
  // cost a round trip of "the button is missing" when the button was fine and the command
  // was missing `--dart-define-from-file`.
  //
  // Debug builds only, through `QDiagnostics`, so it cannot reach a release log (SEC-03).
  // It reports the *decision*, not the credential: `LogRedaction` reduces an OAuth client id
  // to `[redacted]`, so printing one would say nothing (`WN-166`).
  QDiagnostics.debugPrint(
    '[config] env=${AppConfig.environment} api=${AppConfig.apiBaseUrl} '
    'googleSignIn=${AppConfig.isGoogleSignInConfigured ? 'on' : 'off'}'
    '${AppConfig.isGoogleSignInConfigured ? '' : ' — if you expected it on, this build had no '
              '--dart-define-from-file; run: pnpm --filter @repo/mobile dev:mobile'}',
  );

  // SHIP-10: which build is installed, read once from the platform before anything that
  // tags a record or compares against the server's minimum version can run.
  await InstalledBuild.load();

  // Initialize services in parallel for faster startup
  final results = await Future.wait([
    SharedPreferences.getInstance(),
    Future.value(SecureStorageService()),
  ]);

  final sharedPreferences = results[0] as SharedPreferences;
  final storage = results[1] as SecureStorageService;
  // FND-6 / WIR-2. The monitor is built here rather than resolved from the container
  // because the Dio client needs it and the container needs the client: one of the two has
  // to exist first, and the monitor is the one with no dependencies of its own.
  //
  // `dio` is assigned on the next statement; the probe only reads it when it runs, which is
  // always after a request has already failed. See [buildConnectivityMonitor].
  late final Dio dio;
  final connectivity = buildConnectivityMonitor(() => dio);
  // HRD-1 / SEC-01. `PinnedCertificates.none()` while open item DEV-01 is unanswered — the
  // pins are Client certificate material and a guessed one fails every request closed on
  // the first release, uncorrectably without a store update.
  dio = await createDio(
    storage,
    connectivity: connectivity,
    // AUTH-1's session, so every authenticated request carries it (`WN-109`).
    tokenStore: createTokenStore(),
    pinning: PinnedCertificates(
      AppConfig.apiCertificatePins.isEmpty
          ? const <String>{}
          : PinnedCertificates.parse(AppConfig.apiCertificatePins),
      expectedHost: Uri.parse(AppConfig.apiBaseUrl).host,
    ),
  );

  // OBS-1. The container is built before `runApp` so crash reporting is installed before
  // the first frame — an error during the first build is exactly the error worth having,
  // and a reporter installed inside the widget tree would miss it. `analyticsSinkProvider`
  // is the single override a selected vendor needs (INT-10, open item #5).
  final container = ProviderContainer(
    overrides: [
      sharedPreferencesProvider.overrideWithValue(sharedPreferences),
      secureStorageProvider.overrideWithValue(storage),
      dioProvider.overrideWithValue(dio),
      connectivityMonitorProvider.overrideWithValue(connectivity),
    ],
  );
  // **The server's word on the session outranks ours** (`WN-124`).
  //
  // Wired here, after the container, for the same reason the connectivity monitor is built
  // before it: the interceptor needs the controller and the client needs to exist before
  // the container does. Appended last, so it runs after FND-6's shell and reads a mapped
  // failure rather than a raw status.
  dio.interceptors.add(
    SessionExpiryInterceptor(
      onExpired: () => container.read(sessionControllerProvider).expire(),
      // **Asked, not assumed** (`SET-2`). A 401 is the server refusing one request, and
      // staging has a route that refuses a *live* session — `PUT /profile/me` answering
      // "Authentication required for this platform", which the server raises after it has
      // already accepted the credential. Believing that one meant signing a user out in
      // the middle of editing their profile. `/profile/me` is the canonical "is my session
      // good" read, cheap and allowed by `EmailVerifiedGuard` before anything else; its
      // own 401 is what ends the session, and the flag keeps it from re-entering here.
      confirmSessionIsOver: () async {
        try {
          await dio.get<Object?>(
            HttpProfileClient.endpoint,
            options: Options(
              extra: <String, Object?>{
                SessionExpiryInterceptor.probeFlag: true,
              },
            ),
          );
          return false;
        } on DioException catch (error) {
          return failureOf(error)?.kind == FailureKind.unauthorized;
        } on Object {
          return false;
        }
      },
    ),
  );
  // WIR-7 — the MFA challenge, wired the same way as its sibling above. The location is
  // read lazily: the router does not exist yet when the client is built, and a challenge
  // is raised from wherever the user is at the moment the 403 arrives.
  dio.interceptors.add(
    MfaChallengeInterceptor(
      notifier: container.read(mfaChallengeProvider),
      currentLocation: () => container
          .read(appRouterProvider)
          .routerDelegate
          .currentConfiguration
          .uri
          .toString(),
    ),
  );

  // PAL-111 — "Email verification required" on any request leads to the code step.
  // Lazy for the same reason as the MFA wiring above: the router is built later, and the
  // 403 is raised from wherever the user is.
  final EmailConfirmationPrompt emailPrompt = EmailConfirmationPrompt(
    currentLocation: () => container
        .read(appRouterProvider)
        .routerDelegate
        .currentConfiguration
        .uri
        .toString(),
    openCodeStep: () =>
        container.read(appRouterProvider).push(AppRoutes.confirmEmail),
    refreshProfile: () => container.invalidate(currentProfileProvider),
  );
  dio.interceptors.add(
    EmailConfirmationInterceptor(onRequired: emailPrompt.raise),
  );

  // SHIP-13 — "Terms acceptance required" on any request leads to the acceptance step. Lazy
  // for the same reason as the wiring above: the router is built later, and the 403 is
  // raised from wherever the user is.
  final TermsAcceptancePrompt termsPrompt = TermsAcceptancePrompt(
    currentLocation: () => container
        .read(appRouterProvider)
        .routerDelegate
        .currentConfiguration
        .uri
        .toString(),
    openStep: () =>
        container.read(appRouterProvider).go(AppRoutes.termsAcceptance),
    refreshProfile: () => container.invalidate(currentProfileProvider),
  );
  dio.interceptors.add(
    TermsAcceptanceInterceptor(onRequired: termsPrompt.raise),
  );

  CrashReporter(() => container.read(analyticsServiceProvider)).install();

  // **FR-AU-01 — "the app simply opens"** (`WN-119`).
  //
  // `adopt` writes the session to the Keychain and nothing ever read it back, so every
  // launch began signed out and asked a returning user to sign in again — the one thing
  // this criterion exists to prevent.
  //
  // Awaited **before** `runApp` rather than left to the first frame. The redirect runs
  // immediately, and a session that arrives afterwards would first send the user to
  // sign-in and then pull them to the home page — a flash of the wrong screen on every
  // launch, which is what the criterion is actually about. It is one Keychain read.
  //
  // It cannot throw: `restore` treats an unreadable or expired record as "no session",
  // because a launch is not a place to surface a storage error.
  try {
    await container.read(sessionControllerProvider).restore();
  } on Object {
    // `TokenStore.read` already turns a malformed record into "no session", but the
    // Keychain call beneath it can fail outright on a device in an odd state. Signed out is
    // a recoverable answer; a launch that throws here is a blank app, which is not.
    // The controller stays at `unknown`, which `hasValidSession` reads as false, so the
    // user is placed at sign-in exactly as they would be with no session at all.
  }

  // **Message alerts follow the session, not the app** (`WN-150`).
  //
  // Opened when there is a session to open it with and closed when there is not: a channel
  // opened before sign-in has no token, and one left open after sign-out keeps telling a
  // signed-out device things. Listened to rather than started once, because the session
  // begins and ends many times over an install.
  //
  // This is the producer NOT-1 has never had. It needs no push credentials — `INT-08` is
  // required to reach a **closed** app, and this reaches a running one.
  container.listen<bool>(hasValidSessionProvider, (bool? had, bool has) {
    final MessageAlerts alerts = container.read(messageAlertsProvider);
    unawaited(has ? alerts.start() : alerts.stop());
  }, fireImmediately: true);

  runApp(UncontrolledProviderScope(container: container, child: const App()));
}

/// The app's one connectivity monitor (WIR-2).
///
/// **Extracted from [main] so the probe choice is testable**, which is the whole reason the
/// defect below survived: `wir2_test.dart` exercises `HealthConnectivityProbe` directly and
/// `shell_provider_test.dart` exercises the provider that `main` overrides, so every gate
/// passed over a runtime wiring nothing asserted.
///
/// **It must be the `HealthConnectivityProbe`, not the bare DNS one.** `main` overrides
/// `connectivityMonitorProvider` with whatever this returns, replacing the monitor
/// `shell_provider.dart` would otherwise have built — so the probe chosen here is the only
/// one the app ever runs. A bare `DnsConnectivityProbe` never reports `serviceUnavailable`
/// (its own doc comment says so), which made WIR-2's "It's us, not you" copy unreachable in
/// the shipped app: a user whose connection was fine, during an outage that was ours, was
/// told they had no connection — the exact outcome WIR-2 exists to prevent.
///
/// [dio] is a callback rather than an instance because the dependency is circular: the
/// client needs the monitor, and the health probe needs the client. The probe's contract
/// already solves it — it resolves [dio] only when a probe runs, and a probe runs only
/// after a request has already failed, by which point the client certainly exists.
@visibleForTesting
ConnectivityMonitor buildConnectivityMonitor(Dio Function() dio) =>
    ConnectivityMonitor(
      probe: HealthConnectivityProbe(
        dio: dio,
        network: DnsConnectivityProbe(
          host: Uri.parse(AppConfig.apiBaseUrl).host,
        ),
      ),
    );
