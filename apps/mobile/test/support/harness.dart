import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_shell.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// The three OS font scales SF-03 and AC-A-01 require evidence at.
///
/// Kept as an alias of the harness's own list so the many tests written against it before
/// FND-2 landed keep working; `SnapshotHarness.contractualScales` is the name to use.
const List<double> kEvidenceTextScales = <double>[1.0, 1.5, 2.0];

/// A device size small enough to catch the layout failures that matter.
///
/// TS-02 sets the platform floor at iOS 15 / API 26, and the smallest supported iPhone is
/// 375 × 667 logical pixels. Rendering the evidence at a comfortable tablet size would
/// prove nothing: truncation at 200% scale happens on small screens first.
const Size kSmallestSupportedScreen = Size(375, 667);

/// The boundary evidence is captured from: the **viewport**, not the content inside it.
///
/// **A screenshot has to show what a phone shows.** The harness wraps the widget under
/// test in its own `RepaintBoundary` to measure it, and under `PumpChrome.component` that
/// boundary sits *inside* a `SingleChildScrollView` — where height is unbounded, so it
/// renders at the content's natural extent. Capturing it produced a Settings image 4,586
/// pixels tall, three and a half screens in one strip, which is not a view any user has.
/// This boundary is outside the chrome, so it is exactly [kSmallestSupportedScreen].
///
/// The *checks* are unaffected and still see everything: overflow raises during layout,
/// truncation is read off the paragraphs, and tap targets are counted including the ones
/// scrolled below the fold.
const Key kViewportBoundaryKey = Key('snapshot-viewport');

/// Renders a component the way the app renders it.
///
/// Every widget test in this ticket goes through here rather than building its own
/// `MaterialApp`, so a component can never pass a test under a theme the app does not
/// ship. The theme, the text scaler and the surface are the real ones.
///
/// **This is the pump underneath the FND-2 snapshot harness.** FND-1 shipped it as a
/// stopgap because it owed three-scale evidence before FND-2 existed; FND-2 has since
/// absorbed it, and `SnapshotHarness` in `snapshot_harness.dart` is the rig every screen
/// ticket calls. This stays as the single pump both use — DOMAIN-MODEL's "one capture
/// path, no second harness" is a statement about *this* function having exactly one
/// caller-facing wrapper, not about hiding it.
///
/// Use it directly only for a component-level test that needs one scale and no evidence.
/// Anything screen-shaped goes through `SnapshotHarness.verify`.
/// Pumps a widget with the app's theme and localisations but **no page chrome**.
///
/// [pumpComponent] wraps its child in a `Scaffold` and a scroll view, which is right for a
/// component but wrong for a layout that owns its own scrolling — `QFormLayout` pins an
/// action below a scroll view, and nesting that inside another scroll view tests a
/// structure no screen has.
Future<void> pumpComponentRaw(WidgetTester tester, Widget child) async {
  await tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(body: child),
    ),
  );
  await tester.pump();
  await tester.pump(AppMotion.slow);
}

/// Puts the tabbed shell around a page, so a capture shows the bottom bar the user sees.
///
/// **Only the four tabbed screens.** `QAppShell` renders nothing for a route that is not a
/// `NavDestination`, so passing a pushed route's path is harmless but pointless — Settings,
/// the invitation landing and the request wizard have no bar in the running app either.
///
/// The bar is a `bottomNavigationBar`, so it *reserves* its height rather than floating
/// over the body: nothing can hide behind it, and the reason to include it is fidelity —
/// without it a capture shows content occupying space the bar owns, and the screen looks
/// taller than it is.
///
/// `ProviderScope` because `QAppShell` is a `ConsumerWidget`. It is added only when the
/// shell is asked for, so no existing test gains a scope it did not have.
Widget _withShell(String? location, Widget page) => location == null
    ? page
    : ProviderScope(child: QAppShell(location: location, child: page));

/// How much page chrome the harness puts around the widget under test.
enum PumpChrome {
  /// A `Scaffold` and a scrolling body — right for a component, which does not own its
  /// own page structure.
  component,

  /// A `Scaffold` and nothing else — for a layout that owns its own scrolling, such as
  /// `QFormLayout`, which pins an action below a scroll view.
  bare,

  /// Nothing. The widget **is** the page, `Scaffold` and all.
  ///
  /// This is what a screen ticket needs: `builder: (context) => const WelcomeScreen()`
  /// where the screen is already a `Scaffold`. Wrapping it in another one nests two
  /// scaffolds and two scroll views, which overflows before the screen is even at fault.
  page,
}

Future<void> pumpComponent(
  WidgetTester tester,
  Widget child, {
  PumpChrome chrome = PumpChrome.component,
  double textScale = 1.0,
  Size surfaceSize = kSmallestSupportedScreen,
  ThemeData? theme,
  Locale locale = AppLocale.english,
  bool boldText = false,
  bool highContrast = false,
  String? shellLocation,
}) async {
  await tester.binding.setSurfaceSize(surfaceSize);
  addTearDown(() => tester.binding.setSurfaceSize(null));

  await tester.pumpWidget(
    MaterialApp(
      theme: theme ?? AppTheme.light(),
      // The LOC-1 delegates are always installed, so a component under test resolves its
      // strings exactly as it will in the app. `locale` lets the AC-A-13 pseudo-locale
      // pass render the same tree under the longest-string sample.
      locale: locale,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: MediaQuery(
        data: MediaQueryData(
          size: surfaceSize,
          textScaler: TextScaler.linear(textScale),
          // SF-09's two OS settings. Off by default; the harness turns them on for its
          // own pass, and a component test can set either directly.
          boldText: boldText,
          highContrast: highContrast,
          // A snapshot is a still. Without this, any screen carrying a Lottie pose
          // renders a different frame each run — every golden on a mascot screen becomes
          // flaky, and `pumpAndSettle` never returns because the animation never ends.
          // It also means the harness exercises the Reduce Motion path, which is the one
          // SF-09 actually requires to be correct.
          disableAnimations: true,
        ),
        child: RepaintBoundary(
          key: kViewportBoundaryKey,
          child: _withShell(shellLocation, switch (chrome) {
            PumpChrome.component => Scaffold(
              body: SafeArea(
                child: SingleChildScrollView(
                  padding: AppLayout.pagePadding,
                  child: child,
                ),
              ),
            ),
            PumpChrome.bare => Scaffold(body: child),
            PumpChrome.page => child,
          }),
        ),
      ),
    ),
  );
  // Deliberately not `pumpAndSettle`: the gallery includes a control in its busy state,
  // and a CircularProgressIndicator never settles. Two frames plus the longest motion
  // token is enough for every entrance animation the library defines (DES-29 caps motion
  // at 300 ms), and it terminates.
  await tester.pump();
  await tester.pump(AppMotion.slow);
}
