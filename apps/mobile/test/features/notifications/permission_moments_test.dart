import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/data/push_registrar.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';
import 'package:mobile/features/notifications/presentation/widgets/notification_pre_prompt.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/widgets/request_sent_screen.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// Answers a fixed authorization and counts every OS dialog shown.
class _Permission implements NotificationPermission {
  _Permission(this.authorization);
  NotificationAuthorization authorization;
  int requests = 0;

  @override
  Future<NotificationAuthorization> status() async => authorization;

  @override
  Future<NotificationAuthorization> request() async {
    requests++;
    return authorization = NotificationAuthorization.granted;
  }

  @override
  Future<bool> openSettings() async => false;
}

/// NTF-3 — FR-NOT-02, FR-SET-03, SEC-10: switching a category on is a permission moment.
void main() {
  late SharedPreferences prefs;
  late InMemorySecureStore vault;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
    vault = InMemorySecureStore();
    // "Your notary session" starts switched off, so the test can switch it on.
    await NotificationStore(vault).savePreferences(
      const NotificationPreferences().toggle(
        NotificationCategory.session,
        false,
      ),
    );
  });

  Widget app(Widget child, _Permission permission) => ProviderScope(
    overrides: [
      sharedPreferencesProvider.overrideWithValue(prefs),
      notificationStorageProvider.overrideWithValue(vault),
      notificationPermissionProvider.overrideWithValue(permission),
      // A grant registers the device; NTF-2 covers that, this file does not need it.
      pushRegistrarProvider.overrideWithValue(const UnavailablePushRegistrar()),
    ],
    child: MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(body: child),
    ),
  );

  Future<AppL10n> pumpPreferences(
    WidgetTester tester,
    _Permission permission,
  ) async {
    await tester.pumpWidget(
      app(NotificationPreferencesRoute(onBack: () {}), permission),
    );
    await tester.pumpAndSettle();
    return AppL10n.of(tester.element(find.byType(Scaffold)));
  }

  Future<void> toggle(WidgetTester tester, NotificationCategory c) async {
    final Finder row = find.byKey(Key('notification-category-${c.name}'));
    await tester.ensureVisible(row);
    // The whole row is the target (`_PreferenceSwitch`), as it is for a user.
    await tester.tap(row);
    await tester.pumpAndSettle();
  }

  Future<void> answer(WidgetTester tester, String label) async {
    await tester.ensureVisible(find.text(label));
    await tester.pumpAndSettle();
    await tester.tap(find.text(label));
    await tester.pumpAndSettle();
  }

  final Finder prompt = find.byKey(
    const Key('notification-preferences-pre-prompt'),
  );

  group('NTF3-T01 — switching on, never asked: the pre-prompt appears', () {
    testWidgets('under the switches, naming the category, with both answers', (
      WidgetTester tester,
    ) async {
      final _Permission permission = _Permission(
        NotificationAuthorization.notDetermined,
      );
      final AppL10n l10n = await pumpPreferences(tester, permission);
      expect(prompt, findsNothing);

      await toggle(tester, NotificationCategory.session);

      expect(prompt, findsOneWidget);
      expect(
        find.descendant(
          of: prompt,
          matching: find.text(NotificationCategory.session.labelOf(l10n)),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: prompt,
          matching: find.text(l10n.notPrePromptAllow),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: prompt,
          matching: find.text(l10n.notPrePromptDecline),
        ),
        findsOneWidget,
      );
      // The switch is the user's intent and is kept regardless of the answer.
      expect(
        (await NotificationStore(
          vault,
        ).readPreferences()).allows(NotificationCategory.session),
        isTrue,
      );
    });

    testWidgets('"Not now" is remembered everywhere, not only here', (
      WidgetTester tester,
    ) async {
      final _Permission permission = _Permission(
        NotificationAuthorization.notDetermined,
      );
      final AppL10n l10n = await pumpPreferences(tester, permission);
      await toggle(tester, NotificationCategory.session);
      await answer(tester, l10n.notPrePromptDecline);

      expect(prompt, findsNothing);
      expect(permission.requests, 0);
      // The same decline the notification centre records, so neither screen asks again.
      expect(await NotificationStore(vault).hasDeclinedPrePrompt(), isTrue);

      await toggle(tester, NotificationCategory.document);
      await toggle(tester, NotificationCategory.document);
      expect(prompt, findsNothing);
    });
  });

  group('NTF3-T02 — already granted: nothing extra', () {
    testWidgets('switching on shows no prompt', (WidgetTester tester) async {
      final _Permission permission = _Permission(
        NotificationAuthorization.granted,
      );
      await pumpPreferences(tester, permission);
      await toggle(tester, NotificationCategory.session);

      expect(prompt, findsNothing);
      expect(find.byType(NotificationPrePrompt), findsNothing);
    });
  });

  group('NTF3-T03 — switching off never prompts', () {
    testWidgets('even when the OS has never been asked', (
      WidgetTester tester,
    ) async {
      final _Permission permission = _Permission(
        NotificationAuthorization.notDetermined,
      );
      await pumpPreferences(tester, permission);
      await toggle(tester, NotificationCategory.document);

      expect(
        (await NotificationStore(
          vault,
        ).readPreferences()).allows(NotificationCategory.document),
        isFalse,
      );
      expect(prompt, findsNothing);
    });
  });

  group('NTF3-T04 — every permission moment has a screen that asks', () {
    // Reflection-free: one entry per moment, each drawing the screen that owns it. A new
    // `PermissionMoment` without an entry fails the first test; an entry whose screen no
    // longer draws the prompt fails the second.
    final Map<PermissionMoment, Widget> owners = <PermissionMoment, Widget>{
      PermissionMoment.requestSubmitted: RequestSentScreen(
        request: const SubmittedRequest(id: 'r-1', reference: 'NPH-0001'),
        onDone: () {},
        askForNotifications: true,
      ),
      PermissionMoment.notificationCentreOpened: NotificationCentreScreen(
        inbox: NotificationInbox.empty,
        now: DateTime(2026, 10, 1),
        onOpen: (AppNotification _) {},
        onMarkAllRead: () {},
        prePromptMoment: PermissionMoment.notificationCentreOpened,
        onAllowNotifications: () {},
        onDeclineNotifications: () {},
      ),
      PermissionMoment.preferenceEnabled: NotificationPreferencesScreen(
        preferences: const NotificationPreferences(),
        onCategoryChanged: (NotificationCategory _, bool _) {},
        onQuietHoursChanged: (QuietHours? _) {},
        onOverrideChanged: (bool _) {},
        onBack: () {},
        prePromptCategory: NotificationCategory.session,
      ),
    };

    test('no moment is declared without an owner', () {
      expect(owners.keys.toSet(), PermissionMoment.values.toSet());
    });

    for (final MapEntry<PermissionMoment, Widget> owner in owners.entries) {
      testWidgets('${owner.key.name} is drawn by its screen', (
        WidgetTester tester,
      ) async {
        await tester.pumpWidget(
          app(owner.value, _Permission(NotificationAuthorization.unknown)),
        );
        await tester.pumpAndSettle();
        final Iterable<NotificationPrePrompt> drawn = tester
            .widgetList<NotificationPrePrompt>(
              find.byType(NotificationPrePrompt, skipOffstage: false),
            );
        expect(
          drawn.map((NotificationPrePrompt p) => p.moment),
          contains(owner.key),
        );
      });
    }
  });

  group('NTF3-T05 — the OS dialog still needs an explicit yes', () {
    testWidgets('switching on alone never reaches it; "Yes, tell me" does', (
      WidgetTester tester,
    ) async {
      final _Permission permission = _Permission(
        NotificationAuthorization.notDetermined,
      );
      final AppL10n l10n = await pumpPreferences(tester, permission);
      await toggle(tester, NotificationCategory.session);
      expect(permission.requests, 0);

      await answer(tester, l10n.notPrePromptAllow);

      expect(permission.requests, 1);
      expect(prompt, findsNothing);
    });
  });
}
