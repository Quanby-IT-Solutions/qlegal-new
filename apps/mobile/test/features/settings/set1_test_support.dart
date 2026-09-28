import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

class Set1TestHarness {
  Set1TestHarness(this.preferences);

  final SharedPreferences preferences;

  static Future<Set1TestHarness> create() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    return Set1TestHarness(await SharedPreferences.getInstance());
  }

  Widget wrap(Widget child, {String key = 'k'}) => ProviderScope(
    overrides: [sharedPreferencesProvider.overrideWithValue(preferences)],
    child: MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(key: ValueKey<String>(key), body: child),
    ),
  );

  Widget settings({
    bool isVerified = true,
    bool haptic = true,
    bool sound = true,
    String? accountName,
    VoidCallback? onLanguage,
    VoidCallback? onNotifications,
    VoidCallback? onPrivacy,
    VoidCallback? onLegal,
    VoidCallback? onContact,
    VoidCallback? onSignOut,
    ValueChanged<bool>? onHaptic,
    VoidCallback? onBack,
    VoidCallback? onAppearance,
  }) => wrap(
    SettingsScreen(
      releaseVersion: '1.0.0',
      releaseBuild: '42',
      isVerified: isVerified,
      onBack: onBack ?? () {},
      onAppearance: onAppearance ?? () {},
      accountName: accountName,
      onLanguage: onLanguage ?? () {},
      onNotifications: onNotifications ?? () {},
      onPrivacy: onPrivacy ?? () {},
      onLegal: onLegal ?? () {},
      onContact: onContact ?? () {},
      onSignOut: onSignOut ?? () {},
      onVerifyIdentity: () {},
      hapticEnabled: haptic,
      soundEnabled: sound,
      onHapticChanged: onHaptic ?? (bool _) {},
      onSoundChanged: (bool _) {},
    ),
    key: '$isVerified-$haptic-$sound-$accountName',
  );
}
