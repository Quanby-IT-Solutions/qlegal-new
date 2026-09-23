import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/settings/presentation/screens/appearance_screen.dart';
import 'package:mobile/features/settings/presentation/screens/language_screen.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/snapshot_harness.dart';

/// QA-SET-1 — the settings states that had no capture.
///
/// `SET1-T07` captures Settings (unverified), Privacy, and the notification preferences
/// under pseudo-localisation. The ticket's definition of done asks for the sign-out guard
/// and the persisted controls too, and four screens a user reaches from Settings had no
/// picture at any scale: appearance, language, the preferences screen in the language it
/// ships in, and Settings for an account that is already verified.
void main() {
  late SharedPreferences prefs;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  Widget settings({required bool isVerified}) => ProviderScope(
    // The harness mounts the screen directly, so the scope FND-2's text-size control
    // needs has to travel with the builder.
    overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
    child: SettingsScreen(
      releaseVersion: '1.0.0',
      releaseBuild: '42',
      isVerified: isVerified,
      onBack: () {},
      onAppearance: () {},
      onLanguage: () {},
      onNotifications: () {},
      onPrivacy: () {},
      onContact: () {},
      onSignOut: () {},
      onVerifyIdentity: () {},
      hapticEnabled: true,
      soundEnabled: false,
      onHapticChanged: (bool _) {},
      onSoundChanged: (bool _) {},
    ),
  );

  group(
    'QA-SET-1 — AC5: the verify-identity entry appears only when it is needed',
    () {
      /// The unverified capture already existed; this is its pair. Without both, "offered to
      /// an unverified account" is evidenced and "not offered to a verified one" is not —
      /// and an entry inviting a verified user to verify again is the more confusing of the
      /// two failures.
      testWidgets('a verified account, at 100 / 150 / 200 %', (
        WidgetTester tester,
      ) async {
        await SnapshotHarness.verify(
          tester,
          name: 'set-1/settings-verified',
          builder: (BuildContext context) => settings(isVerified: true),
        );
      });
    },
  );

  group('QA-SET-1 — AC5: version and build, which sit below the fold', () {
    /// **Scrolled, because the capture is now the phone's viewport.** The criterion asks
    /// for the version and build to be *displayed*, and they are at the very bottom of
    /// Settings — so on a 375x667 screen the top-of-page capture cannot evidence them.
    /// Scrolling happens after every check has run against the untouched layout.
    testWidgets('the foot of Settings, at 100 / 150 / 200 %', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'set-1/settings-foot',
        builder: (BuildContext context) => settings(isVerified: false),
        beforeCapture: (WidgetTester tester) async {
          await tester.scrollUntilVisible(
            find.textContaining('1.0.0'),
            300,
            scrollable: find.byType(Scrollable).first,
          );
          await tester.pump();
        },
      );
    });
  });

  group('QA-SET-1 — AC4: the sign-out guard', () {
    /// The dialog SF-24 requires: it names what is affected and states the consequence,
    /// rather than asking "Are you sure?". Captured because the criterion is about what
    /// the user is told before an irreversible local wipe, and that is copy.
    testWidgets('the confirmation, at 100 / 150 / 200 %', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await SnapshotHarness.verify(
        tester,
        name: 'set-1/sign-out-confirmation',
        builder: (BuildContext context) => Center(
          child: QConfirmationDialog(
            title: l10n.setSignOutConfirmTitle,
            consequence: l10n.setSignOutConfirmBody,
            confirmLabel: l10n.setSignOut,
            cancelLabel: l10n.commonCancel,
          ),
        ),
      );
    });
  });

  group('QA-SET-1 — AC1: the screens behind the persisted controls', () {
    testWidgets('appearance, at 100 / 150 / 200 %', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'set-1/appearance',
        builder: (BuildContext context) => AppearanceScreen(
          selected: ThemeMode.system,
          onSelect: (ThemeMode _) {},
          onBack: () {},
        ),
      );
    });

    /// **English is the only language shipped**, and the screen still exists, because the
    /// control is what makes a second language an addition rather than a rewrite. The
    /// capture shows what a user sees today: one row, already chosen.
    testWidgets('language, at 100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'set-1/language',
        builder: (BuildContext context) => LanguageScreen(
          locales: const <Locale>[AppLocale.english],
          selected: AppLocale.english,
          nameOf: (Locale _) => 'English',
          onSelect: (Locale _) {},
          onBack: () {},
        ),
      );
    });

    testWidgets('notification preferences, in English', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'set-1/notification-preferences-english',
        builder: (BuildContext context) => NotificationPreferencesScreen(
          preferences: const NotificationPreferences(
            quietHours: QuietHours.nightly,
          ),
          onCategoryChanged: (NotificationCategory _, bool _) {},
          onQuietHoursChanged: (QuietHours? _) {},
          onOverrideChanged: (bool _) {},
          onBack: () {},
        ),
      );
    });
  });
}
