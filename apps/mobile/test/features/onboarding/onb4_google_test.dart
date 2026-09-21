import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_name_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// ONB-4 — the Google shortcut past screens 4, 5 and 6.
///
/// A user whose account is on Google has already told Google their name and proved their
/// address. Asking again is asking them to type what the app is about to be handed.
void main() {
  Widget screen({VoidCallback? onUseGoogle, bool busy = false}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: YourNameScreen(
      onContinue: (String _, String _, String _, String _) {},
      onBack: () {},
      onUseGoogle: onUseGoogle,
      isGoogleBusy: busy,
    ),
  );

  group('ONB4-G01 — the offer appears only when it can be taken', () {
    testWidgets('no handler means nothing is drawn', (
      WidgetTester tester,
    ) async {
      // The route passes null when the build has no Google client. An offer that cannot
      // be taken is worse than no offer (`WN-089`), and this is the shape of that gate.
      await tester.pumpWidget(screen());
      await tester.pump();

      // **Found by type, not by text.** The wording lives inside Google's supplied artwork
      // now, so there is no `Text` to match — the label a user hears comes from the widget's
      // `semanticLabel`. See `GoogleSignInButton` for why the button is theirs and not ours.
      expect(find.byType(GoogleSignInButton), findsNothing);
      // The screen still does its own job.
      expect(find.byType(TextField), findsWidgets);
    });

    testWidgets('a handler means the shortcut and its explanation are offered', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(onUseGoogle: () {}));
      await tester.pump();

      expect(find.byType(GoogleSignInButton), findsOneWidget);
      // SF-19: say what will be taken and what is gained, before they commit.
      expect(
        find.text(
          "We'll use your Google name and email, so you can skip these steps.",
        ),
        findsOneWidget,
      );
    });

    test('the test build is unconfigured, which is why the gate matters', () {
      expect(AppConfig.isGoogleSignInConfigured, isFalse);
    });
  });

  group('ONB4-G02 — the shortcut is offered before the work, not after', () {
    testWidgets('it sits above the name fields', (WidgetTester tester) async {
      await tester.pumpWidget(screen(onUseGoogle: () {}));
      await tester.pump();

      // An offer to avoid a form is only useful before the form has been filled in.
      final double shortcut = tester
          .getTopLeft(find.byType(GoogleSignInButton))
          .dy;
      final double firstField = tester
          .getTopLeft(find.byType(TextField).first)
          .dy;
      expect(shortcut, lessThan(firstField));
    });
  });

  group('ONB4-G03 — it reports and disables while in flight', () {
    testWidgets('a busy shortcut cannot be tapped twice', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(onUseGoogle: () {}, busy: true));
      await tester.pump();

      // Two exchanges for one intention is two accounts' worth of confusion, so the
      // control is disabled while in flight — and SF-08 requires a disabled control to
      // say why, which is asserted here because the design system enforces it at build
      // time and a silent regression would be a crash rather than a lapse.
      final GoogleSignInButton button = tester.widget<GoogleSignInButton>(
        find.byType(GoogleSignInButton),
      );
      expect(button.onPressed, isNull);
      // SF-30: a busy control announces what it is doing. `QButton` asserts this; this one
      // is an image and cannot, so the obligation is checked here instead.
      expect(button.isLoading, isTrue);
      expect(button.loadingLabel, isNotNull);
    });
  });
}
