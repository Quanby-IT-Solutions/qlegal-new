import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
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
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../core/shell/in_memory_secure_store.dart';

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

class _OneUnread extends NotificationCentre {
  @override
  Future<NotificationInbox> build() async =>
      NotificationInbox(<AppNotification>[
        AppNotification(
          id: 'n1',
          category: NotificationCategory.document,
          title: 'Your document is ready',
          body: 'Open it to download.',
          receivedAt: DateTime(2026, 10, 2, 9),
        ),
      ]);
}

/// NTF-19 row 22, finding C — at the largest OS text size the heading shrinks to stay
/// one word rather than breaking as "Notification" / "s".
void main() {
  late SharedPreferences prefs;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  Future<void> pumpCentre(WidgetTester tester, double scale) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(prefs),
          notificationStorageProvider.overrideWithValue(InMemorySecureStore()),
          notificationPermissionProvider.overrideWithValue(_Granted()),
          pushRegistrarProvider.overrideWithValue(
            const UnavailablePushRegistrar(),
          ),
          notificationCentreProvider.overrideWith(_OneUnread.new),
          currentProfileProvider.overrideWith((Ref ref) async => null),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: TextScaler.linear(scale)),
            child: child!,
          ),
          home: Scaffold(
            body: NotificationCentreRoute(onFollowDeepLink: (String _) {}),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  for (final double scale in <double>[1, 2, 3.1]) {
    testWidgets('at ${scale}x the heading is one line', (
      WidgetTester tester,
    ) async {
      await pumpCentre(tester, scale);
      final AppL10n l10n = AppL10n.of(tester.element(find.byType(Scaffold)));
      final Finder heading = find.text(l10n.notCentreTitle);
      expect(heading, findsOneWidget);

      final RenderParagraph paragraph = tester.renderObject<RenderParagraph>(
        heading,
      );
      final int lines = paragraph
          .getBoxesForSelection(
            TextSelection(
              baseOffset: 0,
              extentOffset: l10n.notCentreTitle.length,
            ),
          )
          .map((TextBox b) => b.top)
          .toSet()
          .length;
      expect(lines, 1);
      expect(
        tester.getRect(heading).right,
        lessThanOrEqualTo(375),
        reason: 'the heading stays on the screen',
      );
      expect(tester.takeException(), isNull);
    });
  }
}
