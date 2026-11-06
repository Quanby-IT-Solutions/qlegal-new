import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/auth/recovery.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/screens/recovery_email_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// MQA-13 finding E, the reset screen: at 200% on a 375-point phone the email field's
/// tile and the security note's tile each took about a third of the width, leaving the
/// note one or two words a line. From 1.5x both tiles are dropped (Miguel, 2026-11-06).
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

  Future<void> pump(WidgetTester tester, double scale) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Builder(
          builder: (BuildContext context) => MediaQuery(
            data: MediaQuery.of(context).copyWith(
              disableAnimations: true,
              textScaler: TextScaler.linear(scale),
            ),
            child: AnalyticsScope(
              service: analytics,
              child: RecoveryEmailScreen(
                onSend: (String _) async => ResetEmailOutcome.sent,
                onBack: () {},
                onTryAnotherWay: () {},
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pump();
  }

  Finder shield() => find.byWidgetPredicate(
    (Widget w) => w is QIcon && w.asset == QIcons.shieldCheck,
  );

  testWidgets('at 100% the security note keeps its tile', (
    WidgetTester tester,
  ) async {
    await pump(tester, 1);
    expect(shield(), findsOneWidget);
  });

  testWidgets('at 200% the security note drops its tile', (
    WidgetTester tester,
  ) async {
    await pump(tester, 2);
    expect(shield(), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
