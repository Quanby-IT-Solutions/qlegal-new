import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/text_scale/text_scale_provider.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/settings/domain/data_right.dart';
import 'package:mobile/features/settings/presentation/screens/appearance_screen.dart';
import 'package:mobile/features/settings/presentation/screens/language_screen.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';
import 'package:mobile/features/settings/presentation/screens/privacy_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/q_continuation_cue.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

const Size _referenceViewport = Size(390, 844);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late SharedPreferences preferences;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    preferences = await SharedPreferences.getInstance();
  });

  Widget settings({
    ValueChanged<bool>? onHapticChanged,
    ValueChanged<bool>? onSoundChanged,
    VoidCallback? onNotifications,
  }) => ProviderScope(
    overrides: [sharedPreferencesProvider.overrideWithValue(preferences)],
    child: SettingsScreen(
      releaseVersion: '1.0.0',
      releaseBuild: '42',
      accountName: 'Juan Dela Cruz',
      accountEmail: 'juan@example.ph',
      isVerified: true,
      onBack: () {},
      onAppearance: () {},
      onLanguage: () {},
      onNotifications: onNotifications ?? () {},
      onPrivacy: () {},
      onLegal: () {},
      onContact: () {},
      onSignOut: () {},
      onVerifyIdentity: () {},
      hapticEnabled: true,
      soundEnabled: true,
      onHapticChanged: onHapticChanged ?? (bool _) {},
      onSoundChanged: onSoundChanged ?? (bool _) {},
    ),
  );

  Future<void> pumpScreen(WidgetTester tester, Widget screen) async {
    await pumpComponent(
      tester,
      screen,
      chrome: PumpChrome.bare,
      surfaceSize: _referenceViewport,
      theme: AppTheme.light(),
    );
  }

  Future<void> verifyViewport(
    WidgetTester tester, {
    required String name,
    required WidgetBuilder builder,
    bool pseudo = false,
  }) async {
    if (pseudo) {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: name,
        surfaceSize: _referenceViewport,
        chrome: PumpChrome.page,
        builder: builder,
        capture: false,
      );
    } else {
      await SnapshotHarness.verify(
        tester,
        name: name,
        surfaceSize: _referenceViewport,
        chrome: PumpChrome.page,
        builder: builder,
        capture: false,
      );
    }
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    await SnapshotHarness.verify(
      tester,
      name: pseudo ? '$name-pseudo' : name,
      surfaceSize: _referenceViewport,
      chrome: PumpChrome.page,
      builder: builder,
      locale: pseudo ? AppLocale.pseudo : AppLocale.english,
      checkGuardRail: false,
      checkAccessibility: false,
    );
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    await SnapshotHarness.verify(
      tester,
      name: pseudo ? '$name-pseudo' : name,
      scales: const <double>[SnapshotHarness.guardRailScale],
      surfaceSize: _referenceViewport,
      chrome: PumpChrome.page,
      builder: builder,
      locale: pseudo ? AppLocale.pseudo : AppLocale.english,
      checkGuardRail: false,
      checkAccessibility: false,
    );
  }

  group('Task 6 settings reference-board structure', () {
    testWidgets(
      'settings is one viewport-sized scroll screen with 24dp groups',
      (WidgetTester tester) async {
        await pumpScreen(tester, settings());

        expect(
          tester.getSize(find.byKey(const Key('settings-screen-viewport'))),
          _referenceViewport,
        );
        expect(find.byKey(const Key('settings-screen-scroll')), findsOneWidget);
        expect(
          find.byKey(const Key('settings-profile-summary')),
          findsOneWidget,
        );

        for (final String group in <String>[
          'display',
          'feedback',
          'privacy',
          'about',
        ]) {
          final Rect rect = tester.getRect(
            find.byKey(Key('settings-group-$group')),
          );
          expect(rect.left, 24, reason: '$group left gutter');
          expect(rect.right, 366, reason: '$group right gutter');
        }

        final Rect profile = tester.getRect(
          find.byKey(const Key('settings-profile-summary')),
        );
        expect(profile.left, 24);
        expect(profile.right, 366);
      },
    );

    testWidgets(
      'settings groups expose compact whole-row targets and dividers',
      (WidgetTester tester) async {
        await pumpScreen(tester, settings());

        for (final String row in <String>[
          'appearance',
          'language',
          'haptics',
          'sounds',
          'notifications',
          'privacy',
          'legal',
          'contact',
        ]) {
          expect(find.byKey(Key('settings-row-$row')), findsOneWidget);
        }
        expect(
          tester.getSize(find.byKey(const Key('settings-row-language'))).height,
          greaterThanOrEqualTo(48),
        );
        expect(
          find.descendant(
            of: find.byKey(const Key('settings-group-feedback')),
            matching: find.byType(Divider),
          ),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      'settings has one continuation cue between complete feedback groups',
      (WidgetTester tester) async {
        int hapticTaps = 0;
        int soundTaps = 0;
        int notificationTaps = 0;
        await SnapshotHarness.verify(
          tester,
          name: 'task-6/settings-single-cue-geometry',
          builder: (_) => settings(
            onHapticChanged: (bool _) => hapticTaps++,
            onSoundChanged: (bool _) => soundTaps++,
            onNotifications: () => notificationTaps++,
          ),
          scales: const <double>[1],
          chrome: PumpChrome.page,
          surfaceSize: _referenceViewport,
          capture: false,
          checkGuardRail: false,
          checkAccessibility: false,
        );

        expect(find.byType(QContinuationCue), findsOneWidget);
        final Finder precedingGroupFinder = find.byKey(
          const Key('settings-group-feedback'),
        );
        final Rect precedingGroup = tester.getRect(precedingGroupFinder);
        final Rect cue = tester.getRect(
          find.byKey(const Key('settings-main-continuation')),
        );
        final Finder followingGroupFinder = find.byKey(
          const Key('settings-group-feedback-notifications'),
        );
        final Rect followingGroup = tester.getRect(followingGroupFinder);
        expect(precedingGroup.bottom, lessThanOrEqualTo(cue.top));
        expect(cue.bottom, lessThanOrEqualTo(followingGroup.top));
        expect(cue.top - precedingGroup.bottom, lessThanOrEqualTo(16));
        expect(followingGroup.top - cue.bottom, lessThanOrEqualTo(16));
        expect(
          tester.getSize(precedingGroupFinder).height,
          greaterThanOrEqualTo(48),
        );
        expect(
          tester.getSize(followingGroupFinder).height,
          greaterThanOrEqualTo(48),
        );
        expect(cue.bottom, lessThanOrEqualTo(_referenceViewport.height));
        for (final String row in <String>['haptics', 'sounds']) {
          expect(
            tester.getRect(find.byKey(Key('settings-row-$row'))).bottom,
            lessThanOrEqualTo(_referenceViewport.height),
          );
        }
        expect(
          followingGroup.bottom <= _referenceViewport.height ||
              followingGroup.top >= _referenceViewport.height,
          isTrue,
        );

        await tester.tap(find.byKey(const Key('settings-row-haptics')));
        await tester.pump();
        await tester.tap(find.byKey(const Key('settings-row-sounds')));
        await tester.pump();
        await tester.ensureVisible(
          find.byKey(const Key('settings-row-notifications')),
        );
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('settings-row-notifications')));
        await tester.pump();
        expect((hapticTaps, soundTaps, notificationTaps), (1, 1, 1));
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets('compact text-size control updates the existing controller', (
      WidgetTester tester,
    ) async {
      await pumpScreen(tester, settings());
      final ProviderContainer container = ProviderScope.containerOf(
        tester.element(find.byKey(const Key('settings-text-size-control'))),
      );
      expect(container.read(textScaleControllerProvider), AppTextScale.normal);

      await tester.tap(find.byKey(const Key('settings-text-size-control')));
      await tester.pumpAndSettle();
      await tester.tap(
        find.byWidgetPredicate(
          (Widget widget) =>
              widget is PopupMenuItem<AppTextScale> &&
              widget.value == AppTextScale.maximum,
        ),
      );
      await tester.pumpAndSettle();

      expect(container.read(textScaleControllerProvider), AppTextScale.maximum);
    });

    testWidgets('appearance and language share an unclipped detail header', (
      WidgetTester tester,
    ) async {
      for (final Widget screen in <Widget>[
        AppearanceScreen(
          selected: ThemeMode.light,
          onSelect: (ThemeMode _) {},
          onBack: () {},
        ),
        LanguageScreen(
          locales: AppLocale.selectable,
          selected: AppLocale.english,
          onSelect: (Locale _) {},
          onBack: () {},
          nameOf: (Locale locale) => locale.languageCode,
        ),
      ]) {
        await pumpScreen(tester, screen);
        final Rect header = tester.getRect(
          find.byKey(const Key('settings-detail-header')),
        );
        expect(header.left, 24);
        expect(header.top, greaterThanOrEqualTo(48));
        expect(header.right, lessThanOrEqualTo(366));
        expect(find.byKey(const Key('settings-detail-scroll')), findsOneWidget);
        expect(tester.takeException(), isNull);
      }
    });

    testWidgets('detail choices use QOptionTile row anatomy', (
      WidgetTester tester,
    ) async {
      await pumpScreen(
        tester,
        LanguageScreen(
          locales: AppLocale.selectable,
          selected: AppLocale.english,
          onSelect: (Locale _) {},
          onBack: () {},
          nameOf: (Locale locale) => locale.languageCode,
        ),
      );

      expect(
        find.byType(QOptionTile),
        findsNWidgets(AppLocale.selectable.length),
      );
      final Rect first = tester.getRect(find.byType(QOptionTile).first);
      expect(first.left, 24);
      expect(first.right, 366);
      expect(first.height, greaterThanOrEqualTo(48));
      expect(find.byKey(const Key('language-options-group')), findsOneWidget);
    });

    testWidgets('notification categories share one compact divider group', (
      WidgetTester tester,
    ) async {
      await pumpScreen(
        tester,
        NotificationPreferencesScreen(
          preferences: const NotificationPreferences(),
          onCategoryChanged: (NotificationCategory _, bool _) {},
          onQuietHoursChanged: (QuietHours? _) {},
          onOverrideChanged: (bool _) {},
          onBack: () {},
        ),
      );

      final Finder group = find.byKey(const Key('notification-category-group'));
      expect(group, findsOneWidget);
      expect(
        find.descendant(of: group, matching: find.byType(Divider)),
        findsNWidgets(NotificationCategory.values.length - 1),
      );
    });

    testWidgets(
      'notification fold shows complete compact groups without a blank void',
      (WidgetTester tester) async {
        await pumpScreen(
          tester,
          NotificationPreferencesScreen(
            preferences: const NotificationPreferences(
              quietHours: QuietHours.nightly,
            ),
            onCategoryChanged: (NotificationCategory _, bool _) {},
            onQuietHoursChanged: (QuietHours? _) {},
            onOverrideChanged: (bool _) {},
            onBack: () {},
          ),
        );

        final Rect cue = tester.getRect(
          find.byKey(const Key('notification-continuation')),
        );
        final Rect quietHours = tester.getRect(
          find.byKey(const Key('notification-quiet-hours-group')),
        );
        expect(cue.bottom, lessThanOrEqualTo(_referenceViewport.height));
        expect(quietHours.top - cue.bottom, lessThanOrEqualTo(96));
        expect(
          tester
              .getRect(
                find.byKey(
                  const Key('notification-quiet-hours-override-group'),
                ),
              )
              .top,
          greaterThan(quietHours.bottom),
        );
      },
    );

    testWidgets(
      'privacy keeps complete rights cards in natural continuation order',
      (WidgetTester tester) async {
        await pumpScreen(
          tester,
          PrivacyScreen(
            onExercise: (DataRight _) {},
            onContact: () {},
            onEditLegalName: () {},
            onBack: () {},
          ),
        );

        final Rect cue = tester.getRect(
          find.byKey(const Key('privacy-continuation')),
        );
        final Rect precedingRight = tester.getRect(
          find.byKey(const Key('privacy-right-viewConsents')),
        );
        final Rect nextRight = tester.getRect(
          find.byKey(const Key('privacy-right-withdrawConsent')),
        );
        expect(precedingRight.bottom, lessThanOrEqualTo(cue.top));
        expect(cue.bottom, lessThanOrEqualTo(nextRight.top));
        expect(nextRight.top - cue.bottom, lessThanOrEqualTo(16));
      },
    );

    testWidgets('all lower settings actions remain tappable on a short phone', (
      WidgetTester tester,
    ) async {
      int notificationTaps = 0;
      int privacyTaps = 0;
      await pumpComponent(
        tester,
        ProviderScope(
          overrides: [sharedPreferencesProvider.overrideWithValue(preferences)],
          child: SettingsScreen(
            releaseVersion: '1.0.0',
            releaseBuild: '42',
            accountName: 'Juan Dela Cruz',
            accountEmail: 'juan@example.ph',
            isVerified: true,
            onBack: () {},
            onAppearance: () {},
            onLanguage: () {},
            onNotifications: () => notificationTaps++,
            onPrivacy: () => privacyTaps++,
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
        chrome: PumpChrome.bare,
        surfaceSize: const Size(375, 667),
        theme: AppTheme.light(),
      );

      for (final (Key key, VoidCallback verify) in <(Key, VoidCallback)>[
        (
          const Key('settings-row-notifications'),
          () => expect(notificationTaps, 1),
        ),
        (const Key('settings-row-privacy'), () => expect(privacyTaps, 1)),
      ]) {
        await tester.ensureVisible(find.byKey(key));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(key));
        await tester.pump();
        verify();
        expect(tester.takeException(), isNull);
      }
    });

    testWidgets(
      'settings chapters remain reachable at every short-phone scale',
      (WidgetTester tester) async {
        for (final (String name, WidgetBuilder builder)
            in <(String, WidgetBuilder)>[
              ('settings', (_) => settings()),
              (
                'notifications',
                (_) => NotificationPreferencesScreen(
                  preferences: const NotificationPreferences(
                    quietHours: QuietHours.nightly,
                  ),
                  onCategoryChanged: (NotificationCategory _, bool _) {},
                  onQuietHoursChanged: (QuietHours? _) {},
                  onOverrideChanged: (bool _) {},
                  onBack: () {},
                ),
              ),
              (
                'privacy',
                (_) => PrivacyScreen(
                  onExercise: (DataRight _) {},
                  onContact: () {},
                  onEditLegalName: () {},
                  onBack: () {},
                ),
              ),
            ]) {
          await SnapshotHarness.verify(
            tester,
            name: 'task-6/short-phone-$name',
            builder: builder,
            surfaceSize: const Size(375, 667),
            chrome: PumpChrome.page,
            capture: false,
          );
        }
      },
    );
  });

  group('Task 6 settings viewport evidence', () {
    testWidgets('settings normal state survives 100/150/200/310%', (
      WidgetTester tester,
    ) async {
      await verifyViewport(
        tester,
        name: 'task-6/settings-normal',
        builder: (_) => settings(),
      );
    });

    testWidgets('appearance choices survive 100/150/200/310%', (
      WidgetTester tester,
    ) async {
      await verifyViewport(
        tester,
        name: 'task-6/appearance',
        builder: (_) => AppearanceScreen(
          selected: ThemeMode.light,
          onSelect: (ThemeMode _) {},
          onBack: () {},
        ),
      );
    });

    testWidgets('language pseudo-localisation is a complete viewport', (
      WidgetTester tester,
    ) async {
      await verifyViewport(
        tester,
        name: 'task-6/language',
        pseudo: true,
        builder: (_) => LanguageScreen(
          locales: AppLocale.selectable,
          selected: AppLocale.english,
          onSelect: (Locale _) {},
          onBack: () {},
          nameOf: (Locale locale) => locale.languageCode,
        ),
      );
    });

    testWidgets('notification quiet-hours state remains a complete viewport', (
      WidgetTester tester,
    ) async {
      await verifyViewport(
        tester,
        name: 'task-6/notifications-quiet-hours',
        builder: (_) => NotificationPreferencesScreen(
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

    testWidgets('privacy unavailable state remains a complete viewport', (
      WidgetTester tester,
    ) async {
      await verifyViewport(
        tester,
        name: 'task-6/privacy-unavailable',
        builder: (_) => PrivacyScreen(
          onExercise: (DataRight _) {},
          onContact: () {},
          onEditLegalName: () {},
          onBack: () {},
        ),
      );
    });
  });
}
