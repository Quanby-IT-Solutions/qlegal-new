import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/features/help/data/support_messages.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';

/// NTF-19 rows 14-16 — tapping a message banner must reach the conversation. The banner's
/// OS payload carried only `routeName`, so a message alert (which names its conversation
/// through `deepLinkPath`, WN-255) lost its destination and every tap opened the centre.
void main() {
  PushPayload payload({String? routeName, String? deepLinkPath}) => PushPayload(
    id: 'support:c1',
    category: NotificationCategory.message,
    title: 'New message',
    body: 'You have a new message.',
    sentAt: DateTime(2026, 10, 5, 12),
    routeName: routeName,
    deepLinkPath: deepLinkPath,
  );

  test('a message banner carries its conversation through the OS payload', () {
    final String link = helpConversationDeepLink('c1');
    final ({String id, String? path}) tap = PushPayload.readTapPayload(
      payload(deepLinkPath: link).tapPayload,
    );
    expect(tap.id, 'support:c1');
    expect(tap.path, link);
  });

  test('a named route still resolves through the registry', () {
    final ({String id, String? path}) tap = PushPayload.readTapPayload(
      payload(routeName: 'documents').tapPayload,
    );
    expect(tap.path, RouteRegistry.byName('documents')!.path);
  });

  test('a path that is not a registered route opens nothing (the centre)', () {
    final ({String id, String? path}) tap = PushPayload.readTapPayload(
      'support:c1|/not-a-screen?x=1',
    );
    expect(tap.id, 'support:c1');
    expect(tap.path, isNull);
  });

  test('no destination at all reads back as the bare id', () {
    final ({String id, String? path}) tap = PushPayload.readTapPayload(
      payload().tapPayload,
    );
    expect(tap.id, 'support:c1');
    expect(tap.path, isNull);
  });
}
