import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../support/harness.dart';

/// MQA-2 — Settings' last control sat under the help pill.
///
/// Walked on the Android emulator at 375x667 dp, 2026-10-27: scrolled to the end at font
/// scale 2.0, the Get help pill covered Sign out, and at 1.0 the two still touched.
/// Settings opted out of the pill's reserved room (`SafeArea(bottom: false)`) from when it
/// was a tab, where the pill is not drawn; it is a pushed screen now (`WN-159`).
void main() {
  Future<void> pumpAtEnd(WidgetTester tester, double textScale) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    tester.platformDispatcher.textScaleFactorTestValue = textScale;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    SharedPreferences.setMockInitialValues(<String, Object>{});
    final SharedPreferences preferences = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [sharedPreferencesProvider.overrideWithValue(preferences)],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) =>
              SupportScope(child: child!),
          home: Scaffold(
            body: SettingsScreen(
              onOpenProfile: () {},
              releaseVersion: '1.0.0',
              releaseBuild: '1',
              isVerified: true,
              onBack: () {},
              onAppearance: () {},
              onLanguage: () {},
              onNotifications: () {},
              onLegal: () {},
              onContact: () {},
              onSignOut: () {},
              onVerifyIdentity: () {},
              hapticEnabled: true,
              soundEnabled: true,
              onHapticChanged: (bool _) {},
              onSoundChanged: (bool _) {},
            ),
          ),
        ),
      ),
    );
    await tester.pump();
    await tester.fling(
      find.byKey(const Key('settings-screen-scroll')),
      const Offset(0, -20000),
      5000,
    );
    await tester.pumpAndSettle();
  }

  for (final double scale in <double>[1, 2]) {
    testWidgets('scrolled to the end at ${scale * 100}%, Sign out is clear', (
      WidgetTester tester,
    ) async {
      await pumpAtEnd(tester, scale);
      expect(tester.takeException(), isNull);

      final Rect help = tester.getRect(
        find
            .ancestor(
              of: find.byIcon(Icons.support_agent),
              matching: find.byType(Material),
            )
            .first,
      );
      final Rect signOut = tester.getRect(
        find.ancestor(
          of: find.text('Sign out'),
          matching: find.byType(InkWell),
        ),
      );
      expect(
        signOut.overlaps(help),
        isFalse,
        reason: 'Sign out $signOut, pill $help',
      );
    });
  }
}
