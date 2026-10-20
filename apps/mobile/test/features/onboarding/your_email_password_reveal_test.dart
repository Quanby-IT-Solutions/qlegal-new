import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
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
    // **Scoped to this field.** Annex A screen 5 now asks for the password twice, so a
    // bare label finder matches the confirmation's control as well as this one.
    final Finder revealSemantics = find.descendant(
      of: passwordField,
      matching: find.bySemanticsLabel(l10n.onbPasswordShow),
    );
    expect(revealSemantics, findsOneWidget);
    final SemanticsFinder revealSemanticsNode = find.semantics.byLabel(
      l10n.onbPasswordShow,
    );
    final SemanticsNode revealNode = revealSemanticsNode.evaluate().first;
    expect(
      revealNode.getSemanticsData().hasAction(SemanticsAction.tap),
      isTrue,
    );

    await tester.tap(passwordField);
    tester.testTextInput.enterText('Correct-horse1');
    await tester.pump();
    expect(
      tester.getSemantics(passwordField).flagsCollection.isObscured,
      isTrue,
    );

    // Dispatched to the node this test resolved, not by label: the confirmation field
    // carries a control with the same label, and `semantics.tap` refuses two matches.
    // ignore: deprecated_member_use
    tester.binding.pipelineOwner.semanticsOwner!.performAction(
      revealNode.id,
      SemanticsAction.tap,
    );
    await tester.pump();
    final Finder hide = find.descendant(
      of: passwordField,
      matching: find.byTooltip(l10n.onbPasswordHide),
    );
    expect(hide, findsOneWidget);
    final Finder hideSemantics = find.descendant(
      of: passwordField,
      matching: find.bySemanticsLabel(l10n.onbPasswordHide),
    );
    expect(hideSemantics, findsOneWidget);
    expect(
      tester
          .getSemantics(hideSemantics)
          .getSemanticsData()
          .hasAction(SemanticsAction.tap),
      isTrue,
    );
    expect(
      tester.getSemantics(passwordField).flagsCollection.isObscured,
      isFalse,
    );
    expect(tester.getSemantics(passwordField).value, 'Correct-horse1');
    semantics.dispose();
  });
}
