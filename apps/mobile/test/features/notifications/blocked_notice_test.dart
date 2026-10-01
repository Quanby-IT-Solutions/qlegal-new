import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/data/push_registrar.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';
import 'package:mobile/features/notifications/presentation/widgets/notifications_blocked_notice.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../core/shell/in_memory_secure_store.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// Answers a fixed authorization; counts settings opens; can answer `false` or throw.
class _Permission implements NotificationPermission {
  _Permission(this.authorization, {this.opens = true, this.throws = false});
  NotificationAuthorization authorization;
  final bool opens;
  final bool throws;
  int settingsOpened = 0;

  @override
  Future<NotificationAuthorization> status() async => authorization;

  @override
  Future<NotificationAuthorization> request() async => authorization;

  @override
  Future<bool> openSettings() async {
    settingsOpened++;
    if (throws) throw StateError('no settings screen');
    return opens;
  }
}

class _EmptyCentre extends NotificationCentre {
  @override
  Future<NotificationInbox> build() async => NotificationInbox.empty;
}

/// NTF-4 — FR-NOT-02, SF-05: a refused OS permission is visible, with the way back.
void main() {
  late SharedPreferences prefs;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  Widget app(Widget child, _Permission permission) => ProviderScope(
    overrides: [
      sharedPreferencesProvider.overrideWithValue(prefs),
      notificationStorageProvider.overrideWithValue(InMemorySecureStore()),
      notificationPermissionProvider.overrideWithValue(permission),
      pushRegistrarProvider.overrideWithValue(const UnavailablePushRegistrar()),
      notificationCentreProvider.overrideWith(_EmptyCentre.new),
      currentProfileProvider.overrideWith((Ref ref) async => null),
    ],
    child: MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(body: child),
    ),
  );

  final Map<String, Widget> routes = <String, Widget>{
    'notification centre': NotificationCentreRoute(
      onFollowDeepLink: (String _) {},
    ),
    'preferences': NotificationPreferencesRoute(onBack: () {}),
  };

  final Finder blocked = find.byKey(const Key('notifications-blocked-notice'));

  Future<AppL10n> pump(WidgetTester tester, Widget route, _Permission p) async {
    await tester.pumpWidget(app(route, p));
    await tester.pumpAndSettle();
    return AppL10n.of(tester.element(find.byType(Scaffold)));
  }

  for (final MapEntry<String, Widget> route in routes.entries) {
    group('on the ${route.key}', () {
      testWidgets('NTF4-T01 denied: the blocked notice and its way back', (
        WidgetTester tester,
      ) async {
        final AppL10n l10n = await pump(
          tester,
          route.value,
          _Permission(NotificationAuthorization.denied),
        );
        expect(blocked, findsOneWidget);
        expect(
          find.descendant(
            of: blocked,
            matching: find.text(l10n.notOpenSystemSettings),
          ),
          findsOneWidget,
        );
        expect(find.text(l10n.notUnavailableTitle), findsNothing);
      });

      testWidgets('NTF4-T02 granted: no notice of either kind', (
        WidgetTester tester,
      ) async {
        final AppL10n l10n = await pump(
          tester,
          route.value,
          _Permission(NotificationAuthorization.granted),
        );
        expect(blocked, findsNothing);
        expect(find.text(l10n.notUnavailableTitle), findsNothing);
      });

      testWidgets('NTF4-T04 the control opens settings once per tap', (
        WidgetTester tester,
      ) async {
        final _Permission permission = _Permission(
          NotificationAuthorization.denied,
        );
        final AppL10n l10n = await pump(tester, route.value, permission);
        final Finder control = find.text(l10n.notOpenSystemSettings);
        await tester.ensureVisible(control);
        await tester.pumpAndSettle();
        await tester.tap(control);
        await tester.pumpAndSettle();
        expect(permission.settingsOpened, 1);
        await tester.tap(control);
        await tester.pumpAndSettle();
        expect(permission.settingsOpened, 2);
      });

      for (final _Permission failing in <_Permission>[
        _Permission(NotificationAuthorization.denied, opens: false),
        _Permission(NotificationAuthorization.denied, throws: true),
      ]) {
        testWidgets(
          'NTF4-T04 a settings screen that ${failing.throws ? 'throws' : 'answers false'} costs nothing',
          (WidgetTester tester) async {
            final AppL10n l10n = await pump(tester, route.value, failing);
            final Finder control = find.text(l10n.notOpenSystemSettings);
            await tester.ensureVisible(control);
            await tester.pumpAndSettle();
            await tester.tap(control);
            await tester.pumpAndSettle();
            expect(failing.settingsOpened, 1);
            expect(tester.takeException(), isNull);
            expect(find.byType(AlertDialog), findsNothing);
            expect(blocked, findsOneWidget);
          },
        );
      }

      testWidgets('a grant made in the phone settings clears it on return', (
        WidgetTester tester,
      ) async {
        final _Permission permission = _Permission(
          NotificationAuthorization.denied,
        );
        await pump(tester, route.value, permission);
        expect(blocked, findsOneWidget);

        permission.authorization = NotificationAuthorization.granted;
        tester.binding.handleAppLifecycleStateChanged(
          AppLifecycleState.inactive,
        );
        tester.binding.handleAppLifecycleStateChanged(
          AppLifecycleState.resumed,
        );
        await tester.pumpAndSettle();

        expect(blocked, findsNothing);
      });
    });
  }

  group('NTF4-T03 unknown: the INT-08 notice, not the blocked one', () {
    testWidgets('on the notification centre', (WidgetTester tester) async {
      final AppL10n l10n = await pump(
        tester,
        routes['notification centre']!,
        _Permission(NotificationAuthorization.unknown),
      );
      expect(find.text(l10n.notUnavailableTitle), findsOneWidget);
      expect(blocked, findsNothing);
    });

    testWidgets('on preferences: neither notice', (WidgetTester tester) async {
      // The preferences screen never carried the INT-08 notice; NTF-4 does not add it.
      final AppL10n l10n = await pump(
        tester,
        routes['preferences']!,
        _Permission(NotificationAuthorization.unknown),
      );
      expect(blocked, findsNothing);
      expect(find.text(l10n.notUnavailableTitle), findsNothing);
    });
  });

  group('NTF4-T05 layout: 100/150/200/310% and pseudo-locale', () {
    final Map<String, WidgetBuilder> surfaces = <String, WidgetBuilder>{
      'centre': (BuildContext _) => NotificationCentreScreen(
        inbox: NotificationInbox.empty,
        now: DateTime(2026, 10, 1),
        onOpen: (AppNotification _) {},
        onMarkAllRead: () {},
        onOpenNotificationSettings: () {},
      ),
      'preferences': (BuildContext _) => NotificationPreferencesScreen(
        preferences: const NotificationPreferences(),
        onCategoryChanged: (NotificationCategory _, bool _) {},
        onQuietHoursChanged: (QuietHours? _) {},
        onOverrideChanged: (bool _) {},
        onBack: () {},
        onOpenNotificationSettings: () {},
      ),
      'notice': (BuildContext _) =>
          NotificationsBlockedNotice(onOpenSettings: () {}),
    };
    for (final MapEntry<String, WidgetBuilder> surface in surfaces.entries) {
      testWidgets('${surface.key} survives every scale', (
        WidgetTester tester,
      ) async {
        await SnapshotHarness.verify(
          tester,
          name: 'ntf-4/${surface.key}',
          builder: surface.value,
          chrome: surface.key == 'notice'
              ? PumpChrome.component
              : PumpChrome.bare,
          capture: false,
        );
      });
      testWidgets('${surface.key} survives pseudo-localisation', (
        WidgetTester tester,
      ) async {
        await SnapshotHarness.verifyPseudoLocalised(
          tester,
          name: 'ntf-4/${surface.key}',
          builder: surface.value,
          chrome: surface.key == 'notice'
              ? PumpChrome.component
              : PumpChrome.bare,
        );
      });
    }
  });
}
