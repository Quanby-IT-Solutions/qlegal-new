import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_screen.dart';

/// "Your email": after a submit, a refusal goes away once its field is put right.
///
/// stg-qlegal-docusign, 2026-11-02: the email field's Next key submits the form, so it
/// flagged the still-empty password. The password was then typed, every rule ticked, and
/// "Please choose a password." stayed red, because the messages were frozen at the submit.
void main() {
  Future<void> pump(WidgetTester tester) async {
    final AnalyticsService analytics = AnalyticsService(
      sink: RecordingAnalyticsSink(),
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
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
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'a password typed after the submit clears "Please choose a password."',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pump(tester);
      final Finder fields = find.byType(TextField);

      await tester.enterText(fields.at(0), 'maria@example.com');
      await tester.testTextInput.receiveAction(TextInputAction.next);
      await tester.pumpAndSettle();
      expect(find.text(l10n.onbPasswordRequired), findsOneWidget);

      await tester.enterText(fields.at(1), 'A-long-password-1');
      await tester.pumpAndSettle();
      expect(find.text(l10n.onbPasswordRequired), findsNothing);
      expect(
        find.text(l10n.onbPasswordMismatch),
        findsNothing,
        reason: 'the confirm box has not been reached yet',
      );

      await tester.enterText(fields.at(2), 'A-long-password-2');
      await tester.pumpAndSettle();
      expect(find.text(l10n.onbPasswordMismatch), findsOneWidget);
      await tester.enterText(fields.at(2), 'A-long-password-1');
      await tester.pumpAndSettle();
      expect(find.text(l10n.onbPasswordMismatch), findsNothing);
    },
  );

  testWidgets('an address put right after the submit clears its refusal', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await pump(tester);
    final Finder primary = find.byKey(const Key('your-email-primary'));
    await tester.ensureVisible(primary);
    await tester.pumpAndSettle();
    await tester.tap(primary);
    await tester.pumpAndSettle();
    expect(find.text(l10n.onbEmailErrorEmpty), findsOneWidget);

    await tester.enterText(find.byType(TextField).at(0), 'maria@example.com');
    await tester.pumpAndSettle();
    expect(find.text(l10n.onbEmailErrorEmpty), findsNothing);
  });

  testWidgets(
    'Continue with a valid password and an empty confirm box flags it',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pump(tester);
      final Finder fields = find.byType(TextField);
      await tester.enterText(fields.at(0), 'maria@example.com');
      await tester.enterText(fields.at(1), 'A-long-password-1');
      final Finder primary = find.byKey(const Key('your-email-primary'));
      await tester.ensureVisible(primary);
      await tester.pumpAndSettle();
      await tester.tap(primary);
      await tester.pumpAndSettle();
      expect(find.text(l10n.onbPasswordMismatch), findsOneWidget);
    },
  );
}
