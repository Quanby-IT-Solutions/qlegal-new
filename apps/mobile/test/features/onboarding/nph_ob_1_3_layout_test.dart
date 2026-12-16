import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/presentation/screens/how_it_works_screen.dart';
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
}
