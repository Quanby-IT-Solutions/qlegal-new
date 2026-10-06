import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/widgets/notification_pre_prompt.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';

import '../../support/evidence.dart';

/// NTF-16 — the preferences screen has its own words, and the override switch a label.
void main() {
  String? evidenceFamily;
  const Key captureKey = Key('ntf16-capture');
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  Future<void> pumpScreen(
    WidgetTester tester, {
    double scale = 1,
    NotificationCategory? prePrompt,
  }) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      RepaintBoundary(
        key: captureKey,
        child: MaterialApp(
          debugShowCheckedModeBanner: false,
          theme: AppTheme.light(fontFamily: evidenceFamily),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: TextScaler.linear(scale)),
            child: child!,
          ),
          home: Scaffold(
            body: NotificationPreferencesScreen(
              preferences: const NotificationPreferences(
                quietHours: QuietHours.nightly,
              ),
              onCategoryChanged: (NotificationCategory _, bool _) {},
              onQuietHoursChanged: (QuietHours? _) {},
              onOverrideChanged: (bool _) {},
              onBack: () {},
              prePromptCategory: prePrompt,
              onAllowNotifications: () {},
              onDeclineNotifications: () {},
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'NTF16-T01 the override row is a short label plus its sentence, in one toggled node',
    (WidgetTester tester) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      for (final double scale in <double>[1, 3.1]) {
        await pumpScreen(tester, scale: scale);
        final String spoken = QSemantics.spoken(<String>[
          l10n.notQuietHoursOverrideLabel,
          l10n.notQuietHoursOverride,
        ]);
        final Finder node = find.bySemanticsLabel(spoken);
        expect(node, findsOneWidget, reason: 'at ${scale * 100}%');
        expect(
          tester.getSemantics(node),
          isSemantics(
            label: spoken,
            hasToggledState: true,
            isToggled: true,
            hasTapAction: true,
          ),
        );
        // The label is short; the sentence is no longer a switch title.
        expect(find.text(l10n.notQuietHoursOverrideLabel), findsOneWidget);
        expect(tester.takeException(), isNull);
      }
      semantics.dispose();
    },
  );

  testWidgets(
    'NTF16-T02 the pre-prompt body appears only inside the pre-prompt',
    (WidgetTester tester) async {
      await pumpScreen(tester);
      expect(find.text(l10n.notPrePromptBody), findsNothing);
      expect(find.text(l10n.setNotificationsIntro), findsOneWidget);
      await captureEvidence(
        tester,
        captureKey,
        'ntf-16/01-ac1-own-intro-says-in-app-only@100',
      );

      await pumpScreen(tester, prePrompt: NotificationCategory.session);
      expect(
        find.descendant(
          of: find.byType(NotificationPrePrompt),
          matching: find.text(l10n.notPrePromptBody),
        ),
        findsOneWidget,
      );
      expect(find.text(l10n.notPrePromptBody), findsOneWidget);
    },
  );

  testWidgets('NTF-16 evidence: the override row, 100% and 310%', (
    WidgetTester tester,
  ) async {
    for (final double scale in <double>[1, 3.1]) {
      await pumpScreen(tester, scale: scale);
      await tester.ensureVisible(
        find.byKey(const Key('notification-quiet-hours-override-group')),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await captureEvidence(
        tester,
        captureKey,
        'ntf-16/0${scale == 1 ? 2 : 3}-ac2-override-label-and-sentence'
        '@${(scale * 100).round()}',
      );
    }
  });
}
