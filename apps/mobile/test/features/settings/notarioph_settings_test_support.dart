import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/settings/domain/data_right.dart';
import 'package:mobile/features/settings/presentation/screens/appearance_screen.dart';
import 'package:mobile/features/settings/presentation/screens/language_screen.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';
import 'package:mobile/features/settings/presentation/screens/privacy_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

const Size referenceViewport = Size(390, 844);
const Size shortPhoneViewport = Size(375, 667);

Future<SharedPreferences> prepareSettingsPreferences() async {
  SharedPreferences.setMockInitialValues(<String, Object>{});
  return SharedPreferences.getInstance();
}

Widget buildSettings({
  required SharedPreferences preferences,
  ValueChanged<bool>? onHapticChanged,
  ValueChanged<bool>? onSoundChanged,
  VoidCallback? onAppearance,
  VoidCallback? onNotifications,
  VoidCallback? onPrivacy,
}) => ProviderScope(
  overrides: [sharedPreferencesProvider.overrideWithValue(preferences)],
  child: SettingsScreen(
    releaseVersion: '1.0.0',
    releaseBuild: '42',
    isVerified: true,
    onBack: _ignore,
    onAppearance: onAppearance ?? _ignore,
    onLanguage: _ignore,
    onNotifications: onNotifications ?? _ignore,
    onPrivacy: onPrivacy ?? _ignore,
    onLegal: _ignore,
    onContact: _ignore,
    onSignOut: _ignore,
    onVerifyIdentity: _ignore,
    hapticEnabled: true,
    soundEnabled: true,
    onHapticChanged: onHapticChanged ?? _ignoreValue,
    onSoundChanged: onSoundChanged ?? _ignoreValue,
  ),
);

Widget buildNotifications({
  NotificationPreferences preferences = const NotificationPreferences(
    quietHours: QuietHours.nightly,
  ),
  void Function(NotificationCategory category, bool on)? onCategoryChanged,
  void Function(QuietHours? quietHours)? onQuietHoursChanged,
  ValueChanged<bool>? onOverrideChanged,
}) => NotificationPreferencesScreen(
  preferences: preferences,
  onCategoryChanged: onCategoryChanged ?? _ignoreCategory,
  onQuietHoursChanged: onQuietHoursChanged ?? _ignoreQuietHours,
  onOverrideChanged: onOverrideChanged ?? _ignoreValue,
  onBack: _ignore,
);

Widget buildAppearance() => AppearanceScreen(
  selected: ThemeMode.light,
  onSelect: _ignoreTheme,
  onBack: _ignore,
);

Widget buildLanguage() => LanguageScreen(
  locales: AppLocale.selectable,
  selected: AppLocale.english,
  onSelect: _ignoreLocale,
  onBack: _ignore,
  nameOf: (Locale locale) => locale.languageCode,
);

Widget buildPrivacy() => PrivacyScreen(
  onExercise: _ignoreRight,
  onContact: _ignore,
  onEditLegalName: _ignore,
  onBack: _ignore,
);

Future<void> pumpSettingsSurface(
  WidgetTester tester,
  Widget screen, {
  Size surfaceSize = referenceViewport,
  double textScale = 1,
}) => pumpComponent(
  tester,
  screen,
  chrome: PumpChrome.bare,
  surfaceSize: surfaceSize,
  textScale: textScale,
  theme: AppTheme.light(),
);

Future<void> verifySettingsViewport(
  WidgetTester tester, {
  required String name,
  required WidgetBuilder builder,
  bool pseudo = false,
}) async {
  if (pseudo) {
    await SnapshotHarness.verifyPseudoLocalised(
      tester,
      name: name,
      builder: builder,
      surfaceSize: referenceViewport,
      chrome: PumpChrome.page,
      capture: false,
    );
  } else {
    await SnapshotHarness.verify(
      tester,
      name: name,
      builder: builder,
      surfaceSize: referenceViewport,
      chrome: PumpChrome.page,
      capture: false,
    );
  }
  final Locale locale = pseudo ? AppLocale.pseudo : AppLocale.english;
  final String captureName = pseudo ? '$name-pseudo' : name;
  for (final List<double> scales in <List<double>>[
    SnapshotHarness.contractualScales,
    const <double>[SnapshotHarness.guardRailScale],
  ]) {
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    await SnapshotHarness.verify(
      tester,
      name: captureName,
      scales: scales,
      surfaceSize: referenceViewport,
      chrome: PumpChrome.page,
      builder: builder,
      locale: locale,
      checkGuardRail: false,
      checkAccessibility: false,
    );
  }
}

void expectInsideViewport(Rect rect, Size viewport, {required String reason}) {
  expect(rect.top, greaterThanOrEqualTo(0), reason: '$reason top');
  expect(
    rect.bottom,
    lessThanOrEqualTo(viewport.height),
    reason: '$reason bottom',
  );
}

void _ignore() {}
void _ignoreValue(bool _) {}
void _ignoreCategory(NotificationCategory _, bool _) {}
void _ignoreQuietHours(QuietHours? _) {}
void _ignoreRight(DataRight _) {}
void _ignoreTheme(ThemeMode _) {}
void _ignoreLocale(Locale _) {}
