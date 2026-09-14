import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/settings/domain/data_right.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';
import 'package:mobile/features/settings/presentation/screens/privacy_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';
import 'package:mobile/features/settings/presentation/widgets/compact_text_size_control.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/snapshot_harness.dart';
import 'set1_test_support.dart';

void main() {
  late Set1TestHarness harness;

  setUp(() async => harness = await Set1TestHarness.create());

  group('SET1-T01 — FR-SET-01: what Settings contains', () {
    testWidgets('every contractual item is on the screen', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(harness.settings());
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SettingsScreen)),
      );

      // Text Size — a compact settings row driving FND-2's controller.
      expect(find.byType(CompactTextSizeControl), findsOneWidget);
      expect(find.text(l10n.textSizeTitle), findsOneWidget);
      // Language — LOC-1.
      expect(find.text(l10n.setLanguage), findsOneWidget);
      // Notification preferences — NOT-1.
      expect(find.text(l10n.setNotifications), findsOneWidget);
      // Haptic and sound toggles — FND-3, SF-32.
      expect(find.text(l10n.setHaptics), findsOneWidget);
      expect(find.text(l10n.setSounds), findsOneWidget);
      // Privacy, legal documents, version/build, Contact us.
      expect(find.text(l10n.setSectionPrivacy), findsWidgets);
      expect(find.text(l10n.setLegal), findsOneWidget);
      expect(find.text(l10n.setVersion('1.0.0', '42')), findsOneWidget);
      expect(find.text(l10n.setContact), findsOneWidget);
      expect(find.text(l10n.setSignOut), findsWidgets);
    });

    testWidgets('the text-size row delegates labels to FND-2\'s scale values', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(harness.settings());
      await tester.pump();
      // The settings-specific row owns presentation only; the scale values and controller
      // remain FND-2's, so its callbacks accept the shared AppTextScale values.
      final CompactTextSizeControl control = tester
          .widget<CompactTextSizeControl>(find.byType(CompactTextSizeControl));
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SettingsScreen)),
      );
      expect(control.title, l10n.textSizeTitle);
      expect(control.stepLabel(AppTextScale.maximum), l10n.textSizeStepMaximum);
      expect(
        control.stepSemanticLabel(AppTextScale.larger, 3, 5),
        contains('150'),
        reason: 'a screen reader announces the step\'s position and percentage',
      );
    });

    testWidgets('the profile card never invents a name (WN-057)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(harness.settings());
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SettingsScreen)),
      );
      // `Session` carries an opaque account reference and no name or email, and
      // `/profile/me` is cookie-authenticated (R-01). A neutral heading, never a guess.
      expect(find.text(l10n.setProfileNameUnavailable), findsOneWidget);
      for (final String invented in <String>[
        'User',
        'Guest',
        'Unknown',
        'null',
      ]) {
        expect(find.text(invented), findsNothing);
      }
    });

    testWidgets('verification state is words as well as an icon (SF-07)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(harness.settings());
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SettingsScreen)),
      );
      expect(find.text(l10n.setProfileVerified), findsOneWidget);

      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpWidget(harness.settings(isVerified: false));
      await tester.pump();
      expect(find.text(l10n.setProfileUnverified), findsOneWidget);
      // …and offers the way forward rather than only stating the lack (FR-NAV-05).
      expect(find.text(l10n.setProfileVerify), findsOneWidget);
    });

    testWidgets('every navigation row reaches its screen', (
      WidgetTester tester,
    ) async {
      final List<String> tapped = <String>[];
      await tester.pumpWidget(
        harness.settings(
          onLanguage: () => tapped.add('language'),
          onNotifications: () => tapped.add('notifications'),
          onPrivacy: () => tapped.add('privacy'),
          onContact: () => tapped.add('contact'),
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SettingsScreen)),
      );

      for (final String label in <String>[
        l10n.setLanguage,
        l10n.setNotifications,
        l10n.setContact,
      ]) {
        await tester.ensureVisible(find.text(label));
        await tester.pumpAndSettle();
        await tester.tap(find.text(label));
        await tester.pump();
      }
      await tester.ensureVisible(find.text(l10n.setPrivacySubtitle));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.setPrivacySubtitle));
      await tester.pump();

      expect(tapped, <String>[
        'language',
        'notifications',
        'contact',
        'privacy',
      ]);
    });

    test('Settings is gated on a session, not on verification (FR-NAV-04)', () {
      // A browse-only user must still be able to make the text bigger and sign out.
      for (final String name in <String>[
        'settings',
        'settingsLanguage',
        'settingsNotifications',
        'settingsPrivacy',
      ]) {
        final AppRoute? route = RouteRegistry.byName(name);
        expect(route, isNotNull, reason: '$name must be published (FR-NAV-07)');
        expect(route!.gate, RouteGate.session, reason: name);
      }
      expect(RouteRegistry.byName('settingsPrivacy')!.helpTopic, 'privacy');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — data-subject rights (FR-SET-04, SEC-12).
  group('SET1-T19 — every settings screen has a way out (SF-26)', () {
    testWidgets('the root offers back, and it goes where it was told', (
      WidgetTester tester,
    ) async {
      // Reported from a device: "after i press the settings page there seems no way to go
      // back to the dashboard". SET-1 is `isFullScreen`, so Annex A-2's four-tab bar is not
      // underneath it, and the router arrives by `go`, which replaces the stack rather than
      // pushing — so there was no system back either. Its own three child screens have had
      // this control since SET-1; the root, the only one reached from another part of the
      // app, did not (`WN-132`).
      int left = 0;
      await tester.pumpWidget(harness.settings(onBack: () => left++));
      await tester.pumpAndSettle();

      final Finder back = find.byType(QBackControl);
      expect(back, findsOneWidget, reason: 'no way out of settings');

      await tester.ensureVisible(back);
      await tester.pumpAndSettle();
      await tester.tap(back);
      await tester.pumpAndSettle();

      expect(left, 1);
    });

    testWidgets('it is announced, not just drawn', (WidgetTester tester) async {
      // QBackControl requires its label for this reason: a bare chevron is unlabelled to a
      // screen reader, and "the way out" that cannot be announced is not a way out.
      await tester.pumpWidget(harness.settings());
      await tester.pumpAndSettle();

      expect(
        find.descendant(
          of: find.byType(QBackControl),
          matching: find.text('Back'),
        ),
        findsOneWidget,
      );
    });
  });

  group('SET1-T07 — layout: SF-03, DES-20, NFR-LOC-01', () {
    testWidgets('Settings survives 100/150/200% and the guard rail', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'set-1/settings',
        // The harness mounts the screen directly, so the scope FND-2's control needs has
        // to travel with the builder.
        builder: (BuildContext context) => ProviderScope(
          overrides: [
            sharedPreferencesProvider.overrideWithValue(harness.preferences),
          ],
          child: SettingsScreen(
            releaseVersion: '1.0.0',
            releaseBuild: '42',
            isVerified: false,
            onBack: () {},
            onAppearance: () {},
            onLanguage: () {},
            onNotifications: () {},
            onPrivacy: () {},
            onLegal: () {},
            onContact: () {},
            onSignOut: () {},
            onVerifyIdentity: () {},
            hapticEnabled: true,
            soundEnabled: false,
            onHapticChanged: (bool _) {},
            onSoundChanged: (bool _) {},
          ),
        ),
      );
    });

    testWidgets('Privacy survives 100/150/200% and the guard rail', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'set-1/privacy',
        builder: (BuildContext context) => PrivacyScreen(
          onExercise: (DataRight _) {},
          onContact: () {},
          onEditLegalName: () {},
          onBack: () {},
        ),
      );
    });

    testWidgets('the preferences screen survives pseudo-localisation', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'set-1/notification-preferences',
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
