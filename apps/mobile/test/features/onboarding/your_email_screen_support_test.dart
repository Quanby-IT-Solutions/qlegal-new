import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The pieces `your_email_screen_support.dart` draws for [YourEmailScreen]: the header with
/// its step dots, the password reveal control, the live password rules card and the
/// already-registered card. They are private to the screen, so they are exercised through it.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  Future<void> pump(
    WidgetTester tester, {
    Future<EmailSubmission> Function(String, String)? onSubmit,
    ValueChanged<String>? onSignInWith,
    VoidCallback? onBack,
  }) async {
    await tester.binding.setSurfaceSize(const Size(402, 2600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: AnalyticsScope(
          service: AnalyticsService.disabled(),
          child: YourEmailScreen(
            onSubmit:
                onSubmit ??
                (String _, String _) async => const EmailSubmission.accepted(),
            onAdvance: () {},
            onSignInWith: onSignInWith ?? (String _) {},
            onBack: onBack ?? () {},
          ),
        ),
      ),
    );
    await tester.pump();
  }

  testWidgets('the header counts step 2 of 4 and Back leaves the screen', (
    WidgetTester tester,
  ) async {
    bool left = false;
    await pump(tester, onBack: () => left = true);

    final QStepDots dots = tester.widget(find.byType(QStepDots));
    expect(dots.currentStep, 2);
    expect(dots.totalSteps, 4);
    expect(dots.label, l10n.onbAccountPhase(2, 4));

    await tester.tap(find.byType(QBackControl));
    await tester.pump();
    expect(left, isTrue);
  });

  testWidgets('the reveal control flips between show and hide', (
    WidgetTester tester,
  ) async {
    await pump(tester);

    final Finder show = find.byTooltip(l10n.onbPasswordShow);
    expect(show, findsNWidgets(2), reason: 'password and confirmation');
    expect(find.byIcon(Icons.visibility_off), findsNWidgets(2));

    await tester.tap(show.first);
    await tester.pump();

    expect(find.byTooltip(l10n.onbPasswordHide), findsOneWidget);
    expect(find.byTooltip(l10n.onbPasswordShow), findsOneWidget);
    expect(find.byIcon(Icons.visibility), findsOneWidget);
  });

  testWidgets(
    'the rules card lists all five server rules and flips each as the '
    'user types (MQA-1 F3)',
    (WidgetTester tester) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      await pump(tester);
      final String length = l10n.onbPasswordRuleLength(6);
      final List<String> labels = <String>[
        'At least 6 characters',
        'At least one number',
        'At least one symbol (e.g. ! @ # \$)',
        'One uppercase letter',
        'One lowercase letter',
      ];

      expect(length, labels.first);
      expect(find.text(l10n.onbPasswordRulesTitle), findsOneWidget);
      for (final String label in labels) {
        expect(
          find.descendant(of: find.byType(QCard), matching: find.text(label)),
          findsOneWidget,
          reason: label,
        );
      }
      expect(find.text(l10n.onbPasswordRuleMatch), findsOneWidget);
      expect(find.byIcon(Icons.circle_outlined), findsNWidgets(6));
      expect(
        find.bySemanticsLabel(l10n.onbPasswordRuleUnmetSpoken(length)),
        findsOneWidget,
      );

      Future<void> type(String value) async {
        await tester.enterText(find.byType(TextField).at(1), value);
        await tester.pump();
      }

      // Each step adds exactly one row to the done column.
      await type('abc');
      expect(find.byIcon(Icons.check_circle), findsNWidgets(1)); // lowercase
      await type('abcA');
      expect(find.byIcon(Icons.check_circle), findsNWidgets(2)); // + uppercase
      await type('abcA1');
      expect(find.byIcon(Icons.check_circle), findsNWidgets(3)); // + number
      await type('abcA1!');
      // + symbol and + six characters. Not yet the same in both boxes.
      expect(find.byIcon(Icons.check_circle), findsNWidgets(5));
      expect(find.byIcon(Icons.circle_outlined), findsOneWidget);
      expect(
        find.bySemanticsLabel(l10n.onbPasswordRuleMetSpoken(length)),
        findsOneWidget,
      );

      // A space is not a symbol, as on the server.
      await type('abcA1 ');
      expect(
        find.bySemanticsLabel(
          l10n.onbPasswordRuleUnmetSpoken(l10n.onbPasswordRuleSymbol),
        ),
        findsOneWidget,
      );

      await type('abcA1!');
      await tester.enterText(find.byType(TextField).at(2), 'abcA1!');
      await tester.pump();
      expect(find.byIcon(Icons.check_circle), findsNWidgets(6));
      expect(find.byIcon(Icons.circle_outlined), findsNothing);
      semantics.dispose();
    },
  );

  testWidgets('Continue holds while a rule is unmet and says so beside the '
      'field', (WidgetTester tester) async {
    bool submitted = false;
    await pump(
      tester,
      onSubmit: (String _, String _) async {
        submitted = true;
        return const EmailSubmission.accepted();
      },
    );
    await tester.enterText(find.byType(TextField).first, 'juan@example.ph');
    // Eight characters, which the phone used to accept: no capital, number or symbol.
    await tester.enterText(find.byType(TextField).at(1), 'abcdefgh');
    await tester.enterText(find.byType(TextField).at(2), 'abcdefgh');
    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();

    expect(submitted, isFalse);
    expect(find.text(l10n.onbPasswordRulesUnmet), findsOneWidget);
  });

  testWidgets('a registered address shows the card, and Sign in instead '
      'carries it', (WidgetTester tester) async {
    String? signInWith;
    await pump(
      tester,
      onSubmit: (String email, String _) async =>
          EmailSubmission.alreadyRegistered(email),
      onSignInWith: (String email) => signInWith = email,
    );

    await tester.enterText(find.byType(TextField).first, 'juan@example.ph');
    await tester.enterText(find.byType(TextField).at(1), 'Correct-horse1');
    await tester.enterText(find.byType(TextField).at(2), 'Correct-horse1');
    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();

    expect(find.text(l10n.onbEmailAlreadyRegisteredTitle), findsOneWidget);
    expect(find.text(l10n.onbEmailAlreadyRegisteredBody), findsOneWidget);
    expect(find.byType(QReadableWidth), findsWidgets);

    await tester.ensureVisible(find.text(l10n.onbEmailSignInInstead));
    await tester.tap(find.text(l10n.onbEmailSignInInstead));
    await tester.pump();
    expect(signInWith, 'juan@example.ph');
  });
}
