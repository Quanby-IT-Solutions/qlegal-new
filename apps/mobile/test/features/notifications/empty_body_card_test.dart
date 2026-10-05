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

final DateTime _received = DateTime(2026, 9, 27, 21, 32);

class _OneCard extends NotificationCentre {
  _OneCard(this.body);

  final String body;

  @override
  Future<NotificationInbox> build() async =>
      NotificationInbox(<AppNotification>[
        AppNotification(
          id: 'support:c1',
          category: NotificationCategory.message,
          title: 'New message from Quanby Legal',
          body: body,
          receivedAt: _received,
        ),
      ]);
}

/// NTF-19 row 24, finding B — a support reply carries no body by design (WN-259), and
/// the card must neither read it aloud as ". ." nor draw it as a blank line.
void main() {
  late SharedPreferences prefs;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  Future<void> pumpCentre(WidgetTester tester, String body) async {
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
          notificationCentreProvider.overrideWith(() => _OneCard(body)),
          currentProfileProvider.overrideWith((Ref ref) async => null),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: NotificationCentreRoute(onFollowDeepLink: (String _) {}),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('an empty body is left out of the spoken label', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    await pumpCentre(tester, '');

    final String stamp = AppNotification(
      id: 'x',
      category: NotificationCategory.message,
      title: '',
      body: '',
      receivedAt: _received,
    ).stampFor(DateTime.now());
    final AppL10n l10n = AppL10n.of(tester.element(find.byType(Scaffold)));
    final Finder card = find.bySemanticsLabel(
      RegExp('^${RegExp.escape(l10n.notUnread)}\\. New message'),
    );
    expect(card, findsOneWidget);
    final String label = tester.getSemantics(card).label;
    expect(label, isNot(contains('. .')));
    expect(label, '${l10n.notUnread}. New message from Quanby Legal. $stamp');
    semantics.dispose();
  });

  testWidgets('an empty body draws no line', (WidgetTester tester) async {
    await pumpCentre(tester, '');
    expect(find.text(''), findsNothing);
  });

  testWidgets('a card with a body still reads and draws it', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    await pumpCentre(tester, 'Open it to download.');
    expect(find.text('Open it to download.'), findsOneWidget);
    expect(
      find.bySemanticsLabel(RegExp(r'Quanby Legal\. Open it to download\.')),
      findsOneWidget,
    );
    semantics.dispose();
  });
}
