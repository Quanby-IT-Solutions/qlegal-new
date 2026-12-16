import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/features/onboarding/presentation/screens/sign_up_screen.dart';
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
    // VD-29: the floating pill is removed from every page, so nothing can sit under it.
    if (find.byIcon(Icons.support_agent).evaluate().isEmpty) return <Rect>[];

    final Rect affordance = tester.getRect(
      find
          .ancestor(
            of: find.byIcon(Icons.support_agent),
            matching: find.byType(Material),
          )
          .first,
    );

    /// What of [box] the user can actually see, not what it was laid out as.
    ///
    /// **Clipped to its viewport.** A control part-way off the bottom of a scroll view has
    /// a layout rectangle that continues past the edge, and measuring that reports a
    /// control "under" an affordance that is in fact painted below the clip and reachable
    /// nowhere near it. The question WN-097 asks is what the user can touch.
    Rect visible(RenderBox box) {
      final Rect laidOut = box.localToGlobal(Offset.zero) & box.size;
      final RenderObject? viewport = RenderAbstractViewport.maybeOf(box);
      if (viewport is! RenderBox) return laidOut;
      return laidOut.intersect(
        viewport.localToGlobal(Offset.zero) & viewport.size,
      );
    }

    return <Rect>[
      for (final Element e in find.byType(InkWell).hitTestable().evaluate())
        if (visible(e.renderObject! as RenderBox) case final Rect r
            when !r.isEmpty && r.overlaps(affordance) && r != affordance)
          r,
    ];
  }

  group('WN104-T01 — inside the shell, help is a tab and the pill is not drawn', () {
    testWidgets('no floating affordance where the navigation bar carries Help', (
      WidgetTester tester,
    ) async {
      // SF-27 wants help on every screen and SF-28 forbids hiding it. A permanent
      // destination in the navigation bar satisfies both, which is why AC-F-06 already
      // describes a tabbed route as covered by the shell. Drawing the pill as well put a
      // second help control on top of the first — measured at (166,603)-(359,651), across
      // a bar spanning (0,524)-(375,667).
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

      expect(find.byIcon(Icons.support_agent), findsNothing);
      // Help is still reachable, which is the whole basis for not drawing the pill.
      expect(find.byType(QClientNavBar), findsOneWidget);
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

    testWidgets('sign-up, which also lays itself out', (
      WidgetTester tester,
    ) async {
      expect(
        await covered(
          tester,
          SignUpScreen(
            onSubmit: (RegistrationDetails _, String _) async =>
                const EmailSubmission.accepted(),
            onAdvance: () {},
            onSignInWith: (String _) {},
            onLogin: () {},
            onGoogle: () {},
            onOpenTerms: () {},
            onOpenPrivacy: () {},
          ),
        ),
        isEmpty,
      );
    });
  });
}
