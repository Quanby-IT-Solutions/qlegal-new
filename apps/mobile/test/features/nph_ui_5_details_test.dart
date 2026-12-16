import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/presentation/widgets/notification_pre_prompt.dart';
import 'package:mobile/features/onboarding/presentation/screens/camera_permission_screens.dart';
import 'package:mobile/features/onboarding/presentation/widgets/verify_email_content.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../support/evidence.dart';

/// `NPH-UI-5` — the small details from Miguel's full walk-through on 2026-09-25.
void main() {
  Widget app(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: AnalyticsService(
        sink: RecordingAnalyticsSink(),
        consent: AnalyticsConsent.unknown,
        releaseTag: const ReleaseTag(
          version: '1.0.0',
          build: '1',
          environment: 'test',
        ),
      ),
      child: child,
    ),
  );

  testWidgets('the permission prompt names its reason above the title', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      app(
        Scaffold(
          body: SingleChildScrollView(
            child: NotificationPrePrompt(
              moment: PermissionMoment.notificationCentreOpened,
              onAllow: () {},
              onDecline: () {},
            ),
          ),
        ),
      ),
    );
    await tester.pump();

    final double reason = tester.getRect(find.text('Your documents')).top;
    final double title = tester
        .getRect(find.text('Shall we let you know?'))
        .top;
    expect(
      reason,
      lessThan(title),
      reason: 'under the sentence it read as a stray leftover',
    );
  });

  for (final (String name, Widget screen) in <(String, Widget)>[
    (
      'before the permission request',
      CameraPrePermissionScreen(onRequest: () {}, onBack: () {}),
    ),
    (
      'after a denial',
      CameraDeniedScreen(onOpenSettings: () async {}, onBack: () {}),
    ),
  ]) {
    testWidgets('the camera screen $name closes with the seal band', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app(screen));
      await tester.pump();
      expect(find.byType(QTrustFooter), findsOneWidget);
    });
  }

  testWidgets('while resend waits, "Change email" stays on the same line', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(375, 1400));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    // The real typeface, not the test font: in the test font every glyph is a square as
    // wide as the text is tall, so no pair of buttons fits on any phone-width line.
    final String? family = await ensureEvidenceFonts(tester);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(fontFamily: family),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: VerifyEmailContent(
            data: const VerifyEmailContentData(
              email: 'lola@example.ph',
              codeError: null,
              isExpired: false,
              isBusy: false,
              resendWait: Duration(seconds: 42),
            ),
            actions: VerifyEmailActions(
              onBack: () {},
              onChangeEmail: () {},
              onOpenEmailApp: () {},
              onResend: null,
              onSubmit: () {},
            ),
            controller: TextEditingController(),
            focusNode: FocusNode(),
          ),
        ),
      ),
    );
    await tester.pump();

    expect(
      tester.getTopLeft(find.text('Change email')).dy,
      tester.getTopLeft(find.text('Resend email')).dy,
    );
  });
}
