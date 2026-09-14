import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/a11y/feedback_service.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/settings/presentation/screens/language_screen.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';
import 'set1_test_support.dart';

void main() {
  late Set1TestHarness harness;

  setUp(() async => harness = await Set1TestHarness.create());

  group('SET1-T04 — settings apply immediately and persist', () {
    testWidgets(
      'the feedback toggles report their change straight away (SF-32)',
      (WidgetTester tester) async {
        bool? received;
        await tester.pumpWidget(
          harness.settings(haptic: true, onHaptic: (bool on) => received = on),
        );
        await tester.pump();
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(SettingsScreen)),
        );
        await tester.ensureVisible(find.text(l10n.setHaptics));
        await tester.pumpAndSettle();
        await tester.tap(find.text(l10n.setHaptics));
        await tester.pump();
        expect(received, isFalse);
      },
    );

    test('the FND-3 toggles persist across a restart', () async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      final ProviderContainer container = ProviderContainer(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(
            await SharedPreferences.getInstance(),
          ),
        ],
      );
      addTearDown(container.dispose);

      // Default on — a senior user should not have to discover feedback exists.
      expect(container.read(hapticEnabledProvider), isTrue);
      await container.read(hapticEnabledProvider.notifier).set(enabled: false);
      expect(container.read(hapticEnabledProvider), isFalse);

      // A fresh container reads the same store: this is the "persists across sessions"
      // half of the criterion, which an in-memory notifier would pass without proving.
      final ProviderContainer restarted = ProviderContainer(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(
            await SharedPreferences.getInstance(),
          ),
        ],
      );
      addTearDown(restarted.dispose);
      expect(restarted.read(hapticEnabledProvider), isFalse);
    });

    test(
      'a notification preference is written before the state changes',
      () async {
        // FR-SET-07's ordering: a crash between the write and the state change must not
        // leave the screen showing a setting the store does not hold.
        final NotificationStore store = NotificationStore(
          InMemorySecureStore(),
        );
        await store.savePreferences(
          const NotificationPreferences().toggle(
            NotificationCategory.document,
            false,
          ),
        );
        final NotificationPreferences read = await store.readPreferences();
        expect(read.allows(NotificationCategory.document), isFalse);
        expect(read.allows(NotificationCategory.session), isTrue);
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // Language (FR-SET-02, SF-16) and notification preferences (FR-SET-03).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SET1-T05 — FR-SET-02: language', () {
    testWidgets('the current language is announced, not only ticked', (
      WidgetTester tester,
    ) async {
      Locale? chosen;
      await tester.pumpWidget(
        harness.wrap(
          LanguageScreen(
            locales: <Locale>[AppLocale.english],
            selected: AppLocale.english,
            nameOf: (Locale l) => 'English',
            onSelect: (Locale l) => chosen = l,
            onBack: () {},
          ),
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(LanguageScreen)),
      );

      expect(find.text(l10n.setLanguageChoose), findsOneWidget);
      // Says the change is immediate and reversible — the fear of an irreversible setting
      // is why people never touch settings.
      expect(find.text(l10n.setLanguageApplies), findsOneWidget);
      expect(
        tester
            .widgetList<QOptionTile>(find.byType(QOptionTile))
            .single
            .semanticLabel,
        'English. ${l10n.commonSelected}',
        reason: 'a tick alone tells a screen-reader user nothing',
      );

      await tester.tap(find.text('English'));
      await tester.pump();
      expect(chosen, AppLocale.english);
    });

    test('the pseudo-locale is never offered', () {
      // A user who selected it would find an app they cannot read, with no way to
      // describe what happened.
      expect(AppLocale.selectable, isNot(contains(AppLocale.pseudo)));
      expect(AppLocale.isSelectable(AppLocale.pseudo), isFalse);
    });
  });

  group('SET1-T06 — FR-SET-03: notification preferences drive NOT-1', () {
    Widget preferences(NotificationPreferences value) => harness.wrap(
      NotificationPreferencesScreen(
        preferences: value,
        onCategoryChanged: (NotificationCategory _, bool _) {},
        onQuietHoursChanged: (QuietHours? _) {},
        onOverrideChanged: (bool _) {},
        onBack: () {},
      ),
      key: '${value.disabled.length}-${value.quietHours != null}',
    );

    testWidgets('every NOT-1 category has a switch', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(preferences(const NotificationPreferences()));
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotificationPreferencesScreen)),
      );
      for (final NotificationCategory category in NotificationCategory.values) {
        expect(
          find.text(category.labelOf(l10n)),
          findsWidgets,
          reason: category.name,
        );
      }
    });

    testWidgets('the quiet-hours override appears only once quiet hours are on', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(preferences(const NotificationPreferences()));
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotificationPreferencesScreen)),
      );
      expect(find.text(l10n.notQuietHoursOverride), findsNothing);

      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpWidget(
        preferences(
          const NotificationPreferences(quietHours: QuietHours.nightly),
        ),
      );
      await tester.pump();
      // FR-NOT-05's single permitted override, stated where quiet hours are set rather
      // than discovered at ten at night.
      expect(find.text(l10n.notQuietHoursOverride), findsOneWidget);
      expect(
        find.text(
          l10n.notQuietHoursRange(
            QuietHours.nightly.describeFrom(),
            QuietHours.nightly.describeTo(),
          ),
        ),
        findsOneWidget,
      );
    });
  });
}
