import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_name_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// MQA-1 F2 — the Google button's accessible name contains its visible label.
///
/// Google's artwork reads "Sign in with Google" and is excluded from semantics, so the
/// supplied `semanticLabel` is the only name a screen-reader or voice-control user gets.
/// WCAG 2.5.3 (Label in Name) needs it to contain the visible words; the two callers used
/// to say "Continue with Google".
void main() {
  const String visibleLabel = 'Sign in with Google';

  testWidgets('the sign-up screen names the button as the artwork reads', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(390, 2600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final SemanticsHandle handle = tester.ensureSemantics();
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: YourNameScreen(
          onContinue: (String _, String _, String _, String _) {},
          onBack: () {},
          onUseGoogle: () {},
        ),
      ),
    );
    await tester.pump();

    expect(
      tester.getSemantics(find.byType(GoogleSignInButton)).label,
      visibleLabel,
    );
    handle.dispose();
  });

  testWidgets('the sign-in screen uses the same wording', (
    WidgetTester tester,
  ) async {
    // The sign-in form draws its button only in a build compiled with a Google client id
    // (`AppConfig.isGoogleSignInConfigured`, a compile-time define), which a test cannot
    // switch on. The label it passes is `l10n.signInWithGoogle`, so that string is the
    // thing to pin.
    late AppL10n l10n;
    await tester.pumpWidget(
      MaterialApp(
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Builder(
          builder: (BuildContext context) {
            l10n = context.l10n;
            return const SizedBox();
          },
        ),
      ),
    );
    expect(l10n.signInWithGoogle, visibleLabel);
    expect(l10n.onbUseGoogleAction, visibleLabel);
  });
}
