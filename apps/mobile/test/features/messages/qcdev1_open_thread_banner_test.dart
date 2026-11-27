import 'dart:async';

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/notifications/data/message_alerts.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';

import '../../core/shell/in_memory_secure_store.dart';
import 'support/qchat_harness.dart';

/// QC-DEV-1 (PAL-123): a thread open on screen raises no banner for its own message.
///
/// The race: the server emits `dm:conversation-updated` with each message, and the banner
/// asks the server whether the conversation is unread. With the thread open, that
/// question can land before the thread's own mark-read, and the answer is "unread". Here
/// the unread check always says "unread", which is that losing race.
void main() {
  late FakeSocket socket;
  late _Presenter presenter;
  late MessageAlerts alerts;
  bool foreground = true;

  setUp(() async {
    foreground = true;
    socket = FakeSocket();
    presenter = _Presenter();
    alerts = MessageAlerts(
      delivery: PushDelivery(
        gateway: PushGateway(NotificationStore(InMemorySecureStore())),
        presenter: presenter,
      ),
      readHeaders: () async => const <String, String>{
        'Authorization': 'Bearer tok',
      },
      isUnread: (String _) async => true,
      redactedPreview: () =>
          const LockScreenPreview(title: 'App', body: 'New message'),
      buildPayload: (String id, DateTime at) => PushPayload(
        id: 'dm:$id',
        category: NotificationCategory.message,
        title: 'New message',
        body: '',
        sentAt: at,
      ),
      connect: (String uri, Map<String, Object?> options) => socket,
      isForeground: () => foreground,
    );
    await alerts.start();
    socket.deliver('connect', null);
  });

  Future<void> updated(String conversationId) async {
    socket.deliver('dm:conversation-updated', <String, Object?>{
      'conversationId': conversationId,
    });
    await Future<void>.delayed(Duration.zero);
    await Future<void>.delayed(Duration.zero);
  }

  test('QCDEV1-T01 — the open thread, on screen: no banner, though the '
      'server still says unread', () async {
    final StreamSubscription<DirectMessage> open = alerts
        .messagesIn('c1')
        .listen((_) {});
    await updated('c1');
    expect(presenter.shown, isEmpty);
    await open.cancel();
  });

  test('QCDEV1-T02 — the same thread with the app in the background: the '
      'banner goes', () async {
    final StreamSubscription<DirectMessage> open = alerts
        .messagesIn('c1')
        .listen((_) {});
    foreground = false;
    await updated('c1');
    expect(presenter.shown, hasLength(1));
    await open.cancel();
  });

  test('QCDEV1-T03 — another conversation, and the same one once its thread '
      'is closed, are unaffected', () async {
    final StreamSubscription<DirectMessage> open = alerts
        .messagesIn('c1')
        .listen((_) {});
    await updated('c2');
    expect(presenter.shown, hasLength(1));

    await open.cancel();
    await updated('c1');
    expect(presenter.shown, hasLength(2));
  });
}

class _Presenter implements NotificationPresenter {
  final List<PushPayload> shown = <PushPayload>[];

  @override
  Future<void> show(PushPayload payload, LockScreenPreview preview) async =>
      shown.add(payload);

  @override
  Future<void> dismissAll() async {}

  @override
  Future<void> dismiss(String payloadId) async {}

  @override
  Stream<String> get taps => const Stream<String>.empty();

  @override
  Future<String?> takeLaunchTap() async => null;
}
