import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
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

/// Each build answers the next scripted read, so a test decides when (and whether) a
/// re-read of the inbox finishes.
final List<Completer<NotificationInbox>> _reads =
    <Completer<NotificationInbox>>[];
int _builds = 0;

class _ScriptedCentre extends NotificationCentre {
  @override
  Future<NotificationInbox> build() => _reads[_builds++].future;
}

/// NTF-8 — pull-to-refresh keeps the list on screen and finishes when the data does.
void main() {
  late SharedPreferences prefs;
  String? evidenceFamily;
  const Key captureKey = Key('ntf8-capture');

  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
    _reads.clear();
    _builds = 0;
  });

  AppNotification row(String id, String title) => AppNotification(
    id: id,
    category: NotificationCategory.document,
    title: title,
    body: 'Open it to download.',
    receivedAt: DateTime.now().subtract(const Duration(hours: 1)),
  );

  final NotificationInbox first = NotificationInbox(<AppNotification>[
    row('n1', 'Your document is ready'),
    row('n2', 'Your notary is ready'),
  ]);

  Future<void> pumpRoute(WidgetTester tester) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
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
            notificationCentreProvider.overrideWith(_ScriptedCentre.new),
            currentProfileProvider.overrideWith((Ref ref) async => null),
          ],
          child: MaterialApp(
            debugShowCheckedModeBanner: false,
            theme: AppTheme.light(fontFamily: evidenceFamily),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: Scaffold(
              body: NotificationCentreRoute(onFollowDeepLink: (String _) {}),
            ),
          ),
        ),
      ),
    );
  }

  /// The pull, as the refresh indicator would start it: the returned future is what
  /// keeps the indicator on screen.
  Future<void> pull(WidgetTester tester) => tester
      .widget<RefreshIndicator>(find.byType(RefreshIndicator))
      .onRefresh();

  testWidgets('NTF8-T02 the first load shows the spinner', (
    WidgetTester tester,
  ) async {
    _reads.add(Completer<NotificationInbox>());
    await pumpRoute(tester);
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    expect(find.text('Your document is ready'), findsNothing);

    _reads.first.complete(first);
    await tester.pumpAndSettle();
    expect(find.text('Your document is ready'), findsOneWidget);
  });

  testWidgets(
    'NTF8-T01 a refresh keeps the rows on screen and waits for the re-read',
    (WidgetTester tester) async {
      _reads
        ..add(Completer<NotificationInbox>()..complete(first))
        ..add(Completer<NotificationInbox>());
      await pumpRoute(tester);
      await tester.pumpAndSettle();

      bool finished = false;
      unawaited(pull(tester).then((_) => finished = true));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));

      // Mid-refresh: the list and the chips are still there, and the gesture has not
      // reported success.
      expect(find.text('Your document is ready'), findsOneWidget);
      expect(find.byKey(const Key('notification-filters')), findsOneWidget);
      expect(find.byType(CircularProgressIndicator), findsNothing);
      expect(finished, isFalse);

      _reads[1].complete(
        NotificationInbox(<AppNotification>[
          row('n3', 'Your document was signed'),
          ...first.notifications,
        ]),
      );
      await tester.pumpAndSettle();
      expect(finished, isTrue);
      expect(find.text('Your document was signed'), findsOneWidget);
    },
  );

  testWidgets('NTF8-T03 a failing refresh does not blank a populated list', (
    WidgetTester tester,
  ) async {
    _reads
      ..add(Completer<NotificationInbox>()..complete(first))
      ..add(Completer<NotificationInbox>());
    await pumpRoute(tester);
    await tester.pumpAndSettle();

    unawaited(pull(tester).catchError((Object _) {}));
    await tester.pump();
    _reads[1].completeError(StateError('storage unavailable'));
    await tester.pumpAndSettle();

    expect(find.text('Your document is ready'), findsOneWidget);
    expect(find.text('Your notary is ready'), findsOneWidget);
    expect(find.byType(QErrorView), findsNothing);
    // The failure is said, not swallowed.
    final AppL10n l10n = AppL10n.of(tester.element(find.byType(Scaffold)));
    expect(find.text(l10n.notRefreshFailed), findsOneWidget);
    await captureEvidence(
      tester,
      captureKey,
      'ntf-8/02-ac3-failed-refresh-keeps-list@100',
    );
  });

  testWidgets(
    'NTF-8 evidence: a real pull keeps the rows under the indicator',
    (WidgetTester tester) async {
      _reads
        ..add(Completer<NotificationInbox>()..complete(first))
        ..add(Completer<NotificationInbox>());
      await pumpRoute(tester);
      await tester.pumpAndSettle();

      await tester.fling(
        find.byType(Scrollable).first,
        const Offset(0, 300),
        1000,
      );
      for (int i = 0; i < 10; i++) {
        await tester.pump(const Duration(milliseconds: 50));
      }

      expect(_builds, 2, reason: 'the pull started a re-read');
      expect(find.byType(RefreshProgressIndicator), findsOneWidget);
      expect(find.text('Your document is ready'), findsOneWidget);
      await captureEvidence(
        tester,
        captureKey,
        'ntf-8/01-ac1-mid-refresh-rows-stay@100',
      );

      _reads[1].complete(first);
      await tester.pumpAndSettle();
      expect(find.byType(RefreshProgressIndicator), findsNothing);
    },
  );
}
