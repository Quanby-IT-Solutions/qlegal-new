import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/shell/q_error_view.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_screen.dart';

/// A refused sign-up on "Your email" (found 2026-10-07 on the merged backend, where
/// `POST /auth/sign-up/email` answered 422 "Failed to create user").
///
/// Every failure kind that recovers by "an alternative" (offline, validation, conflict,
/// not-found, unauthorized) reached a `QErrorView` with no alternative: SF-26's assertion
/// in debug, a null label force-unwrapped in release. The alternative is sign-in, the
/// screen's other door; Try again stays.
void main() {
  Future<List<String>> submitRefused(
    WidgetTester tester,
    FailureKind kind,
  ) async {
    final List<String> signedInWith = <String>[];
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
            onSubmit: (_, _) async =>
                EmailSubmissionFailed(FailureMapper.of(kind)),
            onBack: () {},
            onAdvance: () {},
            onSignInWith: signedInWith.add,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final Finder fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'maria@example.com');
    await tester.enterText(fields.at(1), 'A-long-password-1');
    await tester.enterText(fields.at(2), 'A-long-password-1');
    final Finder primary = find.byKey(const Key('your-email-primary'));
    await tester.ensureVisible(primary);
    await tester.pumpAndSettle();
    await tester.tap(primary);
    await tester.pumpAndSettle();
    return signedInWith;
  }

  for (final FailureKind kind in <FailureKind>[
    FailureKind.validation,
    FailureKind.offline,
    FailureKind.conflict,
  ]) {
    testWidgets('a refused sign-up (${kind.name}) offers Sign in and Try '
        'again, without failing', (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final List<String> signedInWith = await submitRefused(tester, kind);

      expect(tester.takeException(), isNull);
      final Finder panel = find.byType(QErrorView);
      expect(panel, findsOneWidget);
      final Finder signIn = find.descendant(
        of: panel,
        matching: find.text(l10n.onbWelcomeSignInAction),
      );
      expect(signIn, findsOneWidget);
      expect(
        find.descendant(of: panel, matching: find.text(l10n.shellRetryAction)),
        findsOneWidget,
      );

      await tester.ensureVisible(signIn);
      await tester.pumpAndSettle();
      await tester.tap(signIn);
      await tester.pump();
      expect(signedInWith, <String>['maria@example.com']);
    });
  }
}
