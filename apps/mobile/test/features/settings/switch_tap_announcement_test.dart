import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';

/// NTF-19 row 24, finding A — a switch toggled through the screen reader must send the
/// tap event that Android turns into TYPE_VIEW_CLICKED, which is what makes TalkBack
/// read the new state. A stock Switch sends it from its own tap handler
/// (`ToggleableStateMixin._handleTap`); a hand-built `Semantics(onTap:)` that calls
/// `onChanged` directly sends nothing, and TalkBack stayed silent on the device.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  Future<void> pumpScreen(
    WidgetTester tester,
    double scale,
    ValueChanged<bool> onOverride,
  ) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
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
            onOverrideChanged: onOverride,
            onBack: () {},
            onAllowNotifications: () {},
            onDeclineNotifications: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  // 1x draws CompactSettingsSwitch; 3.1x draws the stacked SwitchListTile path.
  for (final double scale in <double>[1, 3.1]) {
    testWidgets('at ${scale}x a screen-reader toggle sends the tap event', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      final List<String> sent = <String>[];
      tester.binding.defaultBinaryMessenger
          .setMockDecodedMessageHandler<dynamic>(SystemChannels.accessibility, (
            dynamic message,
          ) async {
            sent.add((message as Map<Object?, Object?>)['type']! as String);
            return null;
          });
      addTearDown(
        () => tester.binding.defaultBinaryMessenger
            .setMockDecodedMessageHandler<dynamic>(
              SystemChannels.accessibility,
              null,
            ),
      );

      bool? toggledTo;
      await pumpScreen(tester, scale, (bool on) => toggledTo = on);

      final String spoken = QSemantics.spoken(<String>[
        l10n.notQuietHoursOverrideLabel,
        l10n.notQuietHoursOverride,
      ]);
      // Exactly one toggled node, so TalkBack has one thing to focus and read.
      expect(find.bySemanticsLabel(spoken), findsOneWidget);

      sent.clear();
      tester.semantics.tap(find.semantics.byLabel(spoken));
      await tester.pumpAndSettle();

      expect(toggledTo, isFalse, reason: 'the override starts on');
      expect(sent, contains('tap'));
      semantics.dispose();
    });
  }
}
