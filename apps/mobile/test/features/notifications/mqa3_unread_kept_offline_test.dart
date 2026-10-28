// MQA-3 (PAL-178), 2026-10-29: the Notifications badge went to nothing offline.
//
// Walked on the emulator: signed in, the tab showed "2" (unread support messages). In
// airplane mode, after a pull to refresh, the badge was gone. The unread conversations come
// from the server on every build, and a build that could not ask answered "none", so the
// app said there was nothing unread when it only could not check.
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../core/shell/in_memory_secure_store.dart';

class _Support implements QChat {
  Object? failure;

  @override
  Future<List<DmConversation>> unread() async {
    if (failure != null) throw failure!;
    return <DmConversation>[
      DmConversation(
        id: 'c1',
        unreadCount: 2,
        lastMessageAt: DateTime(2026, 10, 28, 14),
        participantIds: const <String>['support-1'],
        participantNames: const <String>['NotarioPH Support'],
      ),
    ];
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late _Support support;
  late ProviderContainer c;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    support = _Support();
    c = ProviderContainer(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        notificationStorageProvider.overrideWithValue(InMemorySecureStore()),
        qChatProvider.overrideWithValue(support),
        currentProfileProvider.overrideWith((Ref ref) async => null),
      ],
    );
    addTearDown(c.dispose);
  });

  DioException failure(DioExceptionType type) => DioException(
    requestOptions: RequestOptions(path: '/messages/conversations'),
    type: type,
    response: type == DioExceptionType.badResponse
        ? Response<Object?>(
            requestOptions: RequestOptions(path: '/messages/conversations'),
            statusCode: 403,
          )
        : null,
  );

  test(
    'a refresh that cannot reach the server keeps the unread messages',
    () async {
      expect((await c.read(notificationCentreProvider.future)).unreadCount, 1);

      support.failure = failure(DioExceptionType.connectionError);
      c.invalidate(notificationCentreProvider);
      final NotificationInbox offline = await c.read(
        notificationCentreProvider.future,
      );

      expect(offline.unreadCount, 1);
      expect(offline.notifications.single.isMessageCard, isTrue);
    },
  );

  test('a refusal from the server still answers none', () async {
    await c.read(notificationCentreProvider.future);

    support.failure = failure(DioExceptionType.badResponse);
    c.invalidate(notificationCentreProvider);

    expect((await c.read(notificationCentreProvider.future)).unreadCount, 0);
  });
}
