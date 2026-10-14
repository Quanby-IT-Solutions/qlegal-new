import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/launch/launch_orbit.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/text_scale/text_scale_scope.dart';
import 'package:mobile/core/theme/theme_provider.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_gate.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/ops/presentation/screens/operational_gate.dart';

/// Root widget for the application.
///
/// The spine capabilities attach here and nowhere else:
///
/// * **FND-1** — the theme, built entirely from tokens.
/// * **FND-2** — the text-scale engine. [TextScaleScope] is mounted in `builder`, the
///   only place both above every screen and below the platform's own `MediaQuery`, so it
///   can combine the in-app step with the OS font scale (SF-02, SF-03).
/// * **OBS-1** — the analytics dispatcher. [AnalyticsScope] sits above the Navigator, so
///   every shared component in every route can emit without a screen wiring anything
///   (NFR-REL-06). It is *inside* [TextScaleScope] and *outside* [SupportScope] so the
///   support affordance's own `help_invoked` event has a scope to find.
/// * **FND-6** — the app shell. [AppShell] mounts the connectivity indicator above the
///   Navigator, because NFR-OFF-01 asks for a *persistent* indicator and one that each
///   screen remembers to add is persistent until the first screen that forgets. It sits
///   *outside* [SupportScope] so the banner takes space from the route rather than
///   painting over it — at 200% scale an overlay would cover a whole row of a form.
/// * **OPS-1** — the operational gate. [OperationalGate] sits *inside* [SupportScope], so
///   the maintenance and forced-update screens replace the app while help still paints
///   over them: NFR-REL-02 requires help to stay reachable below the minimum version, and
///   a gate above the support wrapper would remove it exactly when it is needed.
/// * **FND-4** — the support affordance. [SupportScope] wraps the Navigator rather than
///   any screen, so every route inherits one-tap help including modals, capture and the
///   video session (SF-27, FR-SUP-01). Per-screen help buttons are prohibited: they are
///   how coverage gaps get hidden.
/// * **LOC-1** — the string catalogue and the locale. `locale` is driven by
///   [localeControllerProvider], so a language change rebuilds every localised widget in
///   the next frame rather than on the next launch (FR-SET-02, "applies app-wide
///   immediately").
/// * `onGenerateTitle` rather than `title`, so the name shown in the task switcher is a
///   catalogue string too. `title` is a display string like any other, and it is the one
///   people forget (NFR-LOC-01).
class App extends ConsumerWidget {
  const App({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mode = ref.watch(themeModeProvider);
    final light = ref.watch(lightThemeProvider);
    final dark = ref.watch(darkThemeProvider);
    final router = ref.watch(appRouterProvider);
    // WIR-7 — activates the sign-in refresh; see `sessionGainedRefresh`.
    ref.watch(sessionGainedRefreshProvider);
    // The server raises no machine code on its MFA 403, so ask it at session start.
    ref.watch(mfaStatusOnSessionProvider);
    // NTF-2 — registers the device for push on each session start.
    ref.watch(pushRegistrationFollowsSessionProvider);
    final locale = ref.watch(localeControllerProvider);
    final analytics = ref.watch(analyticsServiceProvider);

    return MaterialApp.router(
      onGenerateTitle: (BuildContext context) => context.l10n.appTitle,
      debugShowCheckedModeBanner: false,
      themeMode: mode,
      theme: light,
      darkTheme: dark,
      locale: locale,
      localizationsDelegates: AppL10n.localizationsDelegates,
      // Every locale the catalogue can render, including the SF-16 pseudo-locale, which
      // has to be *supported* for the AC-A-13 test to put the app into it. It is
      // excluded from `AppLocale.selectable`, so no user can reach it.
      supportedLocales: AppLocale.supported,
      routerConfig: router,
      // Order matters. TextScaleScope is outermost so the support affordance scales
      // with everything else (SF-03); SupportScope is inside it and *after* the
      // Navigator, so it paints above every route.
      // **Every route sits on a painted surface** (`WN-103`).
      //
      // NAV-1's shell is a `Scaffold`, so the four routes inside it — home, documents,
      // notifications, help — have always had a background. Every other route is on its
      // own, and screens are deliberately transparent `Material`s so the snapshot harness
      // can pump them into an unbounded viewport. The result was that twenty screens,
      // settings among them, rendered over nothing: a black page with light cards on it.
      //
      // Painted here rather than by giving each screen a `Scaffold`, because that is the
      // one place that wraps every route and because a `Scaffold` in a screen would want
      // infinite height in the harness that measures it.
      builder: (BuildContext context, Widget? child) => Material(
        color: Theme.of(context).colorScheme.surface,
        child: TextScaleScope(
          child: AnalyticsScope(
            service: analytics,
            // NPH-OB-8 — the launch orbit, over everything including the support pill,
            // for its moment at cold start; the router builds underneath it throughout.
            child: LaunchOrbitGate(
              child: AppShell(
                // OPS-1 — the maintenance and forced-update screens, *inside* SupportScope
                // so the help affordance still paints over them. NFR-REL-02 requires help to
                // remain reachable below the minimum version, and a gate mounted above the
                // support wrapper would take it away at exactly the moment it is needed.
                child: SupportScope(
                  child: OperationalGate(
                    // `WN-278` — the daily liveness prompt, and the only place a hosted
                    // check finished in the browser can be settled. *Inside*
                    // `OperationalGate`, so maintenance and forced-update screens are not
                    // interrupted by a notice about a meeting the user cannot reach
                    // anyway; inside `SupportScope`, so help still paints over it.
                    child: DailyLivenessGate(
                      child: child ?? const SizedBox.shrink(),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
