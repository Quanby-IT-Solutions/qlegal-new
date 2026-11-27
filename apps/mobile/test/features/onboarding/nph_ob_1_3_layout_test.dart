import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/screens/choose_option_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/how_it_works_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_name_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// `NPH-OB-1`..`NPH-OB-3` — the onboarding screens made calmer for older users, as Miguel
/// chose them on 2026-09-25: one main action per screen, one marker per step, Google once
/// and first, and an already-registered address answered with one message.
void main() {
  late AnalyticsService analytics;

  setUp(() {
    analytics = AnalyticsService(
      sink: RecordingAnalyticsSink(),
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  Future<void> pump(WidgetTester tester, Widget screen) async {
    await tester.binding.setSurfaceSize(const Size(390, 2600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: AnalyticsScope(service: analytics, child: screen),
      ),
    );
    await tester.pump();
  }

  /// Sign in is offered as one line of text, never as a second full-width button.
  void expectSignInAsOneLine(String key) {
    expect(find.byKey(Key(key)), findsOneWidget);
    expect(
      find.descendant(
        of: find.byKey(Key(key)),
        matching: find.text('Already have an account?'),
      ),
      findsOneWidget,
    );
    expect(find.text('Sign in'), findsOneWidget);
  }

  testWidgets(
    'How it works: one marker per step, 16dp apart, sign in as a line',
    (WidgetTester tester) async {
      await pump(
        tester,
        HowItWorksScreen(onContinue: () {}, onBack: () {}, onSignIn: () {}),
      );

      final List<QJourneyRow> rows = tester
          .widgetList<QJourneyRow>(find.byType(QJourneyRow))
          .toList();
      expect(rows, hasLength(4));
      expect(
        rows.map((QJourneyRow row) => row.number),
        everyElement(isNull),
        reason:
            'the icon is the marker; a number beside it said the same thing twice',
      );

      final List<Rect> rects = tester
          .widgetList<QJourneyRow>(find.byType(QJourneyRow))
          .map((QJourneyRow row) => tester.getRect(find.byWidget(row)))
          .toList();
      for (int i = 1; i < rects.length; i++) {
        expect(rects[i].top - rects[i - 1].bottom, AppSpacing.md);
      }
      final Rect action = tester.getRect(
        find.byKey(const Key('how-it-works-primary')),
      );
      expect(action.top - rects.last.bottom, AppSpacing.xl);

      expectSignInAsOneLine('how-it-works-sign-in');
    },
  );

  testWidgets(
    'Choose option: sign in as a line, and a chosen card keeps its tile',
    (WidgetTester tester) async {
      await pump(
        tester,
        ChooseOptionScreen(
          onChoose: (OnboardingIntent _) {},
          onContinue: () {},
          onBack: () {},
          onSignIn: () {},
          selected: OnboardingIntent.notarize,
        ),
      );

      expectSignInAsOneLine('choose-option-sign-in');

      // The first card is chosen. Its fill turns tinted, and the tile inside must not turn
      // the same colour, or it disappears into the card (`NPH-OB-2` AC5).
      final ColorScheme scheme = AppTheme.light().colorScheme;
      final Finder chosen = find.byType(QJourneyRow).first;
      final Iterable<BoxDecoration> boxes = tester
          .widgetList<DecoratedBox>(
            find.descendant(of: chosen, matching: find.byType(DecoratedBox)),
          )
          .map((DecoratedBox box) => box.decoration)
          .whereType<BoxDecoration>();
      // A tappable card paints its fill with `Ink`, so the ripple shows on top of it.
      final Color? card =
          (tester
                      .widget<Ink>(
                        find.descendant(of: chosen, matching: find.byType(Ink)),
                      )
                      .decoration!
                  as BoxDecoration)
              .color;
      final Color? tile = boxes
          .firstWhere(
            (BoxDecoration d) => d.borderRadius == AppRadius.controlAll,
          )
          .color;
      expect(card, scheme.primaryContainer);
      expect(
        tile,
        isNot(card),
        reason: 'a tile the colour of its card vanishes',
      );
    },
  );

  testWidgets('Choose option: choosing a card moves nothing inside it (AC5)', (
    WidgetTester tester,
  ) async {
    Future<Rect> firstIcon(OnboardingIntent? selected) async {
      await pump(
        tester,
        ChooseOptionScreen(
          onChoose: (OnboardingIntent _) {},
          onContinue: () {},
          onBack: () {},
          selected: selected,
        ),
      );
      return tester.getRect(find.byType(QIcon).first);
    }

    final Rect resting = await firstIcon(null);
    final Rect chosen = await firstIcon(OnboardingIntent.notarize);
    expect(
      chosen,
      resting,
      reason:
          'only the border and the fill change; a 2dp border that appeared on '
          'selection used to push the content sideways',
    );
  });

  testWidgets(
    'Your name: Google, then "or", then the ID note, then the fields',
    (WidgetTester tester) async {
      await pump(
        tester,
        YourNameScreen(
          onContinue: (String _, String _, String _, String _) {},
          onBack: () {},
          onSignIn: () {},
          onUseGoogle: () {},
        ),
      );

      final double google = tester.getRect(find.byType(GoogleSignInButton)).top;
      final double or = tester
          .getRect(find.byKey(const Key('your-name-or')))
          .top;
      final double note = tester
          .getRect(find.byKey(const Key('your-name-id-note')))
          .top;
      final double firstField = tester
          .getRect(find.byType(QTextField).first)
          .top;
      expect(google, lessThan(or));
      expect(or, lessThan(note));
      expect(
        note,
        lessThan(firstField),
        reason: 'the rule for what to type is read before typing (AC4)',
      );

      expectSignInAsOneLine('your-name-sign-in');
    },
  );

  testWidgets('Your name: no "or" when the build has no Google client', (
    WidgetTester tester,
  ) async {
    await pump(
      tester,
      YourNameScreen(
        onContinue: (String _, String _, String _, String _) {},
        onBack: () {},
      ),
    );
    expect(find.byType(GoogleSignInButton), findsNothing);
    expect(find.byKey(const Key('your-name-or')), findsNothing);
  });

  group('Your email, already registered: one message, one action (AC7)', () {
    Future<void> submitDuplicate(WidgetTester tester) async {
      await pump(
        tester,
        YourEmailScreen(
          onSubmit: (String email, String _) async =>
              EmailSubmission.alreadyRegistered(email),
          onBack: () {},
          onAdvance: () {},
          onSignInWith: (String _) {},
        ),
      );
      await tester.enterText(find.byType(TextField).at(0), 'lola@example.ph');
      await tester.enterText(find.byType(TextField).at(1), 'Correct-horse1');
      await tester.enterText(find.byType(TextField).at(2), 'Correct-horse1');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
    }

    testWidgets('the form steps aside for the card', (
      WidgetTester tester,
    ) async {
      await submitDuplicate(tester);

      expect(find.text('You already have an account'), findsOneWidget);
      expect(find.text('Sign in instead'), findsOneWidget);
      expect(
        find.byType(TextField),
        findsOneWidget,
        reason: 'only the address stays, so it can be corrected',
      );
      expect(find.text('Continue'), findsNothing);
      expect(find.byKey(const Key('your-email-sign-in')), findsNothing);
    });

    testWidgets('changing the address brings the form back', (
      WidgetTester tester,
    ) async {
      await submitDuplicate(tester);

      await tester.enterText(find.byType(TextField).first, 'lolo@example.ph');
      await tester.pump();

      expect(find.text('You already have an account'), findsNothing);
      expect(find.text('Continue'), findsOneWidget);
      expect(find.byType(TextField), findsNWidgets(3));
    });
  });
}
