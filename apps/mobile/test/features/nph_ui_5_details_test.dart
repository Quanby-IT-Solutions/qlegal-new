import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/presentation/widgets/notification_pre_prompt.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/presentation/screens/camera_permission_screens.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_screen.dart';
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

  testWidgets(
    'a valid password is confirmed once on screen, and still announced',
    (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 2600));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final List<String> announced = <String>[];
      tester.binding.defaultBinaryMessenger.setMockDecodedMessageHandler<
        dynamic
      >(SystemChannels.accessibility, (dynamic message) async {
        final Map<dynamic, dynamic> data =
            (message as Map<dynamic, dynamic>)['data'] as Map<dynamic, dynamic>;
        announced.add(data['message'] as String? ?? '');
      });
      addTearDown(
        () => tester.binding.defaultBinaryMessenger
            .setMockDecodedMessageHandler<dynamic>(
              SystemChannels.accessibility,
              null,
            ),
      );
      await tester.pumpWidget(
        app(
          YourEmailScreen(
            onSubmit: (String _, String _) async =>
                const EmailSubmission.accepted(),
            onBack: () {},
            onAdvance: () {},
            onSignInWith: (String _) {},
          ),
        ),
      );
      await tester.enterText(find.byType(TextField).at(0), 'lola@example.ph');
      await tester.enterText(find.byType(TextField).at(1), 'Correct-horse1');
      await tester.enterText(find.byType(TextField).at(2), 'Correct-horse1');
      await tester.pump();

      expect(
        find.text('Your account details are valid!'),
        findsNothing,
        reason: 'the ticked rules already say it',
      );
      expect(
        announced.where(
          (String m) => m.startsWith('Your account details are valid!'),
        ),
        hasLength(1),
        reason:
            'a screen-reader user has no ticks to see; said once, not per keystroke',
      );
    },
  );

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
