import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/help/data/support_messages.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/data/push_registrar.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../core/shell/in_memory_secure_store.dart';
import '../../support/evidence.dart';

class _Granted implements NotificationPermission {
  @override
  Future<NotificationAuthorization> status() async =>
      NotificationAuthorization.granted;

  @override
  Future<NotificationAuthorization> request() async =>
      NotificationAuthorization.granted;

  @override
  Future<bool> openSettings() async => true;
}

class _NoSupport implements SupportMessages {
  @override
  Future<List<SupportConversation>> unread() async =>
      const <SupportConversation>[];

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _OneNotification extends NotificationCentre {
  @override
  Future<NotificationInbox> build() async =>
      NotificationInbox(<AppNotification>[
        AppNotification(
          id: 'n1',
          category: NotificationCategory.document,
          title: 'Your document is ready',
          body: 'Open it to download.',
          receivedAt: DateTime.now().subtract(const Duration(hours: 1)),
        ),
      ]);
}

/// NTF-14 — notification settings are one tap from the notification centre.
void main() {
  late SharedPreferences prefs;
  String? evidenceFamily;
  const Key captureKey = Key('ntf14-capture');
  const Key control = Key('screen-header-notification-preferences');

  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  Future<void> pumpCentre(WidgetTester tester, {double scale = 1}) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    final GoRouter router = GoRouter(
      initialLocation: AppRoutes.notifications,
      routes: <RouteBase>[
        GoRoute(
          path: AppRoutes.notifications,
          builder: (BuildContext context, GoRouterState state) => Scaffold(
            body: NotificationCentreRoute(onFollowDeepLink: (String _) {}),
          ),
        ),
        GoRoute(
          path: AppRoutes.settingsNotifications,
          builder: (BuildContext context, GoRouterState state) =>
              const Scaffold(body: Center(child: Text('preferences screen'))),
        ),
        GoRoute(
          path: AppRoutes.settings,
          builder: (BuildContext context, GoRouterState state) =>
              const Scaffold(body: Center(child: Text('settings screen'))),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      RepaintBoundary(
        key: captureKey,
        child: ProviderScope(
          overrides: [
            sharedPreferencesProvider.overrideWithValue(prefs),
            notificationStorageProvider.overrideWithValue(
              InMemorySecureStore(),
            ),
            notificationPermissionProvider.overrideWithValue(_Granted()),
            pushRegistrarProvider.overrideWithValue(
              const UnavailablePushRegistrar(),
            ),
            notificationCentreProvider.overrideWith(_OneNotification.new),
            supportMessagesProvider.overrideWithValue(_NoSupport()),
            currentProfileProvider.overrideWith((Ref ref) async => null),
          ],
          child: MaterialApp.router(
            debugShowCheckedModeBanner: false,
            theme: AppTheme.light(fontFamily: evidenceFamily),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            routerConfig: router,
            builder: (BuildContext context, Widget? child) => MediaQuery(
              data: MediaQuery.of(
                context,
              ).copyWith(textScaler: TextScaler.linear(scale)),
              child: child!,
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'NTF14-T01 a labelled control opens notification preferences, and Back returns',
    (WidgetTester tester) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      await pumpCentre(tester);

      expect(find.byKey(control), findsOneWidget);
      // Labelled through its tooltip, which Flutter hands to TalkBack and VoiceOver as
      // the spoken name; and a real button a screen reader can activate.
      expect(
        tester.getSemantics(find.byKey(control)),
        isSemantics(
          tooltip: 'Notification settings',
          isButton: true,
          hasTapAction: true,
        ),
      );
      expect(find.byIcon(Icons.notifications_outlined), findsNothing);
      await captureEvidence(
        tester,
        captureKey,
        'ntf-14/01-ac1-settings-control-in-header@100',
      );

      await tester.tap(find.byKey(control));
      await tester.pumpAndSettle();
      expect(find.text('preferences screen'), findsOneWidget);

      final NavigatorState navigator = tester.state<NavigatorState>(
        find.byType(Navigator).first,
      );
      navigator.pop();
      await tester.pumpAndSettle();
      expect(find.text('Your document is ready'), findsOneWidget);
      semantics.dispose();
    },
  );

  testWidgets('NTF14-T02 the header still draws exactly one NotarioPH mark', (
    WidgetTester tester,
  ) async {
    await pumpCentre(tester);
    expect(find.byType(QBrandLockup), findsOneWidget);
  });

  testWidgets('NTF14-T03 the control is a full tap target at 100% and 310%', (
    WidgetTester tester,
  ) async {
    for (final double scale in <double>[1, 3.1]) {
      await pumpCentre(tester, scale: scale);
      final Size size = tester.getSize(find.byKey(control));
      expect(size.width, greaterThanOrEqualTo(AppSizing.minTouchTarget));
      expect(size.height, greaterThanOrEqualTo(AppSizing.minTouchTarget));
      expect(find.byKey(control).hitTestable(), findsOneWidget);
      expect(tester.takeException(), isNull);
    }
    await captureEvidence(
      tester,
      captureKey,
      'ntf-14/02-ac3-settings-control@310',
    );
  });
}
