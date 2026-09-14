import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_screen.dart';

Widget _screen() {
  final AnalyticsService analytics = AnalyticsService(
    sink: RecordingAnalyticsSink(),
    consent: AnalyticsConsent.unknown,
    releaseTag: const ReleaseTag(
      version: '1.0.0',
      build: '1',
      environment: 'test',
    ),
  );
  return MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: YourEmailScreen(
        onSubmit: (_, _) async => const EmailSubmission.accepted(),
        onBack: () {},
        onAdvance: () {},
        onSignInWith: (_) {},
      ),
    ),
  );
}

void main() {
  testWidgets('password reveal lives inside the field and toggles accessibly', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(_screen());
    await tester.pumpAndSettle();

    final BuildContext context = tester.element(
      find.byKey(const Key('your-email-last-content')),
    );
    final AppL10n l10n = context.l10n;
    final Finder passwordField = find.descendant(
      of: find.byKey(const Key('your-email-last-content')),
      matching: find.byType(TextField),
    );
    final Finder reveal = find.descendant(
      of: passwordField,
      matching: find.byTooltip(l10n.onbPasswordShow),
    );

    expect(reveal, findsOneWidget);
    expect(find.text(l10n.onbPasswordShow), findsNothing);
    final Rect fieldRect = tester.getRect(passwordField);
    final Rect revealRect = tester.getRect(reveal);
    expect(revealRect.left, greaterThanOrEqualTo(fieldRect.left));
    expect(revealRect.top, greaterThanOrEqualTo(fieldRect.top));
    expect(revealRect.right, lessThanOrEqualTo(fieldRect.right));
    expect(revealRect.bottom, lessThanOrEqualTo(fieldRect.bottom));
    expect(revealRect.width, greaterThanOrEqualTo(48));
    expect(revealRect.height, greaterThanOrEqualTo(48));
    expect(find.bySemanticsLabel(l10n.onbPasswordShow), findsOneWidget);

    await tester.tap(passwordField);
    tester.testTextInput.enterText('correcthorse');
    await tester.pump();
    expect(
      tester.getSemantics(passwordField).flagsCollection.isObscured,
      isTrue,
    );

    await tester.tap(reveal);
    await tester.pump();
    final Finder hide = find.byTooltip(l10n.onbPasswordHide);
    expect(hide, findsOneWidget);
    expect(find.bySemanticsLabel(l10n.onbPasswordHide), findsOneWidget);
    expect(
      tester.getSemantics(passwordField).flagsCollection.isObscured,
      isFalse,
    );
    expect(tester.getSemantics(passwordField).value, 'correcthorse');
    semantics.dispose();
  });
}
