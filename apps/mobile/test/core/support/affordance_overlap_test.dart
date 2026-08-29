import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/features/onboarding/presentation/screens/choose_option_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// `WN-097` — FND-4's affordance covered the controls beneath it.
///
/// SF-27 puts a support affordance on every screen and SF-28 forbids hiding it, so it floats
/// above the route — which is right on a scrolling screen and wrong the moment a control
/// sits under it. `reservedGutter` existed for exactly this and only `QFormLayout` consumed
/// it, leaving the twenty-two screens that lay themselves out uncovered.
void main() {
  /// Every control the user can actually reach that the affordance sits on top of.
  ///
  /// **Hit-testable only.** A plain `find.byType` also returns controls scrolled below the
  /// fold, whose layout rectangles are real but invisible — measuring those reports overlaps
  /// nobody can experience, and hides whether the ones that matter were fixed.
  Future<List<Rect>> covered(WidgetTester tester, Widget home) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) =>
              SupportScope(child: child!),
          home: home,
        ),
      ),
    );
    await tester.pump();

    final Rect affordance = tester.getRect(
      find
          .ancestor(
            of: find.byIcon(Icons.support_agent),
            matching: find.byType(Material),
          )
          .first,
    );

    return <Rect>[
      for (final Element e in find.byType(InkWell).hitTestable().evaluate())
        if ((e.renderObject! as RenderBox).localToGlobal(Offset.zero) &
                (e.renderObject! as RenderBox).size
            case final Rect r when r.overlaps(affordance) && r != affordance)
          r,
    ];
  }

  group('WN098-T01 — the affordance clears NAV-1\'s navigation bar', () {
    testWidgets('it sits above the bar rather than on top of it', (
      WidgetTester tester,
    ) async {
      // The reported case, and the one `WN-097`'s SafeArea reservation could not reach:
      // the bar is a `Scaffold.bottomNavigationBar`, outside the body entirely. Measured
      // before the fix the affordance sat at (166,603)-(359,651) over a bar spanning
      // (0,524)-(375,667) — squarely across two or three tabs.
      await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            builder: (BuildContext context, Widget? child) =>
                SupportScope(child: child!),
            home: const QAppShell(
              location: AppRoutes.home,
              child: SizedBox.expand(),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final Rect affordance = tester.getRect(
        find
            .ancestor(
              of: find.byIcon(Icons.support_agent),
              matching: find.byType(Material),
            )
            .first,
      );
      final Rect bar = tester.getRect(find.byType(QNavBar));

      expect(
        bar.overlaps(affordance),
        isFalse,
        reason: 'the affordance covers the navigation bar',
      );
      // Above it, not merely beside it — a tab bar spans the full width, so clearing it
      // horizontally is not something a wider affordance could rely on.
      expect(affordance.bottom, lessThanOrEqualTo(bar.top));
    });
  });

  group('WN097-T01 — nothing reachable sits under the help affordance', () {
    testWidgets('sign-in, which laid itself out and reserved nothing', (
      WidgetTester tester,
    ) async {
      // The reported case: the "Sign Up" row sat under a pill 193pt wide, so the control
      // was visible, looked tappable, and was not.
      expect(await covered(tester, const LoginScreen()), isEmpty);
    });

    testWidgets('Annex A screen 3, which also lays itself out', (
      WidgetTester tester,
    ) async {
      expect(
        await covered(
          tester,
          ChooseOptionScreen(onChoose: (_) {}, onBack: () {}),
        ),
        isEmpty,
      );
    });
  });
}
